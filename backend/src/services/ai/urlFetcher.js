import dns from "node:dns/promises";
import net from "node:net";
import env from "../../config/env.js";
import ApiError from "../../utils/ApiError.js";

const MAX_REDIRECTS = 2;
const FETCH_TIMEOUT_MS = 6000;
const MAX_RESPONSE_BYTES = 256 * 1024; // 256 KB

export const URL_FETCH_ERROR_CODES = Object.freeze({
  INVALID_URL: "URL_INVALID_FORMAT",
  UNSAFE_PROTOCOL: "SSRF_UNSAFE_PROTOCOL",
  CREDENTIALS_NOT_ALLOWED: "SSRF_CREDENTIALS_NOT_ALLOWED",
  BLOCKED_HOSTNAME: "SSRF_BLOCKED_HOSTNAME",
  PRIVATE_IP_BLOCKED: "SSRF_PRIVATE_IP_BLOCKED",
  DNS_PRIVATE_IP_BLOCKED: "SSRF_DNS_PRIVATE_IP_BLOCKED",
  DNS_RESOLUTION_FAILED: "URL_DNS_RESOLUTION_FAILED",
  REDIRECT_LIMIT_EXCEEDED: "SSRF_REDIRECT_LIMIT_EXCEEDED",
  FETCH_TIMEOUT: "URL_FETCH_TIMEOUT",
  FETCH_NETWORK_ERROR: "URL_FETCH_NETWORK_ERROR",
  UNSUPPORTED_CONTENT_TYPE: "URL_UNSUPPORTED_CONTENT_TYPE",
  RESPONSE_TOO_LARGE: "URL_RESPONSE_TOO_LARGE",
  UPSTREAM_HTTP_ERROR: "URL_UPSTREAM_HTTP_ERROR",
  INSUFFICIENT_CONTENT: "URL_INSUFFICIENT_CONTENT",
});

export const SSRF_SECURITY_ERROR_CODES = new Set([
  URL_FETCH_ERROR_CODES.INVALID_URL,
  URL_FETCH_ERROR_CODES.UNSAFE_PROTOCOL,
  URL_FETCH_ERROR_CODES.CREDENTIALS_NOT_ALLOWED,
  URL_FETCH_ERROR_CODES.BLOCKED_HOSTNAME,
  URL_FETCH_ERROR_CODES.PRIVATE_IP_BLOCKED,
  URL_FETCH_ERROR_CODES.DNS_PRIVATE_IP_BLOCKED,
  URL_FETCH_ERROR_CODES.REDIRECT_LIMIT_EXCEEDED,
]);

const createUrlError = (statusCode, message, errorCode) => {
  const err = new ApiError(statusCode, message);
  err.errorCode = errorCode;
  return err;
};

let testFetchTransport = null;
let testDnsLookup = null;

export const setUrlFetcherMocksForTesting = ({ fetchFn = null, dnsLookupFn = null } = {}) => {
  if (env.isProduction) {
    throw new Error("URL fetcher test mocks cannot be used in production mode.");
  }
  testFetchTransport = fetchFn;
  testDnsLookup = dnsLookupFn;
};

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "metadata.google.internal",
  "metadata",
]);

const isPrivateOrReservedIpv4 = (ip) => {
  const parts = ip.split(".").map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // Link-local / Cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // Multicast / Reserved
  return false;
};

export const isPrivateOrReservedIp = (rawIp) => {
  const ip = String(rawIp || "").toLowerCase().trim();
  if (!ip) return true;

  if (ip.startsWith("::ffff:")) {
    return isPrivateOrReservedIpv4(ip.slice(7));
  }

  const version = net.isIP(ip);
  if (version === 4) {
    return isPrivateOrReservedIpv4(ip);
  }
  if (version === 6) {
    if (ip === "::" || ip === "::1") return true;
    if (
      ip.startsWith("fe80:") ||
      ip.startsWith("fc") ||
      ip.startsWith("fd") ||
      ip.startsWith("ff")
    ) {
      return true;
    }
    return false;
  }

  return true;
};

