import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import test from "node:test";
import {
  assertSafeExternalUrl,
  createPinnedDnsLookup,
  fetchSafeExternalText,
  isPrivateOrReservedIp,
  resolveSafeExternalTarget,
  setUrlFetcherMocksForTesting,
  URL_FETCH_ERROR_CODES,
} from "../src/services/ai/urlFetcher.js";
import {
  assertRobotsAllowed,
  checkRobotsPermission,
  clearRobotsTxtCacheForTesting,
  fetchWithRobotsCompliance,
  ROBOTS_ERROR_CODES,
  SCRAPER_USER_AGENT,
} from "../src/services/scraper/robotsTxtService.js";
import {
  extractArticleFromHtml,
  HTML_EXTRACTOR_ERROR_CODES,
} from "../src/services/scraper/htmlArticleExtractor.js";

test.afterEach(() => {
  setUrlFetcherMocksForTesting({ fetchFn: null, dnsLookupFn: null, httpAgentFn: null });
  clearRobotsTxtCacheForTesting();
});

test("1. urlFetcher blocks private, loopback, metadata IPs, unsafe ports, credentials, and protocols", async () => {
  const blockedUrls = [
    ["file:///etc/passwd", URL_FETCH_ERROR_CODES.UNSAFE_PROTOCOL],
    ["ftp://example.com/news.xml", URL_FETCH_ERROR_CODES.UNSAFE_PROTOCOL],
    ["javascript:alert(1)", URL_FETCH_ERROR_CODES.UNSAFE_PROTOCOL],
    ["https://user:pass@example.com/news", URL_FETCH_ERROR_CODES.CREDENTIALS_NOT_ALLOWED],
    ["http://localhost/admin", URL_FETCH_ERROR_CODES.BLOCKED_HOSTNAME],
    ["https://internal.local/feed", URL_FETCH_ERROR_CODES.BLOCKED_HOSTNAME],
    ["http://metadata.google.internal/computeMetadata/v1/", URL_FETCH_ERROR_CODES.BLOCKED_HOSTNAME],
    ["http://127.0.0.1/status", URL_FETCH_ERROR_CODES.PRIVATE_IP_BLOCKED],
    ["http://[::1]/status", URL_FETCH_ERROR_CODES.PRIVATE_IP_BLOCKED],
    ["http://[::ffff:127.0.0.1]/status", URL_FETCH_ERROR_CODES.PRIVATE_IP_BLOCKED],
    ["http://[::ffff:7f00:1]/status", URL_FETCH_ERROR_CODES.PRIVATE_IP_BLOCKED],
    ["http://169.254.169.254/latest/meta-data/", URL_FETCH_ERROR_CODES.PRIVATE_IP_BLOCKED],
    ["http://100.64.0.10/internal", URL_FETCH_ERROR_CODES.PRIVATE_IP_BLOCKED],
    ["https://example.com:8443/article", URL_FETCH_ERROR_CODES.UNSUPPORTED_PORT],
    ["http://example.com:8080/article", URL_FETCH_ERROR_CODES.UNSUPPORTED_PORT],
    ["http://example.com:22/article", URL_FETCH_ERROR_CODES.UNSUPPORTED_PORT],
    ["https://example.com:80/article", URL_FETCH_ERROR_CODES.UNSUPPORTED_PORT],
    ["http://example.com:443/article", URL_FETCH_ERROR_CODES.UNSUPPORTED_PORT],
  ];

  for (const [candidate, expectedCode] of blockedUrls) {
    await assert.rejects(
      assertSafeExternalUrl(candidate),
      (err) => err?.statusCode === 400 && err?.errorCode === expectedCode,
      `Expected ${candidate} to reject with ${expectedCode}`
    );
  }

  // Standard explicit default ports (:80 for http, :443 for https) are allowed when DNS is public
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
  });
  const okHttp = await assertSafeExternalUrl("http://news.example.org:80/story");
  const okHttps = await assertSafeExternalUrl("https://news.example.org:443/story");
  assert.equal(okHttp.hostname, "news.example.org");
  assert.equal(okHttps.hostname, "news.example.org");
});

