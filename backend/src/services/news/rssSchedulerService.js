import crypto from "node:crypto";
import env from "../../config/env.js";
import { FETCH_TRIGGER_TYPES } from "../../models/NewsFetchHistory.js";
import NewsSource from "../../models/NewsSource.js";
import { fetchNewsSourceNow } from "./newsCollectionService.js";

let schedulerTimer = null;
let isTickRunning = false;

/**
 * Polls due active auto-fetch sources safely using per-document MongoDB lease locks
 * (`isFetching` + `fetchLockUntil`) so restarts or multiple Render workers never
 * execute duplicate feed fetches concurrently.
 */
export const runDueRssFetchesOnce = async ({ maxBatch = 5, retryLimit = 2 } = {}) => {
  if (isTickRunning) {
    return { skipped: true, processed: 0, succeeded: 0, failed: 0 };
  }

  isTickRunning = true;
  const results = {
    skipped: false,
    processed: 0,
    succeeded: 0,
    failed: 0,
  };

  try {
    const now = new Date();
    const candidates = await NewsSource.find({
      isActive: true,
      autoFetchEnabled: true,
      feedUrl: { $type: "string", $ne: "" },
      nextFetchAt: { $lte: now },
      $or: [
        { isFetching: false },
        { fetchLockUntil: null },
        { fetchLockUntil: { $lt: now } },
      ],
    })
      .select("_id")
      .sort({ nextFetchAt: 1 })
      .limit(maxBatch);

    for (const candidate of candidates) {
      results.processed += 1;
      try {
        const fetched = await fetchNewsSourceNow({
          sourceId: candidate._id,
          triggeredBy: FETCH_TRIGGER_TYPES.SCHEDULER,
          retryLimit,
          lockOwner: `scheduler-${crypto.randomUUID().slice(0, 8)}`,
        });
        if (fetched) {
          results.succeeded += 1;
        }
      } catch (err) {
        // Already claimed by another instance (409) is not treated as a worker failure.
        if (err?.statusCode !== 409) {
          results.failed += 1;
        }
      }
    }

    return results;
  } finally {
    isTickRunning = false;
  }
};

export const startRssScheduler = () => {
  if (env.isTest || !env.rss.schedulerEnabled) {
    return null;
  }
  if (schedulerTimer) {
    return schedulerTimer;
  }

  schedulerTimer = setInterval(() => {
    runDueRssFetchesOnce().catch((err) => {
      console.error("[RSS-SCHEDULER] Tick error:", err?.message || err);
    });
  }, env.rss.pollIntervalMs);

  schedulerTimer.unref?.();
  console.log(
    `[RSS-SCHEDULER] Started (poll interval: ${env.rss.pollIntervalMs}ms, lease: ${env.rss.lockLeaseMs}ms)`
  );
  return schedulerTimer;
};

export const stopRssScheduler = () => {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
    console.log("[RSS-SCHEDULER] Stopped");
  }
};
