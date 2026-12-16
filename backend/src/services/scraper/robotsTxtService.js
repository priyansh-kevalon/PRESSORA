import robotsParser from "robots-parser";
import ApiError from "../../utils/ApiError.js";
import {
  DEFAULT_FETCH_USER_AGENT,
  fetchSafeExternalText,
  resolveSafeExternalTarget,
  SSRF_SECURITY_ERROR_CODES,
} from "../ai/urlFetcher.js";

export const SCRAPER_USER_AGENT = DEFAULT_FETCH_USER_AGENT;

export const ROBOTS_ERROR_CODES = Object.freeze({
  DISALLOWED: "ROBOTS_DISALLOWED",
  UNAVAILABLE: "ROBOTS_UNAVAILABLE",
});

const ROBOTS_CACHE_TTL_MS = 15 * 60 * 1000;
const ROBOTS_RESTRICTED_CACHE_TTL_MS = 60 * 1000;
const MAX_CACHE_ENTRIES = 500;
const MAX_ROBOTS_BYTES = 128 * 1024;
const DEFAULT_ROBOTS_TIMEOUT_MS = 5000;
const MAX_CRAWL_DELAY_MS = 60000;
const MAX_ROBOTS_SITEMAPS = 10;
const MAX_SITEMAP_URL_LENGTH = 2000;

const robotsCache = new Map();
const inFlightRobots = new Map();

export const clearRobotsTxtCacheForTesting = () => {
  robotsCache.clear();
  inFlightRobots.clear();
};

const setCachedEntry = (origin, entry) => {
  if (robotsCache.size >= MAX_CACHE_ENTRIES && !robotsCache.has(origin)) {
    const oldestKey = robotsCache.keys().next().value;
    if (oldestKey !== undefined) {
      robotsCache.delete(oldestKey);
    }
  }
  robotsCache.set(origin, entry);
};

const isLikelyHtmlOrBinaryRobotsBody = (rawText = "") => {
  const text = String(rawText || "");
  if (text.includes("\0")) return true;
  if (/^\s*(?:<!doctype\s+html\b|<html\b|<head\b|<body\b|<\?xml\b)/i.test(text)) {
    return true;
  }
  return false;
};

const fetchRobotsRulesForOrigin = async (origin, timeoutMs = DEFAULT_ROBOTS_TIMEOUT_MS) => {
  const robotsUrl = `${origin}/robots.txt`;

  try {
    const { rawText, contentType } = await fetchSafeExternalText(robotsUrl, {
      accept: "text/plain, */*;q=0.1",
      timeoutMs,
      maxBytes: MAX_ROBOTS_BYTES,
      allowedContentTypes: ["text/plain"],
      allowEmptyContentType: true,
      userAgent: SCRAPER_USER_AGENT,
    });

    if (!contentType && isLikelyHtmlOrBinaryRobotsBody(rawText)) {
      return {
        status: "unavailable",
        robotsUrl,
        parser: null,
        expiresAt: 0,
        errorCode: ROBOTS_ERROR_CODES.UNAVAILABLE,
      };
    }

    const parser = robotsParser(robotsUrl, rawText || "");
    const entry = {
      status: "parsed",
      robotsUrl,
      parser,
      expiresAt: Date.now() + ROBOTS_CACHE_TTL_MS,
    };
    setCachedEntry(origin, entry);
    return entry;
  } catch (err) {
    if (SSRF_SECURITY_ERROR_CODES.has(err?.errorCode)) {
      throw err;
    }

    if ([404, 410].includes(err?.upstreamStatusCode)) {
      const entry = {
        status: "not_found",
        robotsUrl,
        parser: null,
        expiresAt: Date.now() + ROBOTS_CACHE_TTL_MS,
      };
      setCachedEntry(origin, entry);
      return entry;
    }

    if ([401, 403].includes(err?.upstreamStatusCode)) {
      const entry = {
        status: "access_restricted",
        robotsUrl,
        parser: null,
        expiresAt: Date.now() + ROBOTS_RESTRICTED_CACHE_TTL_MS,
      };
      setCachedEntry(origin, entry);
      return entry;
    }

    // Fail closed for temporary upstream errors/timeouts without caching long-term.
    return {
      status: "unavailable",
      robotsUrl,
      parser: null,
      expiresAt: 0,
      errorCode: err?.errorCode || ROBOTS_ERROR_CODES.UNAVAILABLE,
    };
  }
};

const getOrLoadRobotsRules = async (origin, timeoutMs) => {
  const cached = robotsCache.get(origin);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }
  if (cached) {
    robotsCache.delete(origin);
  }

  if (inFlightRobots.has(origin)) {
    return inFlightRobots.get(origin);
  }

  const pending = fetchRobotsRulesForOrigin(origin, timeoutMs).finally(() => {
    inFlightRobots.delete(origin);
  });
  inFlightRobots.set(origin, pending);
  return pending;
};

const sanitizeExactOriginSitemaps = async (rawSitemaps = [], expectedOrigin = "") => {
  if (!Array.isArray(rawSitemaps) || !expectedOrigin) {
    return [];
  }

  const seen = new Set();
  const sanitized = [];

  for (const rawCandidate of rawSitemaps.slice(0, 25)) {
    const trimmed = String(rawCandidate || "").trim();
    if (!trimmed || trimmed.length > MAX_SITEMAP_URL_LENGTH) {
      continue;
    }

    try {
      const { url: parsed } = await resolveSafeExternalTarget(trimmed);
      if (parsed.origin !== expectedOrigin) {
        continue;
      }
      parsed.hash = "";
      const cleanUrl = parsed.toString();
      if (cleanUrl.length > MAX_SITEMAP_URL_LENGTH || seen.has(cleanUrl)) {
        continue;
      }
      seen.add(cleanUrl);
      sanitized.push(cleanUrl);
      if (sanitized.length >= MAX_ROBOTS_SITEMAPS) {
        break;
      }
    } catch {
      // Ignore malformed, off-origin, credentialed, private-IP, or non-standard-port sitemap URLs.
    }
  }

  return sanitized;
};