test("2. urlFetcher validates redirects and prevents DNS rebinding / mixed-record TOCTOU attacks", async () => {
  // Mixed DNS response containing a private IP alongside a public IP must be rejected
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [
      { address: "93.184.216.34", family: 4 },
      { address: "10.0.0.5", family: 4 },
    ],
  });
  await assert.rejects(
    resolveSafeExternalTarget("https://mixed-dns.example.org/news"),
    (err) => err?.errorCode === URL_FETCH_ERROR_CODES.DNS_PRIVATE_IP_BLOCKED
  );

  // Single-resolution pinning: DNS lookup runs once per hop even if underlying DNS flips to 127.0.0.1
  let lookupCalls = 0;
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => {
      lookupCalls += 1;
      return lookupCalls === 1
        ? [{ address: "93.184.216.34", family: 4 }]
        : [{ address: "127.0.0.1", family: 4 }];
    },
    fetchFn: async (targetUrl) =>
      new Response(`<html><body>Pinned OK for ${targetUrl}</body></html>`, {
        status: 200,
        headers: { "content-type": "text/html" },
      }),
  });
  const res = await fetchSafeExternalText("https://rebind-test.example.org/story");
  assert.equal(res.status, 200);
  assert.equal(lookupCalls, 1);

  // Direct test of createPinnedDnsLookup guarantees socket lookup returns only verified IP
  const pinned = createPinnedDnsLookup({
    expectedHostname: "rebind-test.example.org",
    resolvedAddress: "93.184.216.34",
    resolvedFamily: 4,
  });
  await new Promise((resolve, reject) => {
    pinned("rebind-test.example.org", {}, (err, address, family) => {
      if (err) return reject(err);
      assert.equal(address, "93.184.216.34");
      assert.equal(family, 4);
      return resolve();
    });
  });

  // Pinned lookup rejects mismatched hostnames or private pinned IPs
  await new Promise((resolve) => {
    pinned("evil.example.org", {}, (err) => {
      assert.equal(err?.errorCode, URL_FETCH_ERROR_CODES.DNS_PRIVATE_IP_BLOCKED);
      resolve();
    });
  });

  // Redirect to unsupported port or private target is blocked
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async () =>
      new Response(null, {
        status: 302,
        headers: { location: "https://news.example.org:8443/internal" },
      }),
  });
  await assert.rejects(
    fetchSafeExternalText("https://news.example.org/article"),
    (err) => err?.errorCode === URL_FETCH_ERROR_CODES.UNSUPPORTED_PORT
  );

  // Safe redirect on standard HTTPS port resolves finalUrl cleanly
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async (targetUrl) => {
      if (targetUrl.endsWith("/old")) {
        return new Response(null, {
          status: 301,
          headers: { location: "https://news.example.org/new" },
        });
      }
      return new Response("<html><body>Redirect target</body></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    },
  });
  const redirected = await fetchSafeExternalText("https://news.example.org/old");
  assert.equal(redirected.finalUrl, "https://news.example.org/new");
});

