import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { Readable } from "node:stream";
import env from "../../config/env.js";
import ApiError from "../../utils/ApiError.js";

const MAX_REDIRECTS = 2;
const FETCH_TIMEOUT_MS = 6000;
const MAX_RESPONSE_BYTES = 256 * 1024; // 256 KB
export const DEFAULT_FETCH_USER_AGENT = "PRESSORA-Editorial-Bot/1.0";

const APPROVED_PROTOCOL_PORTS = Object.freeze({
  "http:": new Set(["", "80"]),
  "https:": new Set(["", "443"]),
});

export const URL_FETCH_ERROR_CODES = Object.freeze({
  INVALID_URL: "URL_INVALID_FORMAT",
  UNSAFE_PROTOCOL: "SSRF_UNSAFE_PROTOCOL",
  UNSUPPORTED_PORT: "SSRF_UNSUPPORTED_PORT",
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
  URL_FETCH_ERROR_CODES.UNSUPPORTED_PORT,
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
let testHttpAgentFactory = null;

export const setUrlFetcherMocksForTesting = ({
  fetchFn = null,
  dnsLookupFn = null,
  httpAgentFn = null,
} = {}) => {
  if (env.isProduction) {
    throw new Error("URL fetcher test mocks cannot be used in production mode.");
  }
  testFetchTransport = fetchFn;
  testDnsLookup = dnsLookupFn;
  testHttpAgentFactory = httpAgentFn;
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

const normalizeHostIpLiteral = (host = "") => {
  const raw = String(host || "").toLowerCase().trim();
  const stripped =
    raw.startsWith("[") && raw.endsWith("]") ? raw.slice(1, -1) : raw;
  const zoneIdx = stripped.indexOf("%");
  return zoneIdx !== -1 ? stripped.slice(0, zoneIdx) : stripped;
};

const hextetsToIpv4 = (hi, lo) =>
  `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;

const parseIpv6Hextets = (rawIp = "") => {
  const ip = normalizeHostIpLiteral(rawIp);
  if (net.isIP(ip) !== 6) return null;

  let working = ip;
  const lastColon = working.lastIndexOf(":");
  if (lastColon !== -1 && working.slice(lastColon + 1).includes(".")) {
    const ipv4Part = working.slice(lastColon + 1);
    if (net.isIP(ipv4Part) !== 4) return null;
    const octets = ipv4Part.split(".").map((n) => Number.parseInt(n, 10));
    const hiHex = ((octets[0] << 8) | octets[1]).toString(16);
    const loHex = ((octets[2] << 8) | octets[3]).toString(16);
    working = `${working.slice(0, lastColon + 1)}${hiHex}:${loHex}`;
  }

  const compressionCount = working.split("::").length - 1;
  if (compressionCount > 1) return null;

  let parts;
  if (compressionCount === 1) {
    const [leftRaw, rightRaw] = working.split("::");
    const left = leftRaw ? leftRaw.split(":") : [];
    const right = rightRaw ? rightRaw.split(":") : [];
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    parts = [...left, ...Array(missing).fill("0"), ...right];
  } else {
    parts = working.split(":");
  }

  if (parts.length !== 8) return null;

  const hextets = parts.map((group) => Number.parseInt(group || "0", 16));
  if (hextets.some((h) => Number.isNaN(h) || h < 0 || h > 0xffff)) {
    return null;
  }
  return hextets;
};

export const isPrivateOrReservedIp = (rawIp) => {
  const ip = normalizeHostIpLiteral(rawIp);
  if (!ip) return true;

  const version = net.isIP(ip);
  if (version === 4) {
    return isPrivateOrReservedIpv4(ip);
  }
  if (version === 6) {
    const h = parseIpv6Hextets(ip);
    if (!h) return true;

    const allZeroHigh96 =
      h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0;

    // ::/128 (unspecified) and ::1/128 (loopback) and ::/96 (IPv4-compatible IPv6)
    if (allZeroHigh96) {
      return true;
    }

    // ::ffff:0:0/96 (IPv4-mapped IPv6)
    if (
      h[0] === 0 &&
      h[1] === 0 &&
      h[2] === 0 &&
      h[3] === 0 &&
      h[4] === 0 &&
      h[5] === 0xffff
    ) {
      return isPrivateOrReservedIpv4(hextetsToIpv4(h[6], h[7]));
    }

    // ::ffff:0:0:0/96 (IPv4-translated SIIT)
    if (
      h[0] === 0 &&
      h[1] === 0 &&
      h[2] === 0 &&
      h[3] === 0 &&
      h[4] === 0xffff &&
      h[5] === 0
    ) {
      return isPrivateOrReservedIpv4(hextetsToIpv4(h[6], h[7]));
    }

    // 64:ff9b::/96 (NAT64 well-known) and 64:ff9b:1::/48 (NAT64 local-use)
    if (h[0] === 0x0064 && h[1] === 0xff9b) {
      if (h[2] === 0x0001) return true;
      if (h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0) {
        return true;
      }
    }

    // 100::/64 (Discard-Only)
    if (h[0] === 0x0100 && h[1] === 0 && h[2] === 0 && h[3] === 0) {
      return true;
    }

    // 2001::/32 (Teredo tunneling), 2001:2::/48 (Benchmarking),
    // 2001:10::/28 (ORCHID), 2001:20::/28 (ORCHIDv2), 2001:db8::/32 (Documentation)
    if (h[0] === 0x2001) {
      if (h[1] === 0x0000) return true;
      if (h[1] === 0x0002 && h[2] === 0x0000) return true;
      if ((h[1] & 0xfff0) === 0x0010 || (h[1] & 0xfff0) === 0x0020) return true;
      if (h[1] === 0x0db8) return true;
    }

    // 2002::/16 (6to4) - inspect embedded IPv4 address in h[1], h[2]
    if (h[0] === 0x2002) {
      return isPrivateOrReservedIpv4(hextetsToIpv4(h[1], h[2]));
    }

    // fc00::/7 (Unique Local Addresses: fc00:: - fdff::)
    if ((h[0] & 0xfe00) === 0xfc00) {
      return true;
    }

    // fe80::/10 (Link-Local Unicast: fe80:: - febf::)
    if ((h[0] & 0xffc0) === 0xfe80) {
      return true;
    }

    // fec0::/10 (Deprecated Site-Local: fec0:: - feff::)
    if ((h[0] & 0xffc0) === 0xfec0) {
      return true;
    }

    // ff00::/8 (Multicast)
    if ((h[0] & 0xff00) === 0xff00) {
      return true;
    }

    return false;
  }

  return true;
};

export const resolveSafeExternalTarget = async (rawUrl) => {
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

  const allowedPorts = APPROVED_PROTOCOL_PORTS[parsed.protocol];
  if (!allowedPorts || !allowedPorts.has(parsed.port || "")) {
    throw createUrlError(
      400,
      "Only standard HTTP (80) and HTTPS (443) ports are permitted.",
      URL_FETCH_ERROR_CODES.UNSUPPORTED_PORT
    );
  }

  const hostname = parsed.hostname.toLowerCase();
  const normalizedIpHost = normalizeHostIpLiteral(hostname);
  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    BLOCKED_HOSTNAMES.has(normalizedIpHost) ||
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

  const ipVersion = net.isIP(normalizedIpHost);
  if (ipVersion) {
    if (isPrivateOrReservedIp(normalizedIpHost)) {
      throw createUrlError(
        400,
        "Access to private, loopback, or reserved IP addresses is blocked.",
        URL_FETCH_ERROR_CODES.PRIVATE_IP_BLOCKED
      );
    }
    return {
      url: parsed,
      address: normalizedIpHost,
      family: ipVersion,
      records: [{ address: normalizedIpHost, family: ipVersion }],
    };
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

  const primary = records[0];
  const resolvedAddress = normalizeHostIpLiteral(primary.address);
  const resolvedFamily = primary.family || net.isIP(resolvedAddress) || 4;

  return {
    url: parsed,
    address: resolvedAddress,
    family: resolvedFamily,
    records,
  };
};

export const assertSafeExternalUrl = async (rawUrl) => {
  const resolved = await resolveSafeExternalTarget(rawUrl);
  return resolved.url;
};

/**
 * Pins Node socket resolution strictly to the IP verified by `resolveSafeExternalTarget`,
 * preventing DNS rebinding (TOCTOU) between validation and TCP connection.
 */
export const createPinnedDnsLookup = ({
  expectedHostname,
  resolvedAddress,
  resolvedFamily = 4,
}) => {
  const expected = String(expectedHostname || "").toLowerCase();
  const safeAddress = normalizeHostIpLiteral(resolvedAddress);
  const safeFamily = resolvedFamily || net.isIP(safeAddress) || 4;

  return (hostname, options, callback) => {
    const cb = typeof options === "function" ? options : callback;
    const opts = typeof options === "function" ? {} : options || {};
    const requested = String(hostname || "").toLowerCase();

    if (!expected || requested !== expected || isPrivateOrReservedIp(safeAddress)) {
      cb(
        createUrlError(
          400,
          "Source URL DNS pinning rejected an unexpected or private address.",
          URL_FETCH_ERROR_CODES.DNS_PRIVATE_IP_BLOCKED
        )
      );
      return;
    }

    if (opts.all) {
      cb(null, [{ address: safeAddress, family: safeFamily }]);
      return;
    }

    cb(null, safeAddress, safeFamily);
  };
};

const createTimeoutError = () =>
  createUrlError(
    504,
    "Fetching source URL timed out.",
    URL_FETCH_ERROR_CODES.FETCH_TIMEOUT
  );

const readWithAbortSignal = (readPromise, signal, onAbortCancel) => {
  if (!signal) return readPromise;
  if (signal.aborted) {
    Promise.resolve(onAbortCancel?.()).catch(() => {});
    return Promise.reject(createTimeoutError());
  }

  return new Promise((resolve, reject) => {
    const handleAbort = () => {
      Promise.resolve(onAbortCancel?.()).catch(() => {});
      reject(createTimeoutError());
    };
    signal.addEventListener("abort", handleAbort, { once: true });

    readPromise.then(
      (value) => {
        signal.removeEventListener("abort", handleAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener("abort", handleAbort);
        if (err?.name === "AbortError" || signal.aborted) {
          reject(createTimeoutError());
        } else {
          reject(err);
        }
      }
    );
  });
};

const readResponseBufferWithLimit = async (response, maxBytes, signal = null) => {
  if (!response.body || typeof response.body.getReader !== "function") {
    const rawBuf = await readWithAbortSignal(
      response.arrayBuffer(),
      signal,
      () => response.body?.cancel?.()
    );
    const buf = new Uint8Array(rawBuf);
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
  const cancelStream = () => reader.cancel().catch(() => {});
  const chunks = [];
  let total = 0;

  while (true) {
    const { done, value } = await readWithAbortSignal(
      reader.read(),
      signal,
      cancelStream
    );
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await cancelStream();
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

const readResponseWithLimit = async (response, maxBytes, signal = null) => {
  const buf = await readResponseBufferWithLimit(response, maxBytes, signal);
  return new TextDecoder("utf-8", { fatal: false }).decode(buf);
};

const executePinnedHttpRequest = (
  target,
  { method = "GET", headers = {}, signal } = {}
) =>
  new Promise((resolve, reject) => {
    const { url: parsed, address, family } = target;
    const client = parsed.protocol === "https:" ? https : http;
    const normalizedRequestHostname = normalizeHostIpLiteral(parsed.hostname);
    const pinnedLookup = createPinnedDnsLookup({
      expectedHostname: normalizedRequestHostname,
      resolvedAddress: address,
      resolvedFamily: family,
    });
    const customAgent =
      !env.isProduction && testHttpAgentFactory
        ? testHttpAgentFactory({ target, client })
        : undefined;

    let settled = false;
    const settleReject = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const req = client.request(
      {
        protocol: parsed.protocol,
        hostname: normalizedRequestHostname,
        port: parsed.port || (parsed.protocol === "https:" ? 443 : 80),
        path: `${parsed.pathname}${parsed.search}`,
        method,
        headers: {
          Host: parsed.host,
          ...headers,
        },
        signal,
        lookup: pinnedLookup,
        ...(customAgent ? { agent: customAgent } : {}),
      },
      (res) => {
        const remoteAddr = res.socket?.remoteAddress;
        if (remoteAddr && isPrivateOrReservedIp(remoteAddr)) {
          res.destroy();
          settleReject(
            createUrlError(
              400,
              "Source connection resolved to a restricted private IP address.",
              URL_FETCH_ERROR_CODES.DNS_PRIVATE_IP_BLOCKED
            )
          );
          return;
        }

        const handleAbortAfterHeaders = () => {
          const timeoutErr = createTimeoutError();
          res.destroy(timeoutErr);
          req.destroy(timeoutErr);
        };
        if (signal) {
          signal.addEventListener("abort", handleAbortAfterHeaders, { once: true });
          const cleanupAbort = () =>
            signal.removeEventListener("abort", handleAbortAfterHeaders);
          res.once("close", cleanupAbort);
          res.once("end", cleanupAbort);
        }

        const responseHeaders = new Headers();
        for (const [key, val] of Object.entries(res.headers || {})) {
          if (Array.isArray(val)) {
            val.forEach((v) => responseHeaders.append(key, v));
          } else if (val !== undefined) {
            responseHeaders.set(key, String(val));
          }
        }

        const statusCode = res.statusCode || 500;
        if (settled) return;
        settled = true;
        resolve({
          status: statusCode,
          ok: statusCode >= 200 && statusCode < 300,
          headers: responseHeaders,
          body: Readable.toWeb(res),
        });
      }
    );

    req.on("socket", (socket) => {
      socket.on("connect", () => {
        if (socket.remoteAddress && isPrivateOrReservedIp(socket.remoteAddress)) {
          req.destroy(
            createUrlError(
              400,
              "Source connection resolved to a restricted private IP address.",
              URL_FETCH_ERROR_CODES.DNS_PRIVATE_IP_BLOCKED
            )
          );
        }
      });
    });

    req.on("error", (err) => {
      settleReject(err);
    });

    req.end();
  });

const executeSafeExternalRequest = async (
  rawUrl,
  {
    method = "GET",
    accept = "text/html, text/plain;q=0.9",
    signal = null,
    timeoutMs = FETCH_TIMEOUT_MS,
    allowedContentTypes = ["text/html", "text/plain"],
    allowEmptyContentType = false,
    userAgent = DEFAULT_FETCH_USER_AGENT,
    onRedirect = null,
  } = {}
) => {
  let target = await resolveSafeExternalTarget(rawUrl);
  let currentUrl = target.url.toString();
  const useMockTransport = !env.isProduction && Boolean(testFetchTransport);

  const ownController = signal ? null : new AbortController();
  const activeSignal = signal || ownController.signal;
  const ownTimer = ownController
    ? setTimeout(() => ownController.abort(), timeoutMs)
    : null;

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      if (activeSignal.aborted) {
        throw createTimeoutError();
      }

      const requestHeaders = {
        "User-Agent": userAgent,
        Accept: accept,
      };

      let response;
      try {
        response = useMockTransport
          ? await testFetchTransport(currentUrl, {
              method,
              redirect: "manual",
              signal: activeSignal,
              headers: requestHeaders,
            })
          : await executePinnedHttpRequest(target, {
              method,
              headers: requestHeaders,
              signal: activeSignal,
            });
      } catch (err) {
        if (err instanceof ApiError) {
          throw err;
        }
        if (err?.name === "AbortError" || activeSignal.aborted) {
          throw createTimeoutError();
        }
        throw createUrlError(
          400,
          "Failed to retrieve content from source URL.",
          URL_FETCH_ERROR_CODES.FETCH_NETWORK_ERROR
        );
      }

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        await response.body?.cancel?.().catch(() => {});
        if (!location || hop === MAX_REDIRECTS) {
          throw createUrlError(
            400,
            "Source URL exceeded safe redirect limits.",
            URL_FETCH_ERROR_CODES.REDIRECT_LIMIT_EXCEEDED
          );
        }
        const nextResolved = new URL(location, currentUrl).toString();
        const nextTarget = await resolveSafeExternalTarget(nextResolved);
        const nextUrl = nextTarget.url.toString();
        if (typeof onRedirect === "function") {
          await onRedirect({
            fromUrl: currentUrl,
            toUrl: nextUrl,
            fromOrigin: new URL(currentUrl).origin,
            toOrigin: nextTarget.url.origin,
            isCrossOrigin: new URL(currentUrl).origin !== nextTarget.url.origin,
            target: nextTarget,
          });
        }
        target = nextTarget;
        currentUrl = nextUrl;
        continue;
      }

      if (!response.ok) {
        await response.body?.cancel?.().catch(() => {});
        const upstreamStatus =
          response.status === 429 || response.status >= 500
            ? response.status
            : 400;
        const err = createUrlError(
          upstreamStatus,
          `Source URL responded with HTTP status ${response.status}.`,
          URL_FETCH_ERROR_CODES.UPSTREAM_HTTP_ERROR
        );
        err.upstreamStatusCode = response.status;
        throw err;
      }

      const contentType = (response.headers.get("content-type") || "").toLowerCase();
      const matchesAllowed =
        allowedContentTypes.length === 0 ||
        (!contentType && allowEmptyContentType) ||
        allowedContentTypes.some((type) => contentType.includes(type));

      if (!matchesAllowed) {
        await response.body?.cancel?.().catch(() => {});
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
  } finally {
    if (ownTimer) {
      clearTimeout(ownTimer);
    }
  }
};

const assertContentLengthWithinLimit = async (response, maxBytes) => {
  const contentLengthHeader = Number.parseInt(
    response.headers.get("content-length") || "",
    10
  );
  if (Number.isFinite(contentLengthHeader) && contentLengthHeader > maxBytes) {
    await response.body?.cancel?.().catch(() => {});
    throw createUrlError(
      400,
      `Source response exceeds maximum fetch size (${Math.round(maxBytes / 1024)}KB).`,
      URL_FETCH_ERROR_CODES.RESPONSE_TOO_LARGE
    );
  }
};

export const fetchSafeExternalText = async (
  rawUrl,
  {
    accept = "text/html, text/plain;q=0.9",
    timeoutMs = FETCH_TIMEOUT_MS,
    maxBytes = MAX_RESPONSE_BYTES,
    allowedContentTypes = ["text/html", "text/plain"],
    allowEmptyContentType = false,
    userAgent = DEFAULT_FETCH_USER_AGENT,
    onRedirect = null,
  } = {}
) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const { finalUrl, status, contentType, response } =
      await executeSafeExternalRequest(rawUrl, {
        method: "GET",
        accept,
        signal: controller.signal,
        timeoutMs,
        allowedContentTypes,
        allowEmptyContentType,
        userAgent,
        onRedirect,
      });

    await assertContentLengthWithinLimit(response, maxBytes);

    const rawText = await readResponseWithLimit(
      response,
      maxBytes,
      controller.signal
    );
    return {
      finalUrl,
      status,
      contentType,
      rawText,
    };
  } finally {
    clearTimeout(timer);
  }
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
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const { finalUrl, status, contentType, response } =
      await executeSafeExternalRequest(rawUrl, {
        method: "GET",
        accept,
        signal: controller.signal,
        timeoutMs,
        allowedContentTypes,
      });

    await assertContentLengthWithinLimit(response, maxBytes);

    const buffer = await readResponseBufferWithLimit(
      response,
      maxBytes,
      controller.signal
    );
    return {
      finalUrl,
      status,
      contentType,
      buffer,
    };
  } finally {
    clearTimeout(timer);
  }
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
