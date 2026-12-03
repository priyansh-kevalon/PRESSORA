import crypto from "node:crypto";
import env from "../../config/env.js";
import VerificationActivity from "../../models/VerificationActivity.js";
import VerificationReport, {
  VERIFICATION_JOB_STATUSES,
} from "../../models/VerificationReport.js";

let runnerTimer = null;
let isTickRunning = false;
let registeredReportProcessor = null;

/**
 * Registers the workflow processor invoked by background due-job sweeps
 * without introducing circular service imports.
 */
export const registerVerificationJobProcessor = (fn) => {
  registeredReportProcessor = typeof fn === "function" ? fn : null;
};

/**
 * Atomically acquires a conditional MongoDB lease on a queued or stale-running
 * VerificationReport so two workers never process the same active job concurrently.
 */
export const acquireVerificationJobLease = async ({
  reportId,
  organizationId = null,
  workerId = `worker-${crypto.randomUUID().slice(0, 8)}`,
  leaseMs = env.verification.jobLeaseMs,
}) => {
  const now = new Date();
  const safeLeaseMs = Math.max(Number(leaseMs) || env.verification.jobLeaseMs, 1000);
  const lockExpiresAt = new Date(now.getTime() + safeLeaseMs);

  const filter = {
    _id: reportId,
    ...(organizationId ? { organization: organizationId } : {}),
    $or: [
      {
        jobStatus: VERIFICATION_JOB_STATUSES.QUEUED,
        $or: [{ lockUntil: null }, { lockUntil: { $lt: now } }],
      },
      {
        jobStatus: VERIFICATION_JOB_STATUSES.RUNNING,
        lockUntil: { $lt: now },
      },
    ],
  };

  return VerificationReport.findOneAndUpdate(
    filter,
    {
      $set: {
        jobStatus: VERIFICATION_JOB_STATUSES.RUNNING,
        lockUntil: lockExpiresAt,
        lockOwner: workerId,
        startedAt: now,
      },
    },
    { new: true }
  );
};

/**
 * Releases a report lease only if held by the matching lockOwner, preventing
 * stale workers whose lease expired from overwriting a newer worker's state.
 */
export const releaseVerificationJobLease = async ({
  reportId,
  workerId,
  updateFields = {},
}) => {
  return VerificationReport.findOneAndUpdate(
    {
      _id: reportId,
      lockOwner: workerId,
    },
    {
      $set: {
        ...updateFields,
        lockUntil: null,
        lockOwner: "",
      },
    },
    { new: true }
  );
};

/**
 * Executes a verification report job safely inside an atomic lease, with
 * timeout enforcement, bounded retries, clean lease release, and audit logging.
 */
export const executeVerificationJob = async ({
  reportId,
  organizationId = null,
  workerId = `worker-${crypto.randomUUID().slice(0, 8)}`,
  leaseMs = env.verification.jobLeaseMs,
  jobTimeoutMs = 45000,
  autoRequeueOnFailure = false,
  handlerFn,
}) => {
  const claimed = await acquireVerificationJobLease({
    reportId,
    organizationId,
    workerId,
    leaseMs,
  });

  if (!claimed) {
    return {
      acquired: false,
      reason: "already_leased_or_finished",
      report: null,
    };
  }

  await VerificationActivity.create({
    organization: claimed.organization,
    report: claimed._id,
    article: claimed.article,
    actor: claimed.triggeredBy,
    action: "report.started",
    summary: "Verification job lease acquired and processing started.",
    details: {
      triggerMode: claimed.triggerMode,
      retryCount: claimed.retryCount || 0,
    },
  }).catch(() => {});

  let timeoutHandle = null;
  try {
    const safeTimeoutMs = Math.max(Number(jobTimeoutMs) || 45000, 50);
    const handlerPromise = Promise.resolve(handlerFn(claimed));
    const timeoutPromise = new Promise((_, reject) => {
      timeoutHandle = setTimeout(() => {
        const err = new Error(
          `Verification job exceeded execution timeout (${safeTimeoutMs}ms).`
        );
        err.statusCode = 504;
        reject(err);
      }, safeTimeoutMs);
      timeoutHandle.unref?.();
    });

    const outcome = await Promise.race([handlerPromise, timeoutPromise]);

    const finalJobStatus =
      outcome?.jobStatus || VERIFICATION_JOB_STATUSES.COMPLETED;
    const updated = await releaseVerificationJobLease({
      reportId: claimed._id,
      workerId,
      updateFields: {
        jobStatus: finalJobStatus,
        completedAt: new Date(),
        errorMessage: "",
      },
    });

    return {
      acquired: true,
      report: updated,
      outcome,
    };
  } catch (err) {
    const now = new Date();
    const safeErrorMsg = String(
      err?.message || "Verification job execution failed."
    ).slice(0, 600);
    const currentRetry = claimed.retryCount || 0;
    const maxRetries = claimed.maxRetries ?? 2;
    const shouldRequeue = autoRequeueOnFailure && currentRetry < maxRetries;

    const updated = await releaseVerificationJobLease({
      reportId: claimed._id,
      workerId,
      updateFields: shouldRequeue
        ? {
            jobStatus: VERIFICATION_JOB_STATUSES.QUEUED,
            retryCount: currentRetry + 1,
            lastFailedAt: now,
            errorMessage: safeErrorMsg,
          }
        : {
            jobStatus: VERIFICATION_JOB_STATUSES.FAILED,
            lastFailedAt: now,
            completedAt: now,
            errorMessage: safeErrorMsg,
          },
    });

    await VerificationActivity.create({
      organization: claimed.organization,
      report: claimed._id,
      article: claimed.article,
      actor: claimed.triggeredBy,
      action: "report.failed",
      summary: shouldRequeue
        ? `Verification run encountered an error and was re-queued (${currentRetry + 1}/${maxRetries}).`
        : "Verification run failed safely and released its job lease.",
      details: {
        statusCode: err?.statusCode || 500,
        requeued: shouldRequeue,
        retryCount: shouldRequeue ? currentRetry + 1 : currentRetry,
      },
    }).catch(() => {});

    return {
      acquired: true,
      failed: true,
      error: err,
      report: updated,
    };
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }
  }
};