test("3. robotsTxtService enforces allow/disallow directives, crawl-delay, caching, and safe failures", async () => {
  let robotsFetchCount = 0;
  let capturedUserAgent = "";

  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async (_url, init = {}) => {
      robotsFetchCount += 1;
      capturedUserAgent = init?.headers?.["User-Agent"] || "";
      return new Response(
        [
          `User-agent: ${SCRAPER_USER_AGENT}`,
          "Disallow: /subscriber-only/",
          "Disallow: /admin/",
          "Allow: /news/",
          "Crawl-delay: 3",
          "",
          "User-agent: *",
          "Disallow: /private/",
        ].join("\n"),
        { status: 200, headers: { "content-type": "text/plain" } }
      );
    },
  });

  const allowedCheck = await checkRobotsPermission("https://daily.example.org/news/budget-2026");
  assert.equal(allowedCheck.allowed, true);
  assert.equal(allowedCheck.crawlDelayMs, 3000);
  assert.equal(capturedUserAgent, SCRAPER_USER_AGENT);
  assert.equal(robotsFetchCount, 1);

  // Cached per origin on second check
  const disallowedCheck = await checkRobotsPermission(
    "https://daily.example.org/subscriber-only/story-1"
  );
  assert.equal(disallowedCheck.allowed, false);
  assert.equal(robotsFetchCount, 1);

  await assert.rejects(
    assertRobotsAllowed("https://daily.example.org/subscriber-only/story-1"),
    (err) => err?.statusCode === 403 && err?.errorCode === ROBOTS_ERROR_CODES.DISALLOWED
  );

  // 404 on robots.txt permits crawling cleanly per RFC 9309
  clearRobotsTxtCacheForTesting();
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async () => new Response("Not Found", { status: 404 }),
  });
  const missingRobots = await checkRobotsPermission("https://norobots.example.org/world/story");
  assert.equal(missingRobots.allowed, true);
  assert.equal(missingRobots.status, "not_found");

  // 503 / unavailable robots.txt fails closed (never silently bypasses)
  clearRobotsTxtCacheForTesting();
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async () => new Response("Unavailable", { status: 503 }),
  });
  await assert.rejects(
    assertRobotsAllowed("https://down.example.org/news/story"),
    (err) => err?.statusCode === 403 && err?.errorCode === ROBOTS_ERROR_CODES.UNAVAILABLE
  );
});

test("4. htmlArticleExtractor extracts structured plain-text articles and strips scripts, nav, and ads", () => {
  const sampleHtml = `<!DOCTYPE html>
  <html lang="en-IN">
    <head>
      <title>Ignored Site Wrapper Title | Civic Wire</title>
      <link rel="canonical" href="https://civicwire.example.org/city/solar-microgrid?ref=nav" />
      <meta property="og:title" content="Municipal Solar Microgrid Opens Across Three Transit Hubs" />
      <meta name="description" content="City utilities commissioned 14 MW battery-backed solar arrays for metro feeders." />
      <meta name="author" content="Aarav Mehta" />
      <meta property="article:published_time" content="2026-12-10T08:30:00Z" />
      <meta property="og:image" content="/images/solar-hub.jpg" />
      <script type="application/ld+json">
        {"@context":"https://schema.org","@type":"NewsArticle","isAccessibleForFree":true,"headline":"Municipal Solar Microgrid Opens Across Three Transit Hubs"}
      </script>
      <script>window.__evil = true; alert("xss");</script>
    </head>
    <body>
      <nav><a href="/home">Home</a><a href="/login">Subscribe</a></nav>
      <aside class="advertisement">Buy solar panels today click here promo deal!</aside>
      <main>
        <article>
          <h1 onclick="alert(1)">Municipal Solar Microgrid Opens Across Three Transit Hubs</h1>
          <p>City energy engineers connected three battery-backed solar microgrids serving civic transit hubs early Thursday morning.</p>
          <p>Officials reported that the 14 MW installation will offset peak grid demand across suburban bus depots and cut diesel backup usage.</p>
          <p>Maintenance teams completed safety synchronization tests with regional grid operators before commercial commissioning.</p>
        </article>
      </main>
      <footer>Copyright 2026 Civic Wire Media Group</footer>
    </body>
  </html>`;

  const extracted = extractArticleFromHtml(sampleHtml, {
    url: "https://civicwire.example.org/city/solar-microgrid",
  });

  assert.equal(
    extracted.headline,
    "Municipal Solar Microgrid Opens Across Three Transit Hubs"
  );
  assert.equal(extracted.author, "Aarav Mehta");
  assert.equal(
    extracted.description,
    "City utilities commissioned 14 MW battery-backed solar arrays for metro feeders."
  );
  assert.equal(
    extracted.featuredImage,
    "https://civicwire.example.org/images/solar-hub.jpg"
  );
  assert.equal(
    extracted.canonicalUrl,
    "https://civicwire.example.org/city/solar-microgrid?ref=nav"
  );
  assert.equal(extracted.languageHint, "en-IN");
  assert.ok(extracted.publishedAt instanceof Date);
  assert.equal(extracted.publishedAt.toISOString(), "2026-12-10T08:30:00.000Z");
  assert.match(extracted.content, /14 MW installation/);
  assert.ok(!extracted.content.includes("Buy solar panels today"));
  assert.ok(!extracted.content.includes("__evil"));
  assert.ok(!extracted.content.includes("<script"));
  assert.ok(extracted.wordCount >= 35);
});