export const assertSafeExternalUrl = async (rawUrl) => {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw createUrlError(
      400,
      "Source URL must be a valid HTTP or HTTPS URL.",
      URL_FETCH_ERROR_CODES.INVALID_URL
    );
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw createUrlError(
      400,
      "Only HTTP and HTTPS source URLs are permitted.",
      URL_FETCH_ERROR_CODES.UNSAFE_PROTOCOL
    );
  }

  if (parsed.username || parsed.password) {
    throw createUrlError(
      400,
      "Credentials inside source URLs are not allowed.",
      URL_FETCH_ERROR_CODES.CREDENTIALS_NOT_ALLOWED
    );
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".localhost")
  ) {
    throw createUrlError(
      400,
      "Access to localhost or internal network source URLs is blocked.",
      URL_FETCH_ERROR_CODES.BLOCKED_HOSTNAME
    );
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw createUrlError(
        400,
        "Access to private, loopback, or reserved IP addresses is blocked.",
        URL_FETCH_ERROR_CODES.PRIVATE_IP_BLOCKED
      );
    }
    return parsed;
  }

  let records;
  try {
    const lookup = !env.isProduction && testDnsLookup ? testDnsLookup : dns.lookup;
    records = await lookup(hostname, { all: true });
  } catch {
    throw createUrlError(
      400,
      "Unable to resolve source URL hostname.",
      URL_FETCH_ERROR_CODES.DNS_RESOLUTION_FAILED
    );
  }

  if (!records || records.length === 0) {
    throw createUrlError(
      400,
      "Source URL hostname resolved to no addresses.",
      URL_FETCH_ERROR_CODES.DNS_RESOLUTION_FAILED
    );
  }

  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw createUrlError(
        400,
        "Source URL resolves to a restricted private or internal address.",
        URL_FETCH_ERROR_CODES.DNS_PRIVATE_IP_BLOCKED
      );
    }
  }

  return parsed;
};

const readResponseBufferWithLimit = async (response, maxBytes) => {
  if (!response.body || typeof response.body.getReader !== "function") {
    const buf = new Uint8Array(await response.arrayBuffer());
    if (buf.byteLength > maxBytes) {
      throw createUrlError(
        400,
        `Source response exceeds maximum fetch size (${Math.round(maxBytes / 1024)}KB).`,
        URL_FETCH_ERROR_CODES.RESPONSE_TOO_LARGE
      );
    }
    return Buffer.from(buf);
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw createUrlError(
        400,
        `Source response exceeds maximum fetch size (${Math.round(maxBytes / 1024)}KB).`,
        URL_FETCH_ERROR_CODES.RESPONSE_TOO_LARGE
      );
    }
    chunks.push(Buffer.from(value));
  }

  return Buffer.concat(chunks, total);
};

const readResponseWithLimit = async (response, maxBytes) => {
  const buf = await readResponseBufferWithLimit(response, maxBytes);
  return new TextDecoder("utf-8", { fatal: false }).decode(buf);
};

const executeSafeExternalRequest = async (
  rawUrl,
  {
    method = "GET",
    accept = "text/html, text/plain;q=0.9",
    timeoutMs = FETCH_TIMEOUT_MS,
    allowedContentTypes = ["text/html", "text/plain"],
  } = {}
) => {
  let currentUrl = (await assertSafeExternalUrl(rawUrl)).toString();
  const activeFetch = !env.isProduction && testFetchTransport ? testFetchTransport : fetch;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response;
    try {
      response = await activeFetch(currentUrl, {
        method,
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "PRESSORA-Editorial-Bot/1.0",
          Accept: accept,
        },
      });
    } catch (err) {
      if (err.name === "AbortError") {
        throw createUrlError(
          504,
          "Fetching source URL timed out.",
          URL_FETCH_ERROR_CODES.FETCH_TIMEOUT
        );
      }
      throw createUrlError(
        400,
        "Failed to retrieve content from source URL.",
        URL_FETCH_ERROR_CODES.FETCH_NETWORK_ERROR
      );
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || hop === MAX_REDIRECTS) {
        throw createUrlError(
          400,
          "Source URL exceeded safe redirect limits.",
          URL_FETCH_ERROR_CODES.REDIRECT_LIMIT_EXCEEDED
        );
      }
      const nextResolved = new URL(location, currentUrl).toString();
      currentUrl = (await assertSafeExternalUrl(nextResolved)).toString();
      continue;
    }

    if (!response.ok) {
      const upstreamStatus =
        response.status === 429 || response.status >= 500
          ? response.status
          : 400;
      throw createUrlError(
        upstreamStatus,
        `Source URL responded with HTTP status ${response.status}.`,
        URL_FETCH_ERROR_CODES.UPSTREAM_HTTP_ERROR
      );
    }

    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    const matchesAllowed =
      allowedContentTypes.length === 0 ||
      allowedContentTypes.some((type) => contentType.includes(type));

    if (!matchesAllowed) {
      throw createUrlError(
        400,
        `Source URL returned unsupported content type (${contentType || "unknown"}).`,
        URL_FETCH_ERROR_CODES.UNSUPPORTED_CONTENT_TYPE
      );
    }

    return {
      finalUrl: currentUrl,
      status: response.status,
      contentType,
      response,
    };
  }

  throw createUrlError(
    400,
    "Unable to fetch source URL safely.",
    URL_FETCH_ERROR_CODES.FETCH_NETWORK_ERROR
  );
};

