import crypto from "node:crypto";
import env from "../../config/env.js";
import NewsSource, {
  SCRAPE_MODES,
  SOURCE_FETCH_STATUSES,
} from "../../models/NewsSource.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../../models/OrganizationMembership.js";
import User, { USER_ROLES } from "../../models/User.js";
import ApiError from "../../utils/ApiError.js";
import { resolveSafeExternalTarget } from "../ai/urlFetcher.js";
import { discoverWebsiteArticles } from "../scraper/websiteDiscoveryService.js";
import { scrapeWebsiteSourceCandidateToDraft } from "../scraper/webScraperService.js";

const DEFAULT_SCRAPE_LEASE_MS = Math.max(env.rss.lockLeaseMs || 120000, 15000);
const DEFAULT_HEARTBEAT_MS = 15000;
const MAX_CANDIDATES_HARD_CAP = 40;
const MAX_PAGES_HARD_CAP = 5;
const MIN_CRAWL_DELAY_MS = 250;
const MAX_CRAWL_DELAY_MS = 5000;

const createLeaseError = (message, code = "LEASE_LOST") => {
  const err = new ApiError(409, message);
  err.code = code;
  return err;
};

const isLeaseError = (err) => err?.code === "LEASE_LOST" || err?.code === "LEASE_ABORTED";

const toId = (value) => (value?._id || value || "").toString();

const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (!signal) {
      setTimeout(resolve, ms);
      return;
    }
    if (signal.aborted) {
      reject(createLeaseError("Website scrape run aborted.", "LEASE_ABORTED"));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      reject(createLeaseError("Website scrape run aborted.", "LEASE_ABORTED"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });

const computeBackoffMinutes = ({ baseMinutes, maxMinutes, failureCount }) => {
  const safeBase = Math.max(1, Number(baseMinutes) || 30);
  const safeMax = Math.max(safeBase, Number(maxMinutes) || 1440);
  const safeFailures = Math.max(1, Number(failureCount) || 1);
  const exponent = Math.max(0, safeFailures - 1);
  const delay = Math.min(safeMax, safeBase * (2 ** exponent));
  return Math.min(safeMax, Math.max(safeBase, delay));
};

const normalizeCrawlDelayMs = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.min(MAX_CRAWL_DELAY_MS, Math.max(MIN_CRAWL_DELAY_MS, Math.round(parsed)));
};

const isEligibleSourceShape = (source) => {
  if (!source) return false;
  if (!source.isActive) return false;
  if (!source.scrapingEnabled) return false;
  if (String(source.scrapeMode || "") !== SCRAPE_MODES.WEBSITE_DISCOVERY) return false;
  if (!String(source.websiteUrl || "").trim()) return false;
  if (!source.scrapeDraftAuthor) return false;
  return true;
};

export const resolveRuntimeScrapeDraftAuthor = async ({ organizationId, authorId }) => {
  if (!authorId) {
    throw new ApiError(400, "A designated scrape draft author is required when website scraping is enabled.");
  }
  const user = await User.findById(authorId).select("_id isActive");
  if (!user) {
    throw new ApiError(400, "Designated scrape draft author was not found.");
  }
  if (!user.isActive) {
    throw new ApiError(400, "Designated scrape draft author is not active.");
  }

  const membership = await OrganizationMembership.findOne({
    organization: organizationId,
    user: user._id,
  }).select("_id status role");
  if (!membership) {
    throw new ApiError(400, "Designated scrape draft author must be a member of this organization.");
  }
  if (membership.status !== MEMBERSHIP_STATUSES.ACTIVE) {
    throw new ApiError(400, "Designated scrape draft author must have an active organization membership.");
  }
  if (![USER_ROLES.ADMIN, USER_ROLES.EDITOR].includes(membership.role)) {
    throw new ApiError(400, "Designated scrape draft author must have an active Admin or Editor role.");
  }

  return {
    user,
    membership,
    role: membership.role,
  };
};

