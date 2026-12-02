import dns from "node:dns/promises";
import net from "node:net";
import ApiError from "../../utils/ApiError.js";

const MAX_REDIRECTS = 2;
const FETCH_TIMEOUT_MS = 6000;
const MAX_RESPONSE_BYTES = 256 * 1024; // 256 KB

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
    if (ip.startsWith("fe80:") || ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("ff")) {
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
    throw new ApiError(400, "Source URL must be a valid HTTP or HTTPS URL.");
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new ApiError(400, "Only HTTP and HTTPS source URLs are permitted.");
  }

  if (parsed.username || parsed.password) {
    throw new ApiError(400, "Credentials inside source URLs are not allowed.");
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".localhost")
  ) {
    throw new ApiError(
      400,
      "Access to localhost or internal network source URLs is blocked."
    );
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new ApiError(
        400,
        "Access to private, loopback, or reserved IP addresses is blocked."
      );
    }
    return parsed;
  }

  let records;
  try {
    records = await dns.lookup(hostname, { all: true });
  } catch {
    throw new ApiError(400, "Unable to resolve source URL hostname.");
  }

  if (!records || records.length === 0) {
    throw new ApiError(400, "Source URL hostname resolved to no addresses.");
  }

  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new ApiError(
        400,
        "Source URL resolves to a restricted private or internal address."
      );
    }
  }

  return parsed;
};

const extractPlainTextFromHtml = (html = "") => {
  const withoutScripts = String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ");

  return withoutScripts.replace(/\s+/g, " ").trim().slice(0, 12000);
};

export const fetchSafeSourceContent = async (rawUrl) => {
  let currentUrl = (await assertSafeExternalUrl(rawUrl)).toString();

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let response;
    try {
      response = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "PRESSORA-Editorial-Bot/1.0",
          Accept: "text/html, text/plain;q=0.9",
        },
      });
    } catch (err) {
      if (err.name === "AbortError") {
        throw new ApiError(504, "Fetching source URL timed out.");
      }
      throw new ApiError(400, "Failed to retrieve content from source URL.");
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || hop === MAX_REDIRECTS) {
        throw new ApiError(400, "Source URL exceeded safe redirect limits.");
      }
      const nextResolved = new URL(location, currentUrl).toString();
      currentUrl = (await assertSafeExternalUrl(nextResolved)).toString();
      continue;
    }

    if (!response.ok) {
      throw new ApiError(
        400,
        `Source URL responded with HTTP status ${response.status}.`
      );
    }

    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    if (
      !contentType.includes("text/html") &&
      !contentType.includes("text/plain")
    ) {
      throw new ApiError(
        400,
        "Source URL must return readable HTML or plain text content."
      );
    }

    const arrayBuf = await response.arrayBuffer();
    if (arrayBuf.byteLength > MAX_RESPONSE_BYTES) {
      throw new ApiError(400, "Source page exceeds maximum fetch size (256KB).");
    }

    const rawText = new TextDecoder("utf-8", { fatal: false }).decode(arrayBuf);
    const cleaned = extractPlainTextFromHtml(rawText);
    if (cleaned.length < 40) {
      throw new ApiError(
        400,
        "Source URL did not contain enough readable article text."
      );
    }

    return {
      finalUrl: currentUrl,
      extractedText: cleaned,
    };
  }

  throw new ApiError(400, "Unable to fetch source URL safely.");
};