/**
 * Checks robots.txt permission, crawl-delay, and SSRF-validated exact-origin
 * sitemap directives for a validated external URL.
 */
export const checkRobotsPermission = async (
  rawUrl,
  { timeoutMs = DEFAULT_ROBOTS_TIMEOUT_MS, userAgent = SCRAPER_USER_AGENT } = {}
) => {
  const { url: parsed } = await resolveSafeExternalTarget(rawUrl);
  const targetUrl = parsed.toString();
  const origin = parsed.origin;

  const entry = await getOrLoadRobotsRules(origin, timeoutMs);

  if (entry.status === "not_found") {
    return {
      allowed: true,
      crawlDelayMs: 0,
      robotsUrl: entry.robotsUrl,
      status: entry.status,
      sitemaps: [],
    };
  }

  if (entry.status === "access_restricted" || entry.status === "unavailable") {
    return {
      allowed: false,
      crawlDelayMs: 0,
      robotsUrl: entry.robotsUrl,
      status: entry.status,
      sitemaps: [],
      errorCode:
        entry.status === "access_restricted"
          ? ROBOTS_ERROR_CODES.DISALLOWED
          : ROBOTS_ERROR_CODES.UNAVAILABLE,
    };
  }

  const decision = entry.parser.isAllowed(targetUrl, userAgent);
  const rawCrawlDelay = Number(entry.parser.getCrawlDelay(userAgent));
  const crawlDelayMs =
    Number.isFinite(rawCrawlDelay) && rawCrawlDelay > 0
      ? Math.min(Math.round(rawCrawlDelay * 1000), MAX_CRAWL_DELAY_MS)
      : 0;
  const rawSitemaps =
    typeof entry.parser.getSitemaps === "function"
      ? entry.parser.getSitemaps()
      : [];
  const sitemaps = await sanitizeExactOriginSitemaps(rawSitemaps, origin);

  return {
    allowed: decision !== false,
    crawlDelayMs,
    robotsUrl: entry.robotsUrl,
    status: entry.status,
    sitemaps,
  };
};

export const assertRobotsAllowed = async (rawUrl, options = {}) => {
  const result = await checkRobotsPermission(rawUrl, options);
  if (!result.allowed) {
    const isUnavailable = result.status === "unavailable";
    const err = new ApiError(
      403,
      isUnavailable
        ? `Unable to verify robots.txt policy for ${result.robotsUrl}; scraping blocked for compliance.`
        : `Target URL path is disallowed by ${result.robotsUrl} for ${SCRAPER_USER_AGENT}.`
    );
    err.errorCode = isUnavailable
      ? ROBOTS_ERROR_CODES.UNAVAILABLE
      : ROBOTS_ERROR_CODES.DISALLOWED;
    throw err;
  }
  return result;
};

/**
 * Fetches an external text resource while enforcing robots.txt policy on both
 * the initial URL and every same-origin or cross-origin redirect hop.
 */
export const fetchWithRobotsCompliance = async (
  rawUrl,
  {
    accept = "text/html, text/plain;q=0.9",
    timeoutMs,
    maxBytes,
    allowedContentTypes = ["text/html", "text/plain"],
    userAgent = SCRAPER_USER_AGENT,
    robotsTimeoutMs = DEFAULT_ROBOTS_TIMEOUT_MS,
    allowedOrigin = "",
    onRedirect = null,
  } = {}
) => {
  if (allowedOrigin) {
    let initialOrigin = "";
    try {
      initialOrigin = new URL(rawUrl).origin;
    } catch {
      initialOrigin = "";
    }
    if (!initialOrigin || initialOrigin !== allowedOrigin) {
      const originErr = new ApiError(
        400,
        `Target URL origin (${initialOrigin || "invalid"}) does not match allowed origin (${allowedOrigin}).`
      );
      originErr.errorCode = "DISCOVERY_OFF_ORIGIN";
      throw originErr;
    }
  }

  let latestRobots = await assertRobotsAllowed(rawUrl, {
    timeoutMs: robotsTimeoutMs,
    userAgent,
  });

  const fetched = await fetchSafeExternalText(rawUrl, {
    accept,
    ...(timeoutMs !== undefined ? { timeoutMs } : {}),
    ...(maxBytes !== undefined ? { maxBytes } : {}),
    allowedContentTypes,
    userAgent,
    onRedirect: async (redirectInfo) => {
      if (allowedOrigin && redirectInfo.toOrigin !== allowedOrigin) {
        const redirectErr = new ApiError(
          400,
          `Redirect target origin (${redirectInfo.toOrigin}) does not match allowed origin (${allowedOrigin}).`
        );
        redirectErr.errorCode = "DISCOVERY_OFF_ORIGIN_REDIRECT";
        throw redirectErr;
      }

      latestRobots = await assertRobotsAllowed(redirectInfo.toUrl, {
        timeoutMs: robotsTimeoutMs,
        userAgent,
      });

      if (typeof onRedirect === "function") {
        await onRedirect({
          ...redirectInfo,
          robots: latestRobots,
        });
      }
    },
  });

  return {
    ...fetched,
    robots: latestRobots,
  };
};