export const acquireWebsiteScrapeLease = async ({
  sourceId,
  organizationId,
  now = new Date(),
  lockOwner = `scrape-${crypto.randomUUID()}`,
  leaseMs = DEFAULT_SCRAPE_LEASE_MS,
}) => {
  const safeLeaseMs = Math.max(5000, Number(leaseMs) || DEFAULT_SCRAPE_LEASE_MS);
  const lockUntil = new Date(now.getTime() + safeLeaseMs);

  const claimed = await NewsSource.findOneAndUpdate(
    {
      _id: sourceId,
      ...(organizationId ? { organization: organizationId } : {}),
      isActive: true,
      scrapingEnabled: true,
      scrapeMode: SCRAPE_MODES.WEBSITE_DISCOVERY,
      websiteUrl: { $type: "string", $ne: "" },
      scrapeDraftAuthor: { $ne: null },
      $and: [
        {
          $or: [
            { isScraping: false },
            { scrapeLockUntil: null },
            { scrapeLockUntil: { $lt: now } },
          ],
        },
        {
          $or: [
            { scrapeBackoffUntil: null },
            { scrapeBackoffUntil: { $lte: now } },
          ],
        },
      ],
    },
    {
      $set: {
        isScraping: true,
        scrapeLockUntil: lockUntil,
        scrapeLockOwner: lockOwner,
      },
    },
    { new: true }
  );

  return { claimed, lockOwner, leaseMs: safeLeaseMs, lockUntil };
};

export const renewWebsiteScrapeLease = async ({
  sourceId,
  organizationId,
  lockOwner,
  leaseMs = DEFAULT_SCRAPE_LEASE_MS,
  now = new Date(),
}) => {
  const safeLeaseMs = Math.max(5000, Number(leaseMs) || DEFAULT_SCRAPE_LEASE_MS);
  return NewsSource.findOneAndUpdate(
    {
      _id: sourceId,
      ...(organizationId ? { organization: organizationId } : {}),
      isScraping: true,
      scrapeLockOwner: lockOwner,
      scrapeLockUntil: { $gt: now },
    },
    {
      $set: {
        scrapeLockUntil: new Date(now.getTime() + safeLeaseMs),
      },
    },
    { new: true }
  ).select("_id scrapeLockOwner scrapeLockUntil isScraping organization");
};

export const releaseWebsiteScrapeLease = async ({
  sourceId,
  organizationId,
  lockOwner,
  updates = {},
  now = new Date(),
}) => {
  return NewsSource.findOneAndUpdate(
    {
      _id: sourceId,
      ...(organizationId ? { organization: organizationId } : {}),
      scrapeLockOwner: lockOwner,
      isScraping: true,
      scrapeLockUntil: { $gt: now },
    },
    {
      $set: {
        ...updates,
        isScraping: false,
        scrapeLockUntil: null,
        scrapeLockOwner: "",
      },
    },
    { new: true }
  );
};

const buildTerminalSourceUpdate = ({
  source,
  now,
  outcome,
  errorMessage = "",
}) => {
  const base = {
    lastScrapeAt: now,
    lastScrapeStatus: outcome,
    lastScrapeError: String(errorMessage || "").slice(0, 600),
  };

  const intervalMinutes = Math.max(30, Number(source?.scrapeIntervalMinutes) || 360);
  const currentFailures = Math.max(0, Number(source?.consecutiveScrapeFailures) || 0);

  if (outcome === SOURCE_FETCH_STATUSES.SUCCESS) {
    const next = new Date(now.getTime() + intervalMinutes * 60 * 1000);
    return {
      ...base,
      consecutiveScrapeFailures: 0,
      scrapeBackoffUntil: null,
      nextScrapeAt: next,
    };
  }

  if (outcome === SOURCE_FETCH_STATUSES.PARTIAL) {
    // Conservative bounded retry: keep the existing failure streak unchanged,
    // but do not clear backoff and retry within the configured bounded window.
    const failureCount = Math.max(1, currentFailures);
    const backoffMinutes = computeBackoffMinutes({
      baseMinutes: source?.scrapeBackoffBaseMinutes,
      maxMinutes: source?.scrapeBackoffMaxMinutes,
      failureCount,
    });
    const next = new Date(now.getTime() + backoffMinutes * 60 * 1000);
    return {
      ...base,
      consecutiveScrapeFailures: currentFailures,
      scrapeBackoffUntil: next,
      nextScrapeAt: next,
    };
  }

  const failureCount = currentFailures + 1;
  const backoffMinutes = computeBackoffMinutes({
    baseMinutes: source?.scrapeBackoffBaseMinutes,
    maxMinutes: source?.scrapeBackoffMaxMinutes,
    failureCount,
  });
  const next = new Date(now.getTime() + backoffMinutes * 60 * 1000);
  return {
    ...base,
    consecutiveScrapeFailures: failureCount,
    scrapeBackoffUntil: next,
    nextScrapeAt: next,
  };
};