export const fetchSafeExternalText = async (
  rawUrl,
  {
    accept = "text/html, text/plain;q=0.9",
    timeoutMs = FETCH_TIMEOUT_MS,
    maxBytes = MAX_RESPONSE_BYTES,
    allowedContentTypes = ["text/html", "text/plain"],
  } = {}
) => {
  const { finalUrl, status, contentType, response } =
    await executeSafeExternalRequest(rawUrl, {
      method: "GET",
      accept,
      timeoutMs,
      allowedContentTypes,
    });

  const rawText = await readResponseWithLimit(response, maxBytes);
  return {
    finalUrl,
    status,
    contentType,
    rawText,
  };
};

export const fetchSafeExternalBinary = async (
  rawUrl,
  {
    accept = "image/png, image/jpeg, image/webp;q=0.9, */*;q=0.1",
    timeoutMs = FETCH_TIMEOUT_MS,
    maxBytes = 2 * 1024 * 1024,
    allowedContentTypes = ["image/"],
  } = {}
) => {
  const { finalUrl, status, contentType, response } =
    await executeSafeExternalRequest(rawUrl, {
      method: "GET",
      accept,
      timeoutMs,
      allowedContentTypes,
    });

  const contentLengthHeader = Number.parseInt(
    response.headers.get("content-length") || "",
    10
  );
  if (Number.isFinite(contentLengthHeader) && contentLengthHeader > maxBytes) {
    throw createUrlError(
      400,
      `Source response exceeds maximum fetch size (${Math.round(maxBytes / 1024)}KB).`,
      URL_FETCH_ERROR_CODES.RESPONSE_TOO_LARGE
    );
  }

  const buffer = await readResponseBufferWithLimit(response, maxBytes);
  return {
    finalUrl,
    status,
    contentType,
    buffer,
  };
};

const extractPlainTextFromHtml = (html = "", limit = 12000) => {
  const withoutScripts = String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ");

  return withoutScripts.replace(/\s+/g, " ").trim().slice(0, limit);
};

const decodeBasicEntities = (text = "") =>
  String(text)
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

const extractMetaAttribute = (html, keys = []) => {
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const patterns = [
      new RegExp(
        `<meta[^>]+(?:name|property)=["']${escaped}["'][^>]+content=["']([^"']+)["'][^>]*>`,
        "i"
      ),
      new RegExp(
        `<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["']${escaped}["'][^>]*>`,
        "i"
      ),
    ];
    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match && match[1]) {
        return decodeBasicEntities(match[1]);
      }
    }
  }
  return "";
};

export const extractHtmlMetadataAndExcerpt = (html = "", baseUrl = "") => {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const htmlLangMatch = html.match(/<html[^>]+lang=["']([^"']+)["']/i);
  const rawTitle =
    extractMetaAttribute(html, ["og:title", "twitter:title"]) ||
    (titleMatch ? decodeBasicEntities(titleMatch[1]) : "");

  const metaDescription = extractMetaAttribute(html, [
    "og:description",
    "description",
    "twitter:description",
  ]);
  const author = extractMetaAttribute(html, ["author", "article:author", "parsely-author"]);
  const publishedRaw = extractMetaAttribute(html, [
    "article:published_time",
    "publishdate",
    "pubdate",
    "og:updated_time",
  ]);

  let imageUrl = extractMetaAttribute(html, ["og:image", "twitter:image"]);
  if (imageUrl && baseUrl) {
    try {
      const resolved = new URL(imageUrl, baseUrl);
      imageUrl = ["http:", "https:"].includes(resolved.protocol)
        ? resolved.toString()
        : "";
    } catch {
      imageUrl = "";
    }
  }

  const plainExcerpt = extractPlainTextFromHtml(html, 900);
  const excerpt = (metaDescription || plainExcerpt).slice(0, 900).trim();

  let publishedAt = null;
  if (publishedRaw) {
    const parsedDate = new Date(publishedRaw);
    if (!Number.isNaN(parsedDate.getTime())) {
      publishedAt = parsedDate;
    }
  }

  return {
    headline: rawTitle.slice(0, 260),
    excerpt,
    author: author.slice(0, 160),
    publishedAt,
    imageUrl: imageUrl.slice(0, 600),
    langHint: (htmlLangMatch?.[1] || "").slice(0, 32),
  };
};

export const fetchSafeSourceContent = async (rawUrl) => {
  const { finalUrl, rawText } = await fetchSafeExternalText(rawUrl, {
    accept: "text/html, text/plain;q=0.9",
    timeoutMs: FETCH_TIMEOUT_MS,
    maxBytes: MAX_RESPONSE_BYTES,
    allowedContentTypes: ["text/html", "text/plain"],
  });

  const cleaned = extractPlainTextFromHtml(rawText, 12000);
  if (cleaned.length < 40) {
    throw new ApiError(
      400,
      "Source URL did not contain enough readable article text."
    );
  }

  return {
    finalUrl,
    extractedText: cleaned,
  };
};
