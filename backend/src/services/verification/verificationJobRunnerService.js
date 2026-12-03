import crypto from "node:crypto";
import env from "../../config/env.js";
import VerificationActivity from "../../models/VerificationActivity.js";
import VerificationReport, {
  VERIFICATION_JOB_STATUSES,
} from "../../models/VerificationReport.js";

let runnerTimer = null;
let isTickRunning = false;
let registeredReportProcessor = null;
const activeJobControllers = new Set();

const createLeaseError = (
  message = "Verification job lease ownership was lost.",
  statusCode = 409,
  code = "LEASE_LOST"
) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
};

/**
 * Registers the workflow processor invoked by background due-job sweeps
 * without introducing circular service imports.
 */
export const registerVerificationJobProcessor = (fn) => {
  registeredReportProcessor = typeof fn === "function" ? fn : null;
};

/**
 * Atomically acquires a conditional MongoDB lease on a queued or stale-running
 * VerificationReport and increments its monotonic leaseEpoch fencing counter.
 */
export const acquireVerificationJobLease = async ({
  reportId,
  organizationId = null,
  workerId = `worker-${crypto.randomUUID().slice(0, 8)}`,
  leaseMs = env.verification.jobLeaseMs,
}) => {
  const now = new Date();
  const safeLeaseMs = Math.max(Number(leaseMs) || env.verification.jobLeaseMs, 50);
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
      $inc: { leaseEpoch: 1 },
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
 * Renews lockUntil for an active VerificationReport only when owned by matching
 * workerId and monotonic leaseEpoch. Never renews another worker's lease.
 */
export const extendVerificationJobLease = async ({
  reportId,
  organizationId = null,
  workerId,
  leaseEpoch = undefined,
  leaseMs = env.verification.jobLeaseMs,
}) => {
  const now = new Date();
  const safeLeaseMs = Math.max(Number(leaseMs) || env.verification.jobLeaseMs, 50);
  return VerificationReport.findOneAndUpdate(
    {
      _id: reportId,
      ...(organizationId ? { organization: organizationId } : {}),
      jobStatus: VERIFICATION_JOB_STATUSES.RUNNING,
      lockOwner: workerId,
      ...(leaseEpoch !== undefined ? { leaseEpoch } : {}),
    },
    {
      $set: {
        lockUntil: new Date(now.getTime() + safeLeaseMs),
      },
    },
    { new: true }
  );
};

/**
 * Releases a report lease only if held by the matching lockOwner (and leaseEpoch
 * when provided), preventing stale workers from overwriting a newer worker's state.
 */
export const releaseVerificationJobLease = async ({
  reportId,
  organizationId = null,
  workerId,
  leaseEpoch = undefined,
  updateFields = {},
}) => {
  const keepsActiveState = [
    VERIFICATION_JOB_STATUSES.QUEUED,
    VERIFICATION_JOB_STATUSES.RUNNING,
  ].includes(updateFields.jobStatus);

  const updateOps = {
    $set: {
      ...updateFields,
      lockUntil: null,
      lockOwner: "",
    },
  };
  if (!keepsActiveState) {
    updateOps.$unset = { activeWorkflowSlot: 1 };
  }

  return VerificationReport.findOneAndUpdate(
    {
      _id: reportId,
      ...(organizationId ? { organization: organizationId } : {}),
      lockOwner: workerId,
      ...(leaseEpoch !== undefined ? { leaseEpoch } : {}),
    },
    updateOps,
    { new: true }
  );
};

/**
 * Timeout & Lease Coordination Design:
 * - Evidence fetch timeout (urlFetcher default: 10,000ms per URL, bounded by maxEvidenceUrls)
 *   and AI provider timeout (env.ai.timeoutMs default: 30,000ms) run inside each job.
 * - jobTimeoutMs (default: 45,000ms) bounds single-job execution via AbortController.
 * - VERIFICATION_JOB_LEASE_MS (default: 120,000ms, clamped [15,000..900,000]) provides an
 *   initial worker lease window safely above typical jobTimeoutMs, while an owner-checked
 *   heartbeat renews lockUntil before expiry for long jobs (aborted immediately on lease loss).
 */
export const executeVerificationJob = async ({
  reportId,
  organizationId = null,
  workerId = `worker-${crypto.randomUUID().slice(0, 8)}`,
  leaseMs = env.verification.jobLeaseMs,
  jobTimeoutMs = 45000,
  autoRequeueOnFailure = false,
  heartbeatIntervalMs = null,
  handlerFn,
}) => {
  const safeLeaseMs = Math.max(Number(leaseMs) || env.verification.jobLeaseMs, 50);
  const claimed = await acquireVerificationJobLease({
    reportId,
    organizationId,
    workerId,
    leaseMs: safeLeaseMs,
  });

  if (!claimed) {
    return {
      acquired: false,
      reason: "already_leased_or_finished",
      report: null,
    };
  }

  const leaseEpoch = claimed.leaseEpoch;
  const effectiveOrgId = organizationId || claimed.organization;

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
      leaseEpoch,
    },
  }).catch(() => {});

  const controller = new AbortController();
  activeJobControllers.add(controller);

  let timeoutHandle = null;
  let heartbeatHandle = null;
  let abortListener = null;
  let finished = false;

  const stopTimers = () => {
    finished = true;
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
      timeoutHandle = null;
    }
    if (heartbeatHandle) {
      clearInterval(heartbeatHandle);
      heartbeatHandle = null;
    }
    if (abortListener) {
      controller.signal.removeEventListener("abort", abortListener);
      abortListener = null;
    }
    activeJobControllers.delete(controller);
  };

  try {
    const safeTimeoutMs = Math.max(Number(jobTimeoutMs) || 45000, 30);
    const derivedHeartbeatMs =
      heartbeatIntervalMs !== null
        ? Math.max(Number(heartbeatIntervalMs), 15)
        : Math.max(Math.min(Math.floor(safeLeaseMs / 2), 20000), 25);

    heartbeatHandle = setInterval(() => {
      if (finished || controller.signal.aborted) return;
      extendVerificationJobLease({
        reportId: claimed._id,
        organizationId: effectiveOrgId,
        workerId,
        leaseEpoch,
        leaseMs: safeLeaseMs,
      })
        .then((renewed) => {
          if (!renewed && !finished && !controller.signal.aborted) {
            controller.abort(
              createLeaseError(
                "Verification worker lease lost during heartbeat renewal.",
                409,
                "LEASE_LOST"
              )
            );
          }
        })
        .catch(() => {
          // Transient heartbeat error is tolerated until expiry or next beat; never leaves unhandled rejection.
        });
    }, derivedHeartbeatMs);
    heartbeatHandle.unref?.();

    const handlerPromise = Promise.resolve().then(() =>
      handlerFn(claimed, {
        signal: controller.signal,
        workerId,
        leaseEpoch,
      })
    );
    // Attach no-op handler so post-timeout rejections from cancelled work never trigger unhandledRejection.
    handlerPromise.catch(() => {});

    const abortOrTimeoutPromise = new Promise((_, reject) => {
      abortListener = () => {
        reject(
          controller.signal.reason ||
            createLeaseError("Verification job aborted.", 499, "JOB_ABORTED")
        );
      };
      controller.signal.addEventListener("abort", abortListener, { once: true });

      timeoutHandle = setTimeout(() => {
        const timeoutErr = createLeaseError(
          `Verification job exceeded execution timeout (${safeTimeoutMs}ms).`,
          504,
          "JOB_TIMEOUT"
        );
        if (!controller.signal.aborted) {
          controller.abort(timeoutErr);
        }
      }, safeTimeoutMs);
      timeoutHandle.unref?.();
    });

    const outcome = await Promise.race([handlerPromise, abortOrTimeoutPromise]);

    const finalJobStatus =
      outcome?.jobStatus || VERIFICATION_JOB_STATUSES.COMPLETED;
    const updated = await releaseVerificationJobLease({
      reportId: claimed._id,
      organizationId: effectiveOrgId,
      workerId,
      leaseEpoch,
      updateFields: {
        jobStatus: finalJobStatus,
        completedAt: new Date(),
        errorMessage: "",
      },
    });

    if (!updated) {
      return {
        acquired: true,
        failed: true,
        leaseLost: true,
        error: createLeaseError(
          "Verification worker lost lease before final status release.",
          409,
          "LEASE_LOST"
        ),
        report: null,
      };
    }

    return {
      acquired: true,
      leaseLost: false,
      report: updated,
      outcome,
    };
  } catch (err) {
    const now = new Date();
    if (err?.code === "LEASE_LOST") {
      return {
        acquired: true,
        failed: true,
        leaseLost: true,
        error: err,
        report: null,
      };
    }

    const safeErrorMsg = String(
      err?.message || "Verification job execution failed."
    ).slice(0, 600);
    const currentRetry = claimed.retryCount || 0;
    const maxRetries = claimed.maxRetries ?? 2;
    const shouldRequeue = autoRequeueOnFailure && currentRetry < maxRetries;

    const updated = await releaseVerificationJobLease({
      reportId: claimed._id,
      organizationId: effectiveOrgId,
      workerId,
      leaseEpoch,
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

    if (!updated) {
      return {
        acquired: true,
        failed: true,
        leaseLost: true,
        error: createLeaseError(
          "Verification worker lost lease during failure release; state preserved.",
          409,
          "LEASE_LOST"
        ),
        report: null,
      };
    }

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
        leaseEpoch,
      },
    }).catch(() => {});

    return {
      acquired: true,
      failed: true,
      leaseLost: false,
      error: err,
      report: updated,
    };
  } finally {
    stopTimers();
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
  for (const controller of activeJobControllers) {
    if (!controller.signal.aborted) {
      controller.abort(
        createLeaseError("Verification runner stopped during shutdown.", 503, "RUNNER_STOPPED")
      );
    }
  }
  activeJobControllers.clear();

  if (runnerTimer) {
    clearInterval(runnerTimer);
    runnerTimer = null;
    console.log("[VERIFICATION-RUNNER] Stopped");
  }
};