test("5. htmlArticleExtractor handles missing/malformed metadata, oversized/empty HTML, paywalls, and XSS safely", () => {
  // Missing metadata + malformed HTML + XSS attributes/JSON-LD tags still extracts plain text cleanly
  const malformedHtml = `<html><head>
    <meta property="og:image" content="javascript:alert(1)" />
    <script type="application/ld+json">{broken json</script>
    <meta name="author" content="<script>alert(1)</script>Desk Reporter" />
    </head><body><article><h1 onmouseover="hack()">Water Pipeline Repair Completed
    <p>Engineering crews restored full pressure across four eastern wards after overnight valve replacement work finished ahead of schedule.<p>
    <p>Municipal water quality inspectors verified chlorine residuals and turbidity readings across all twelve sampling stations before reopening distribution mains.
    <img src="javascript:alert(2)" onerror="alert(3)" />
    </article>`;

  const clean = extractArticleFromHtml(malformedHtml, {
    url: "https://metro.example.org/water-update",
  });
  assert.equal(clean.publishedAt, null);
  assert.equal(clean.featuredImage, "");
  assert.equal(clean.canonicalUrl, "https://metro.example.org/water-update");
  assert.ok(!clean.author.includes("<script>"));
  assert.match(clean.author, /Desk Reporter/);
  assert.ok(!clean.content.includes("javascript:"));
  assert.ok(!clean.content.includes("onerror"));

  // Prose containing decoded '<' and '>' inequalities is preserved without tag-regex corruption
  const comparisonHtml = `<html><body><article>
    <h1>Macroeconomic Brief</h1>
    <p>Consumer inflation remained &lt; 4% in urban markets while agricultural exports rose &gt; 6% year over year across coastal terminals.</p>
  </article></body></html>`;
  const comparisonRes = extractArticleFromHtml(comparisonHtml);
  assert.match(comparisonRes.content, /Consumer inflation remained < 4%/);
  assert.match(comparisonRes.content, /exports rose > 6%/);

  // Empty & insufficient HTML rejected cleanly
  assert.throws(
    () => extractArticleFromHtml("   "),
    (err) => err?.errorCode === HTML_EXTRACTOR_ERROR_CODES.INVALID_INPUT
  );
  assert.throws(
    () => extractArticleFromHtml("<html><body><p>Too short.</p></body></html>"),
    (err) => err?.errorCode === HTML_EXTRACTOR_ERROR_CODES.INSUFFICIENT_CONTENT
  );

  // Oversized HTML rejected cleanly
  assert.throws(
    () => extractArticleFromHtml(`<html><body><p>${"a".repeat(2048)}</p></body></html>`, {
      maxHtmlBytes: 1024,
    }),
    (err) => err?.errorCode === HTML_EXTRACTOR_ERROR_CODES.HTML_TOO_LARGE
  );

  // Oversized extracted text truncated cleanly at limit
  const longParagraph = "Metro commuters saw smoother transfers today across central lines. ".repeat(30);
  const longRes = extractArticleFromHtml(
    `<html><body><article><h1>Long Report</h1><p>${longParagraph}</p></article></body></html>`,
    { maxContentChars: 300 }
  );
  assert.ok(longRes.content.length <= 300);

  // Paywalled JSON-LD / subscription gate rejected
  assert.throws(
    () =>
      extractArticleFromHtml(
        `<html><head><script type="application/ld+json">{"@type":"NewsArticle","isAccessibleForFree":false}</script></head><body><article><h1>Exclusive</h1><p>Read the first lines of this financial investigation now and subscribe to continue reading full details.</p></article></body></html>`
      ),
    (err) => err?.errorCode === HTML_EXTRACTOR_ERROR_CODES.PAYWALLED_CONTENT
  );

  // Login-walled form rejected
  assert.throws(
    () =>
      extractArticleFromHtml(
        `<html><body><main><h1>Member Brief</h1><p>Sign in to continue reading this news report and access archive briefings across regional desks.</p><form><input type="password" name="pw" /></form></main></body></html>`
      ),
    (err) => err?.errorCode === HTML_EXTRACTOR_ERROR_CODES.LOGIN_REQUIRED
  );
});