const assertLeaseOwnership = async ({
  sourceId,
  organizationId,
  lockOwner,
  now = new Date(),
}) => {
  const current = await NewsSource.findOne({
    _id: sourceId,
    organization: organizationId,
    isScraping: true,
    scrapeLockOwner: lockOwner,
    scrapeLockUntil: { $gt: now },
  }).select("_id");
  if (!current) {
    throw createLeaseError("Website scrape lease ownership was lost.", "LEASE_LOST");
  }
};

const markLeaseLost = (controller, reason) => {
  if (controller && !controller.signal.aborted) {
    controller.abort(reason || createLeaseError("Website scrape lease ownership was lost.", "LEASE_LOST"));
  }
};

export const processClaimedWebsiteScrapeSource = async ({
  source,
  lockOwner,
  leaseMs = DEFAULT_SCRAPE_LEASE_MS,
  heartbeatMs = DEFAULT_HEARTBEAT_MS,
  now = new Date(),
  signal: externalSignal = null,
}) => {
  if (!source?._id) {
    throw new ApiError(400, "A claimed website scrape source is required.");
  }

  const organizationId = source.organization?._id || source.organization;
  const sourceId = source._id;
  const controller = new AbortController();
  const onExternalAbort = () => markLeaseLost(controller, externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) onExternalAbort();
    else externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }

  let heartbeat = null;
  let finished = false;
  let systemicFailure = null;
  const startedAt = Date.now();
  const summary = {
    sourceId: toId(sourceId),
    organizationId: toId(organizationId),
    lockOwner,
    status: SOURCE_FETCH_STATUSES.FAILED,
    candidatesDiscovered: 0,
    candidatesAttempted: 0,
    created: 0,
    reused: 0,
    duplicates: 0,
    skipped: 0,
    failed: 0,
    errors: [],
  };

  const assertCanContinue = async () => {
    if (controller.signal.aborted) {
      throw controller.signal.reason || createLeaseError("Website scrape run aborted.", "LEASE_ABORTED");
    }
    await assertLeaseOwnership({
      sourceId,
      organizationId,
      lockOwner,
      now: new Date(),
    });
  };

  const startHeartbeat = () => {
    const ms = Math.max(1000, Number(heartbeatMs) || DEFAULT_HEARTBEAT_MS);
    let renewalInFlight = false;
    heartbeat = setInterval(async () => {
      if (finished || controller.signal.aborted || renewalInFlight) return;
      renewalInFlight = true;
      try {
        const renewed = await renewWebsiteScrapeLease({
          sourceId,
          organizationId,
          lockOwner,
          leaseMs,
          now: new Date(),
        });
        if (!renewed && !finished) {
          markLeaseLost(controller, createLeaseError("Website scrape lease renewal failed.", "LEASE_LOST"));
        }
      } catch {
        if (!finished) {
          markLeaseLost(controller, createLeaseError("Website scrape lease renewal failed.", "LEASE_LOST"));
        }
      } finally {
        renewalInFlight = false;
      }
    }, ms);
    heartbeat.unref?.();
  };

  const stopHeartbeat = () => {
    finished = true;
    if (heartbeat) {
      clearInterval(heartbeat);
      heartbeat = null;
    }
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  };

  const recordError = (message) => {
    const safe = String(message || "Unknown scrape error").slice(0, 300);
    if (summary.errors.length < 10) summary.errors.push(safe);
  };

  const classifyOutcome = () => {
    const hasSuccess =
      summary.created > 0 || summary.reused > 0 || summary.duplicates > 0;
    const hasFailures = summary.failed > 0;

    if (systemicFailure || (!hasSuccess && hasFailures)) {
      return {
        outcome: SOURCE_FETCH_STATUSES.FAILED,
        errorMessage:
          summary.errors[0] || "Website scrape failed for all candidates.",
      };
    }

    if (hasSuccess && hasFailures) {
      return {
        outcome: SOURCE_FETCH_STATUSES.PARTIAL,
        errorMessage:
          summary.errors[0] || "Some website scrape candidates failed.",
      };
    }

    return { outcome: SOURCE_FETCH_STATUSES.SUCCESS, errorMessage: "" };
  };

  const finalize = async (outcome, errorMessage = "") => {
    // Final lease/abort check immediately before the terminal persistence write.
    await assertCanContinue();

    summary.status = outcome;
    const finalizedAt = now instanceof Date ? new Date(now.getTime()) : new Date(now);
    const updates = buildTerminalSourceUpdate({
      source,
      now: finalizedAt,
      outcome,
      errorMessage,
    });
    const released = await releaseWebsiteScrapeLease({
      sourceId,
      organizationId,
      lockOwner,
      updates,
      now: finalizedAt,
    });
    if (!released) {
      throw createLeaseError("Website scrape lease ownership was lost before final update.", "LEASE_LOST");
    }
    return { ...summary, durationMs: Date.now() - startedAt };
  };

  startHeartbeat();

  try {
    await assertCanContinue();

    // Runtime validation (never trust stored config).
    if (!isEligibleSourceShape(source)) {
      throw new ApiError(400, "Website scrape source is not eligible for scraping.");
    }

    const { membership } = await resolveRuntimeScrapeDraftAuthor({
      organizationId,
      authorId: source.scrapeDraftAuthor,
    });
    const authorRole = membership.role;

    // Runtime SSRF validation of stored website URL before any outbound fetch/discovery.
    const { url: safeWebsiteUrl } = await resolveSafeExternalTarget(source.websiteUrl);
    const safeWebsiteUrlString = safeWebsiteUrl.toString();
    const allowedOrigin = safeWebsiteUrl.origin;

    const useSitemap = source.scrapeUseSitemap !== false;
    const useHomepage = source.scrapeUseHomepage !== false;
    if (!useSitemap && !useHomepage) {
      throw new ApiError(400, "Website scraping requires sitemap and/or homepage discovery to be enabled.");
    }

    const maxCandidates = Math.min(
      MAX_CANDIDATES_HARD_CAP,
      Math.max(1, Number(source.scrapeMaxArticleCandidatesPerRun) || 20)
    );
    const maxPagesPerRun = Math.min(
      MAX_PAGES_HARD_CAP,
      Math.max(1, Number(source.scrapeMaxPagesPerRun) || 1)
    );
    // Total discovery fetch budget: one homepage plus remaining sitemap documents.
    const homepageBudget = useHomepage ? 1 : 0;
    const sitemapBudget = Math.max(0, maxPagesPerRun - homepageBudget);

    // Discovery (Batch 3A) - bounded, robots/SSRF/same-origin enforced.
    const discovery = await discoverWebsiteArticles({
      organizationId,
      websiteUrl: safeWebsiteUrlString,
      maxCandidates,
      timeoutMs: env.rss.fetchTimeoutMs,
      checkExistingDuplicates: true,
      useSitemap,
      useHomepage,
      maxSitemapDocuments: sitemapBudget,
      maxHomepagePages: homepageBudget,
    });

    await assertCanContinue();

    const candidates = Array.isArray(discovery?.candidates) ? discovery.candidates : [];
    summary.candidatesDiscovered = candidates.length;
    summary.skipped += Number(discovery?.stats?.alreadyCollectedCount || 0);

    if (candidates.length === 0) {
      // No candidates is not a systemic scrape failure; schedule next normal run.
      return await finalize(SOURCE_FETCH_STATUSES.SUCCESS, "");
    }

    const crawlDelayMs = normalizeCrawlDelayMs(discovery?.robots?.crawlDelayMs);

    for (let index = 0; index < candidates.length; index += 1) {
      await assertCanContinue();
      if (controller.signal.aborted) {
        throw controller.signal.reason || createLeaseError("Website scrape run aborted.", "LEASE_ABORTED");
      }

      const candidate = candidates[index];
      summary.candidatesAttempted += 1;

      try {
        const result = await scrapeWebsiteSourceCandidateToDraft({
          organizationId,
          actorId: source.scrapeDraftAuthor,
          actorRole: authorRole,
          sourceDoc: source,
          sourceUrl: candidate.url,
          allowedOrigin,
          assertCanWrite: async () => {
            await assertCanContinue();
          },
          signal: controller.signal,
        });

        if (result?.reusedExistingDraft || result?.duplicateUrl) {
          summary.duplicates += 1;
          if (result?.reusedExistingDraft) summary.reused += 1;
        } else {
          summary.created += 1;
        }
      } catch (err) {
        if (isLeaseError(err) || controller.signal.aborted) {
          throw err;
        }

        // Candidate-level handling. Duplicates/races are safe skips.
        if (err?.statusCode === 409) {
          summary.duplicates += 1;
          continue;
        }

        summary.failed += 1;
        recordError(err?.message || "Candidate scrape failed");
        // Continue with remaining candidates (sequential, bounded). A systemic error will be detected below.
      }

      if (crawlDelayMs > 0 && index < candidates.length - 1) {
        await sleep(crawlDelayMs, controller.signal);
      }
    }

    await assertCanContinue();

    const { outcome, errorMessage } = classifyOutcome();
    return await finalize(outcome, errorMessage);
  } catch (err) {
    if (isLeaseError(err) || controller.signal.aborted) {
      // No writes after lease loss/abort.
      throw err;
    }

    // Any error escaping candidate-level handling is systemic. It outranks
    // partial candidate success and must produce a failed terminal state.
    systemicFailure = err;
    summary.failed = Math.max(summary.failed, 1);
    recordError(err?.message || "Website scrape run failed");
    try {
      const { outcome, errorMessage } = classifyOutcome();
      return await finalize(outcome, errorMessage);
    } catch (releaseErr) {
      if (isLeaseError(releaseErr)) throw releaseErr;
      throw err;
    }
  } finally {
    stopHeartbeat();
  }
};

export const runWebsiteScrapeForSource = async ({
  sourceId,
  organizationId = null,
  now = new Date(),
  leaseMs = DEFAULT_SCRAPE_LEASE_MS,
  heartbeatMs = DEFAULT_HEARTBEAT_MS,
  lockOwner = `scrape-${crypto.randomUUID()}`,
  signal = null,
} = {}) => {
  if (!sourceId) {
    throw new ApiError(400, "sourceId is required.");
  }

  const lease = await acquireWebsiteScrapeLease({
    sourceId,
    organizationId,
    now,
    lockOwner,
    leaseMs,
  });

  if (!lease.claimed) {
    return { claimed: false, reason: "not_eligible_or_locked", sourceId: toId(sourceId) };
  }

  const result = await processClaimedWebsiteScrapeSource({
    source: lease.claimed,
    lockOwner: lease.lockOwner,
    leaseMs: lease.leaseMs,
    heartbeatMs,
    now,
    signal,
  });

  return { claimed: true, ...result };
};