/**
 * Polls due queued or stale-lease running verification jobs and processes them
 * safely up to maxBatch without overlapping runs.
 */
export const runDueVerificationJobsOnce = async ({
  maxBatch = 5,
  organizationId = null,
  leaseMs = env.verification.jobLeaseMs,
  jobTimeoutMs = 45000,
  autoRequeueOnFailure = true,
  handlerFn = registeredReportProcessor,
} = {}) => {
  if (isTickRunning) {
    return { skipped: true, processed: 0, succeeded: 0, failed: 0 };
  }
  if (typeof handlerFn !== "function") {
    return { skipped: false, processed: 0, succeeded: 0, failed: 0 };
  }

  isTickRunning = true;
  const stats = { skipped: false, processed: 0, succeeded: 0, failed: 0 };

  try {
    const now = new Date();
    const candidates = await VerificationReport.find({
      ...(organizationId ? { organization: organizationId } : {}),
      $or: [
        {
          jobStatus: VERIFICATION_JOB_STATUSES.QUEUED,
          $or: [{ lockUntil: null }, { lockUntil: { $lt: now } }],
        },
        {
          jobStatus: VERIFICATION_JOB_STATUSES.RUNNING,
          lockUntil: { $lt: now },
        },
      ],
    })
      .select("_id organization")
      .sort({ createdAt: 1 })
      .limit(maxBatch);

    for (const candidate of candidates) {
      const workerId = `runner-${crypto.randomUUID().slice(0, 8)}`;
      const res = await executeVerificationJob({
        reportId: candidate._id,
        organizationId: candidate.organization,
        workerId,
        leaseMs,
        jobTimeoutMs,
        autoRequeueOnFailure,
        handlerFn,
      });

      if (!res.acquired) continue;
      stats.processed += 1;
      if (res.failed) {
        stats.failed += 1;
      } else {
        stats.succeeded += 1;
      }
    }

    return stats;
  } finally {
    isTickRunning = false;
  }
};

export const startVerificationJobRunner = () => {
  if (env.isTest || process.env.VERIFICATION_SCHEDULER_ENABLED === "false") {
    return null;
  }
  if (runnerTimer) {
    return runnerTimer;
  }

  runnerTimer = setInterval(() => {
    runDueVerificationJobsOnce().catch((err) => {
      console.error("[VERIFICATION-RUNNER] Tick error:", err?.message || err);
    });
  }, env.rss.pollIntervalMs);

  runnerTimer.unref?.();
  console.log(
    `[VERIFICATION-RUNNER] Started (poll interval: ${env.rss.pollIntervalMs}ms, lease: ${env.verification.jobLeaseMs}ms)`
  );
  return runnerTimer;
};

export const stopVerificationJobRunner = () => {
  if (runnerTimer) {
    clearInterval(runnerTimer);
    runnerTimer = null;
    console.log("[VERIFICATION-RUNNER] Stopped");
  }
};