test("6. isPrivateOrReservedIp blocks IPv6 bypass ranges while allowing valid public IPv6", async () => {
  const blockedIpv6 = [
    "::",
    "::1",
    "0:0:0:0:0:0:0:1",
    "::127.0.0.1",
    "::7f00:1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "0:0:0:0:0:ffff:127.0.0.1",
    "fe80::1",
    "fe90::1",
    "febf::dead:beef",
    "fec0::1",
    "fc00::1",
    "fd12:3456:789a::1",
    "ff02::1",
    "64:ff9b::127.0.0.1",
    "64:ff9b:1::1",
    "100::1",
    "2001::1", // Teredo
    "2001:db8::1", // Documentation
    "2002:7f00:0001::", // 6to4 -> 127.0.0.1
    "2002:0a00:0001::", // 6to4 -> 10.0.0.1
    "2002:a9fe:a9fe::", // 6to4 -> 169.254.169.254
  ];

  for (const addr of blockedIpv6) {
    assert.equal(isPrivateOrReservedIp(addr), true, `Expected IPv6 ${addr} to be blocked`);
    await assert.rejects(
      assertSafeExternalUrl(`http://[${addr}]/secret`),
      (err) => err?.errorCode === URL_FETCH_ERROR_CODES.PRIVATE_IP_BLOCKED,
      `Expected http://[${addr}]/secret to be blocked`
    );
  }

  const publicIpv6 = [
    "2606:4700:4700::1111",
    "2001:4860:4860::8888",
    "2002:5db8:d822::", // 6to4 -> 93.184.216.34
  ];
  for (const addr of publicIpv6) {
    assert.equal(isPrivateOrReservedIp(addr), false, `Expected public IPv6 ${addr} to be allowed`);
  }

  const okPublicLiteral = await assertSafeExternalUrl("https://[2606:4700:4700::1111]/news");
  assert.equal(okPublicLiteral.hostname, "[2606:4700:4700::1111]");
});

test("7. executePinnedHttpRequest exercises real HTTP sockets, Host normalization, slow-body 504 timeout, and stream cancellation", async () => {
  let mode = "ok";
  let seenHostHeader = "";
  let serverClosedConnection = false;

  const localServer = http.createServer((req, res) => {
    seenHostHeader = req.headers.host || "";

    if (mode === "slow_body") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.write("<html><body><p>Initial header bytes...");
      req.on("close", () => {
        serverClosedConnection = true;
      });
      return; // Intentionally never call res.end() to simulate stalled body
    }

    if (mode === "oversized_stream") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      req.on("close", () => {
        serverClosedConnection = true;
      });
      const interval = setInterval(() => {
        if (res.destroyed || res.writableEnded) {
          clearInterval(interval);
          return;
        }
        res.write("x".repeat(16 * 1024));
      }, 5);
      res.on("close", () => clearInterval(interval));
      return;
    }

    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end("<html><body><p>Real socket article body</p></body></html>");
  });

  await new Promise((resolve) => localServer.listen(0, "127.0.0.1", resolve));
  const { port: localPort } = localServer.address();

  try {
    let seenLookupAddress = "";
    let seenLookupHostname = "";
    const createRedirectedAgent = (simulatedRemoteAddr) => {
      const agent = new http.Agent({ keepAlive: false });
      agent.createConnection = (opts, cb) => {
        const sock = new net.Socket();
        if (simulatedRemoteAddr) {
          Object.defineProperty(sock, "remoteAddress", {
            configurable: true,
            get: () => simulatedRemoteAddr,
          });
        }
        const invokeConnect = () => {
          sock.connect({ host: "127.0.0.1", port: localPort }, cb);
        };
        if (typeof opts.lookup === "function") {
          opts.lookup(opts.hostname, {}, (err, addr) => {
            if (err) {
              sock.destroy(err);
              return;
            }
            seenLookupHostname = opts.hostname;
            seenLookupAddress = addr;
            invokeConnect();
          });
        } else {
          invokeConnect();
        }
        return sock;
      };
      return agent;
    };

    // 7a. Real socket stream with pinned lookup & Host header preservation
    setUrlFetcherMocksForTesting({
      dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
      httpAgentFn: () => createRedirectedAgent("93.184.216.34"),
    });
    const okRes = await fetchSafeExternalText("http://real-socket.example.org/story");
    assert.equal(okRes.status, 200);
    assert.equal(seenLookupHostname, "real-socket.example.org");
    assert.equal(seenLookupAddress, "93.184.216.34");
    assert.equal(seenHostHeader, "real-socket.example.org");
    assert.match(okRes.rawText, /Real socket article body/);

    // 7b. Bracketed IPv6 literal normalizes request hostname while keeping Host header
    const ipv6Res = await fetchSafeExternalText("http://[2606:4700:4700::1111]/v6-story");
    assert.equal(ipv6Res.status, 200);
    assert.equal(seenLookupHostname, "2606:4700:4700::1111");
    assert.equal(seenHostHeader, "[2606:4700:4700::1111]");

    // 7c. Real socket remoteAddress=127.0.0.1 is rejected by executePinnedHttpRequest
    setUrlFetcherMocksForTesting({
      dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
      httpAgentFn: () => createRedirectedAgent(null),
    });
    await assert.rejects(
      fetchSafeExternalText("http://rebind-socket.example.org/story"),
      (err) => err?.errorCode === URL_FETCH_ERROR_CODES.DNS_PRIVATE_IP_BLOCKED
    );

    // 7d. Slow-body stream after 200 OK headers times out with 504 URL_FETCH_TIMEOUT and cleans up socket
    mode = "slow_body";
    serverClosedConnection = false;
    setUrlFetcherMocksForTesting({
      dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
      httpAgentFn: () => createRedirectedAgent("93.184.216.34"),
    });
    await assert.rejects(
      fetchSafeExternalText("http://slow-body.example.org/story", { timeoutMs: 120 }),
      (err) =>
        err?.statusCode === 504 &&
        err?.errorCode === URL_FETCH_ERROR_CODES.FETCH_TIMEOUT
    );
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(serverClosedConnection, true);

    // 7e. Streaming > maxBytes over real socket cancels stream and closes connection
    mode = "oversized_stream";
    serverClosedConnection = false;
    await assert.rejects(
      fetchSafeExternalText("http://big-stream.example.org/story", {
        maxBytes: 32 * 1024,
        timeoutMs: 2000,
      }),
      (err) => err?.errorCode === URL_FETCH_ERROR_CODES.RESPONSE_TOO_LARGE
    );
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(serverClosedConnection, true);
  } finally {
    await new Promise((resolve) => localServer.close(resolve));
  }
});

test("8. robotsTxtService enforces redirect compliance and handles missing Content-Type safely", async () => {
  // 8a. Missing Content-Type with valid directives is accepted; missing Content-Type with HTML fails closed
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async (targetUrl) => {
      if (targetUrl.startsWith("https://no-ct-valid.example.org")) {
        return {
          status: 200,
          ok: true,
          headers: new Headers(), // Intentionally omit Content-Type
          body: new ReadableStream({
            start(controller) {
              controller.enqueue(new TextEncoder().encode("User-agent: *\nDisallow: /blocked/\n"));
              controller.close();
            },
          }),
        };
      }
      return {
        status: 200,
        ok: true,
        headers: new Headers(), // Omitted Content-Type returning HTML soft-404
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode("<!doctype html><html><body>Error</body></html>"));
            controller.close();
          },
        }),
      };
    },
  });

  const okMissingCt = await checkRobotsPermission("https://no-ct-valid.example.org/news/1");
  assert.equal(okMissingCt.allowed, true);
  const blockedMissingCt = await checkRobotsPermission("https://no-ct-valid.example.org/blocked/1");
  assert.equal(blockedMissingCt.allowed, false);

  await assert.rejects(
    assertRobotsAllowed("https://no-ct-html.example.org/news/1"),
    (err) => err?.statusCode === 403 && err?.errorCode === ROBOTS_ERROR_CODES.UNAVAILABLE
  );

  // 8b. Same-origin & cross-origin redirects must check destination robots.txt before fetching target
  clearRobotsTxtCacheForTesting();
  const requestedPaths = [];
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async (targetUrl) => {
      requestedPaths.push(targetUrl);
      if (targetUrl === "https://origin-a.example.org/robots.txt") {
        return new Response("User-agent: *\nAllow: /\n", {
          status: 200,
          headers: { "content-type": "text/plain" },
        });
      }
      if (targetUrl === "https://origin-b.example.org/robots.txt") {
        return new Response("User-agent: *\nDisallow: /paywall/\nAllow: /public/\n", {
          status: 200,
          headers: { "content-type": "text/plain" },
        });
      }
      if (targetUrl === "https://origin-a.example.org/to-disallowed-b") {
        return new Response(null, {
          status: 302,
          headers: { location: "https://origin-b.example.org/paywall/secret" },
        });
      }
      if (targetUrl === "https://origin-a.example.org/to-allowed-b") {
        return new Response(null, {
          status: 302,
          headers: { location: "https://origin-b.example.org/public/article" },
        });
      }
      if (targetUrl === "https://origin-b.example.org/public/article") {
        return new Response("<html><body><p>Allowed cross-origin article</p></body></html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      return new Response("Not Found", { status: 404 });
    },
  });

  await assert.rejects(
    fetchWithRobotsCompliance("https://origin-a.example.org/to-disallowed-b"),
    (err) => err?.statusCode === 403 && err?.errorCode === ROBOTS_ERROR_CODES.DISALLOWED
  );
  assert.ok(
    !requestedPaths.includes("https://origin-b.example.org/paywall/secret"),
    "Disallowed cross-origin redirect target must never be requested"
  );

  // Same-origin disallow after redirect
  clearRobotsTxtCacheForTesting();
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async (targetUrl) => {
      requestedPaths.push(targetUrl);
      if (targetUrl === "https://same-host.example.org/robots.txt") {
        return new Response("User-agent: *\nDisallow: /private/\n", {
          status: 200,
          headers: { "content-type": "text/plain" },
        });
      }
      if (targetUrl === "https://same-host.example.org/public-redir") {
        return new Response(null, {
          status: 302,
          headers: { location: "/private/hidden" },
        });
      }
      return new Response("Should not be reached", { status: 200 });
    },
  });
  await assert.rejects(
    fetchWithRobotsCompliance("https://same-host.example.org/public-redir"),
    (err) => err?.statusCode === 403 && err?.errorCode === ROBOTS_ERROR_CODES.DISALLOWED
  );
  assert.ok(!requestedPaths.includes("https://same-host.example.org/private/hidden"));

  // Allowed cross-origin redirect succeeds cleanly and returns updated robots policy
  clearRobotsTxtCacheForTesting();
  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
    fetchFn: async (targetUrl) => {
      if (targetUrl === "https://origin-a.example.org/robots.txt") {
        return new Response("User-agent: *\nAllow: /\n", {
          status: 200,
          headers: { "content-type": "text/plain" },
        });
      }
      if (targetUrl === "https://origin-b.example.org/robots.txt") {
        return new Response("User-agent: *\nCrawl-delay: 2\nAllow: /public/\n", {
          status: 200,
          headers: { "content-type": "text/plain" },
        });
      }
      if (targetUrl === "https://origin-a.example.org/to-allowed-b") {
        return new Response(null, {
          status: 302,
          headers: { location: "https://origin-b.example.org/public/article" },
        });
      }
      return new Response("<html><body><p>Allowed cross-origin article</p></body></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    },
  });
  const allowedRedirected = await fetchWithRobotsCompliance(
    "https://origin-a.example.org/to-allowed-b"
  );
  assert.equal(allowedRedirected.finalUrl, "https://origin-b.example.org/public/article");
  assert.equal(allowedRedirected.robots.crawlDelayMs, 2000);
});
