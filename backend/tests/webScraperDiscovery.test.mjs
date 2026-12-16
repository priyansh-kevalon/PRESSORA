import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import crypto from "node:crypto";
import zlib from "node:zlib";
import mongoose from "mongoose";
import env from "../src/config/env.js";
import User, { USER_ROLES } from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import CollectedNews from "../src/models/CollectedNews.js";
import Article from "../src/models/Article.js";
import { setUrlFetcherMocksForTesting } from "../src/services/ai/urlFetcher.js";
import {
  checkRobotsPermission,
  clearRobotsTxtCacheForTesting,
  ROBOTS_ERROR_CODES,
} from "../src/services/scraper/robotsTxtService.js";
import { computeCanonicalNewsHash } from "../src/services/news/rssParserService.js";
import {
  DISCOVERY_LIMITS,
  discoverWebsiteArticles,
} from "../src/services/scraper/websiteDiscoveryService.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_scraper_discovery_test";

test("PRESSORA Web Scraper Batch 3A – Website Discovery & Robots Sitemaps", async (t) => {
  await mongoose.connect(TEST_MONGODB_URI);

  const prevIsProduction = env.isProduction;
  env.isProduction = false;

  t.after(async () => {
    env.isProduction = prevIsProduction;
    setUrlFetcherMocksForTesting({});
    clearRobotsTxtCacheForTesting();
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.dropDatabase().catch(() => {});
      await mongoose.disconnect();
    }
  });

  await Promise.all([
    User.deleteMany({}),
    Organization.deleteMany({}),
    CollectedNews.deleteMany({}),
    Article.deleteMany({}),
  ]);

  const owner = await User.create({
    fullName: "Discovery Audit User",
    email: "discovery-owner@pressora.test",
    passwordHash: "Password@1234",
    role: USER_ROLES.ADMIN,
    isEmailVerified: true,
  });

  const [orgA, orgB] = await Promise.all([
    Organization.create({
      name: "Discovery Org A",
      slug: "discovery-org-a",
      owner: owner._id,
    }),
    Organization.create({
      name: "Discovery Org B",
      slug: "discovery-org-b",
      owner: owner._id,
    }),
  ]);

  await t.test("1. robotsTxtService exposes SSRF-safe exact-origin sitemaps without fetching them", async () => {
    clearRobotsTxtCacheForTesting();
    const fetchedUrls = [];

    setUrlFetcherMocksForTesting({
      dnsLookupFn: async (hostname) => {
        if (hostname === "rebind-map.pressora-test.org") {
          return [{ address: "127.0.0.1", family: 4 }];
        }
        return [{ address: "93.184.216.34", family: 4 }];
      },
      fetchFn: async (url) => {
        fetchedUrls.push(url);
        if (url === "https://herald.pressora-test.org/robots.txt") {
          return new Response(
            [
              "User-agent: *",
              "Allow: /",
              "Disallow: /subscriber-only/",
              "Crawl-delay: 2",
              "Sitemap: https://herald.pressora-test.org/news-sitemap.xml#frag",
              "Sitemap: https://herald.pressora-test.org/archive-sitemap.xml",
              "Sitemap: https://sub.herald.pressora-test.org/off-origin.xml",
              "Sitemap: https://other-site.pressora-test.org/external.xml",
              "Sitemap: http://127.0.0.1/internal.xml",
              "Sitemap: http://169.254.169.254/latest/meta-data",
              "Sitemap: https://user:pass@herald.pressora-test.org/creds.xml",
              "Sitemap: https://herald.pressora-test.org:8443/alt-port.xml",
              "Sitemap: ftp://herald.pressora-test.org/ftp.xml",
            ].join("\n"),
            { status: 200, headers: { "content-type": "text/plain" } }
          );
        }
        throw new Error(`Unexpected sitemap fetch by robotsTxtService: ${url}`);
      },
    });

    const result = await checkRobotsPermission("https://herald.pressora-test.org/");
    assert.equal(result.allowed, true);
    assert.equal(result.crawlDelayMs, 2000);
    assert.deepEqual(result.sitemaps, [
      "https://herald.pressora-test.org/news-sitemap.xml",
      "https://herald.pressora-test.org/archive-sitemap.xml",
    ]);
    assert.deepEqual(fetchedUrls, ["https://herald.pressora-test.org/robots.txt"]);
  });

  await t.test("2. Fails closed on 401/403/503 robots.txt during website discovery", async () => {
    for (const [host, status, expectedCode] of [
      ["restricted.pressora-test.org", 403, ROBOTS_ERROR_CODES.DISALLOWED],
      ["down-robots.pressora-test.org", 503, ROBOTS_ERROR_CODES.UNAVAILABLE],
    ]) {
      clearRobotsTxtCacheForTesting();
      setUrlFetcherMocksForTesting({
        dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
        fetchFn: async () => new Response("Blocked", { status }),
      });

      await assert.rejects(
        discoverWebsiteArticles({
          organizationId: orgA._id,
          websiteUrl: `https://${host}/`,
        }),
        (err) => err?.statusCode === 403 && err?.errorCode === expectedCode
      );
    }
  });

  await t.test("3. Discovers homepage articles, filters nav/ads/tags/assets/subdomains/off-origin, keeps RSS hints safely", async () => {
    clearRobotsTxtCacheForTesting();
    const fetchedUrls = [];

    const HOMEPAGE_HTML = `<!doctype html>
    <html lang="en">
      <head>
        <link rel="alternate" type="application/rss+xml" title="Civic Feed" href="/rss.xml" />
        <link rel="alternate" type="application/atom+xml" title="Off Origin Feed" href="https://sub.citynews.pressora-test.org/feed.xml" />
        <link rel="alternate" type="application/rss+xml" title="SSRF Feed" href="http://127.0.0.1/evil-rss.xml" />
      </head>
      <body>
        <header>
          <a href="/about">About Us</a>
          <a href="/login">Sign In</a>
        </header>
        <nav>
          <a href="/world/ignored-nav-story-today">Nav Link Story</a>
        </nav>
        <main>
          <article>
            <header>
              <h2><a href="/city/solar-transit-hub-launch?utm_source=homepage">Solar Transit Hub Launches Today</a></h2>
            </header>
            <p>City transport summary.</p>
          </article>
          <article>
            <a href="/city/solar-transit-hub-launch">Solar Transit Hub Duplicate Without UTM</a>
          </article>
          <a href="/politics">Politics</a>
          <a href="/tag/renewable-energy">Tag Link</a>
          <a href="/category/local-news">Category Link</a>
          <a href="/author/ananya-rao">Author Page</a>
          <a href="/news/story-list?page=2">Page 2 Pagination</a>
          <a href="/search?q=budget">Search Link</a>
          <a href="/private/confidential-memo">Robots Disallowed Story</a>
          <a href="/files/annual-budget-2026.pdf">PDF Download</a>
          <a href="/images/banner-photo.jpg">Image Link</a>
          <a href="/archives/export.zip">Zip Archive</a>
          <a href="/login.php">PHP Login</a>
          <a href="/news/index.html">Section Index</a>
          <a href="/contact.html">HTML Contact</a>
          <a href="/city/extensioned-article-report.html">Valid HTML Article Report Today</a>
          <a href="https://blog.citynews.pressora-test.org/news/subdomain-story">Subdomain Story</a>
          <a href="https://external.pressora-test.org/news/third-party-story">Off-Origin Story</a>
          <a href="/2026/12/port-upgrade-project" rel="sponsored">Sponsored Ad Link</a>
          <a href="/news/valid-article-from-main-section">Regional Rail Expansion Approved Across Three Districts</a>
        </main>
        <aside class="sidebar">
          <a href="/news/sidebar-promo-article">Sidebar Link</a>
        </aside>
        <div class="advertisement">
          <a href="/news/ad-sponsored-deal">Ad Link</a>
        </div>
        <footer>
          <a href="/privacy-policy">Privacy Policy</a>
          <a href="/news/footer-link-story">Footer Story</a>
        </footer>
      </body>
    </html>`;

    setUrlFetcherMocksForTesting({
      dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
      fetchFn: async (url) => {
        fetchedUrls.push(url);
        if (url === "https://citynews.pressora-test.org/robots.txt") {
          return new Response(
            "User-agent: *\nAllow: /\nDisallow: /private/\n",
            { status: 200, headers: { "content-type": "text/plain" } }
          );
        }
        if (url === "https://citynews.pressora-test.org/sitemap.xml") {
          return new Response("Not Found", { status: 404 });
        }
        if (url === "https://citynews.pressora-test.org/") {
          return new Response(HOMEPAGE_HTML, {
            status: 200,
            headers: { "content-type": "text/html; charset=utf-8" },
          });
        }
        throw new Error(`Discovery should NEVER fetch article or RSS URL: ${url}`);
      },
    });

    const res = await discoverWebsiteArticles({
      organizationId: orgA._id,
      websiteUrl: "https://citynews.pressora-test.org/",
    });

    const candidateUrls = res.candidates.map((c) => c.canonicalUrl);
    assert.deepEqual(candidateUrls, [
      "https://citynews.pressora-test.org/city/solar-transit-hub-launch",
      "https://citynews.pressora-test.org/city/extensioned-article-report.html",
      "https://citynews.pressora-test.org/news/valid-article-from-main-section",
    ]);

    // RSS autodiscovery hint kept ONLY for safe exact-origin URL, never fetched
    assert.deepEqual(res.rssHints, [
      {
        url: "https://citynews.pressora-test.org/rss.xml",
        type: "application/rss+xml",
        title: "Civic Feed",
      },
    ]);
    assert.equal(fetchedUrls.includes("https://citynews.pressora-test.org/rss.xml"), false);

    // Explicit skip reasons tracked cleanly
    assert.ok(res.skipped.some((s) => s.reason === "navigation_or_ad_element"));
    assert.ok(res.skipped.some((s) => s.reason === "non_article_path"));
    assert.ok(res.skipped.some((s) => s.reason === "binary_or_asset"));
    assert.ok(res.skipped.some((s) => s.reason === "off_origin"));
    assert.ok(res.skipped.some((s) => s.reason === "robots_disallowed"));
    assert.ok(res.skipped.some((s) => s.reason === "duplicate_in_batch"));

    // Zero DB records persisted by discovery
    assert.equal(await CollectedNews.countDocuments({ organization: orgA._id }), 0);
    assert.equal(await Article.countDocuments({ organization: orgA._id }), 0);
  });

  await t.test("4. Parses sitemap index + child urlsets, prefers latest lastmod, enforces 3-doc & 1MB limits & blocks private sitemap IPs", async () => {
    clearRobotsTxtCacheForTesting();
    let oversizedChunks = 0;
    let oversizedCancelled = false;

    const SITEMAP_INDEX_XML = `<?xml version="1.0" encoding="UTF-8"?>
    <sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
      <sitemap>
        <loc>https://maps.pressora-test.org/sitemap-older.xml</loc>
        <lastmod>2026-12-01T00:00:00Z</lastmod>
      </sitemap>
      <sitemap>
        <loc>https://maps.pressora-test.org/sitemap-newest.xml</loc>
        <lastmod>2026-12-15T12:00:00Z</lastmod>
      </sitemap>
      <sitemap>
        <loc>https://maps.pressora-test.org/sitemap-extra-fourth.xml</loc>
        <lastmod>2026-12-10T00:00:00Z</lastmod>
      </sitemap>
      <sitemap>
        <loc>http://127.0.0.1/ssrf-child-sitemap.xml</loc>
        <lastmod>2026-12-16T00:00:00Z</lastmod>
      </sitemap>
      <sitemap>
        <loc>https://sub.maps.pressora-test.org/subdomain-sitemap.xml</loc>
        <lastmod>2026-12-16T00:00:00Z</lastmod>
      </sitemap>
      <sitemap>
        <loc>https://maps.pressora-test.org/sitemap-oversized.xml</loc>
        <lastmod>2026-12-14T00:00:00Z</lastmod>
      </sitemap>
    </sitemapindex>`;

    const NEWEST_URLSET_XML = `<?xml version="1.0" encoding="UTF-8"?>
    <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
      <url>
        <loc>https://maps.pressora-test.org/news/older-article</loc>
        <lastmod>2026-12-12T08:00:00Z</lastmod>
      </url>
      <url>
        <loc>https://maps.pressora-test.org/news/latest-article?fbclid=xyz123</loc>
        <lastmod>2026-12-15T09:00:00Z</lastmod>
      </url>
      <url>
        <loc>https://evil.pressora-test.org/news/off-origin-entry</loc>
      </url>
      <url>
        <loc>http://10.0.0.5/internal-entry</loc>
      </url>
    </urlset>`;

    setUrlFetcherMocksForTesting({
      dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
      fetchFn: async (url) => {
        if (url === "https://maps.pressora-test.org/robots.txt") {
          return new Response(
            "User-agent: *\nAllow: /\nSitemap: https://maps.pressora-test.org/sitemap-index.xml\n",
            { status: 200, headers: { "content-type": "text/plain" } }
          );
        }
        if (url === "https://maps.pressora-test.org/sitemap-index.xml") {
          return new Response(SITEMAP_INDEX_XML, {
            status: 200,
            headers: { "content-type": "application/xml" },
          });
        }
        if (url === "https://maps.pressora-test.org/sitemap-newest.xml") {
          return new Response(NEWEST_URLSET_XML, {
            status: 200,
            headers: { "content-type": "application/xml" },
          });
        }
        if (url === "https://maps.pressora-test.org/sitemap-oversized.xml") {
          const stream = new ReadableStream({
            pull(controller) {
              oversizedChunks += 1;
              controller.enqueue(new Uint8Array(256 * 1024));
              if (oversizedChunks >= 20) controller.close();
            },
            cancel() {
              oversizedCancelled = true;
            },
          });
          return new Response(stream, {
            status: 200,
            headers: { "content-type": "application/xml" },
          });
        }
        if (
          url === "https://maps.pressora-test.org/sitemap-extra-fourth.xml" ||
          url === "https://maps.pressora-test.org/sitemap-older.xml"
        ) {
          throw new Error(`Exceeded max sitemap document budget by fetching: ${url}`);
        }
        if (url === "https://maps.pressora-test.org/") {
          return new Response("<html><body><p>Empty homepage</p></body></html>", {
            status: 200,
            headers: { "content-type": "text/html" },
          });
        }
        throw new Error(`Unexpected fetch: ${url}`);
      },
    });

    const res = await discoverWebsiteArticles({
      organizationId: orgA._id,
      websiteUrl: "https://maps.pressora-test.org/",
    });

    // Respects max 3 sitemap documents (index + newest + oversized stopped by 1MB guard)
    assert.equal(res.stats.sitemapsFetched, DISCOVERY_LIMITS.MAX_SITEMAP_DOCUMENTS);
    assert.equal(oversizedCancelled, true);
    assert.ok(oversizedChunks < 10);
    assert.ok(res.warnings.some((w) => /exceeds maximum fetch size/i.test(w)));

    // Recent lastmod ordering preserved and tracking param cleaned
    assert.deepEqual(
      res.candidates.map((c) => c.canonicalUrl),
      [
        "https://maps.pressora-test.org/news/latest-article",
        "https://maps.pressora-test.org/news/older-article",
      ]
    );
    assert.ok(res.candidates[0].lastModified instanceof Date);
    assert.ok(res.skipped.some((s) => s.reason === "ssrf_blocked"));
    assert.ok(res.skipped.some((s) => s.reason === "off_origin"));
    assert.ok(res.warnings.some((w) => /Unable to read sitemap/i.test(w)));
  });

  await t.test("5. Pre-checks CollectedNews duplicates cleanly per organization before AI/extraction", async () => {
    clearRobotsTxtCacheForTesting();

    const alreadyInOrgA = "https://precheck.pressora-test.org/news/already-stored";
    const storedInOrgBOnly = "https://precheck.pressora-test.org/news/orgb-only-story";
    const brandNewStory = "https://precheck.pressora-test.org/news/fresh-story";

    await CollectedNews.create([
      {
        organization: orgA._id,
        headline: "Already Stored In Org A",
        originalUrl: alreadyInOrgA,
        canonicalUrlHash: computeCanonicalNewsHash({ originalUrl: alreadyInOrgA }),
        createdBy: owner._id,
      },
      {
        organization: orgB._id,
        headline: "Stored Only In Org B",
        originalUrl: storedInOrgBOnly,
        canonicalUrlHash: computeCanonicalNewsHash({ originalUrl: storedInOrgBOnly }),
        createdBy: owner._id,
      },
    ]);

    setUrlFetcherMocksForTesting({
      dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
      fetchFn: async (url) => {
        if (url === "https://precheck.pressora-test.org/robots.txt") {
          return new Response("Not Found", { status: 404 });
        }
        if (url === "https://precheck.pressora-test.org/sitemap.xml") {
          return new Response(
            `<urlset>
              <url><loc>${alreadyInOrgA}?utm_source=social</loc></url>
              <url><loc>${storedInOrgBOnly}</loc></url>
              <url><loc>${brandNewStory}</loc></url>
            </urlset>`,
            { status: 200, headers: { "content-type": "application/xml" } }
          );
        }
        if (url === "https://precheck.pressora-test.org/") {
          return new Response("<html><body></body></html>", {
            status: 200,
            headers: { "content-type": "text/html" },
          });
        }
        throw new Error(`Unexpected URL fetch: ${url}`);
      },
    });

    const orgARes = await discoverWebsiteArticles({
      organizationId: orgA._id,
      websiteUrl: "https://precheck.pressora-test.org/",
    });

    // Org A skips alreadyInOrgA, but keeps storedInOrgBOnly (tenant isolated) and brandNewStory
    assert.equal(orgARes.stats.alreadyCollectedCount, 1);
    assert.deepEqual(
      orgARes.candidates.map((c) => c.canonicalUrl),
      [storedInOrgBOnly, brandNewStory]
    );
    assert.ok(orgARes.skipped.some((s) => s.reason === "already_collected"));
  });

  await t.test("6. Handles invalid sitemap XML, malformed links, off-origin redirects, and empty homepage safely", async () => {
    clearRobotsTxtCacheForTesting();

    setUrlFetcherMocksForTesting({
      dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
      fetchFn: async (url) => {
        if (url === "https://broken.pressora-test.org/robots.txt") {
          return new Response("User-agent: *\nAllow: /\n", {
            status: 200,
            headers: { "content-type": "text/plain" },
          });
        }
        if (url === "https://broken.pressora-test.org/sitemap.xml") {
          return new Response("<<<NOT VALID XML>>>", {
            status: 200,
            headers: { "content-type": "application/xml" },
          });
        }
        if (url === "https://broken.pressora-test.org/") {
          return new Response("   ", {
            status: 200,
            headers: { "content-type": "text/html" },
          });
        }
        if (url === "https://redirect-offsite.pressora-test.org/robots.txt") {
          return new Response("Not Found", { status: 404 });
        }
        if (url === "https://redirect-offsite.pressora-test.org/sitemap.xml") {
          return new Response("", {
            status: 302,
            headers: { location: "https://sub.redirect-offsite.pressora-test.org/map.xml" },
          });
        }
        if (url === "https://redirect-offsite.pressora-test.org/") {
          return new Response("", {
            status: 302,
            headers: { location: "https://other.pressora-test.org/" },
          });
        }
        if (
          url.includes("sub.redirect-offsite.pressora-test.org") ||
          url.includes("other.pressora-test.org")
        ) {
          throw new Error(`Off-origin redirect target must NEVER be fetched: ${url}`);
        }
        return new Response("Not Found", { status: 404 });
      },
    });

    const brokenRes = await discoverWebsiteArticles({
      organizationId: orgA._id,
      websiteUrl: "https://broken.pressora-test.org/",
    });
    assert.deepEqual(brokenRes.candidates, []);
    assert.ok(brokenRes.warnings.some((w) => /invalid sitemap XML/i.test(w)));
    assert.ok(brokenRes.warnings.some((w) => /empty or unusable HTML/i.test(w)));

    const redirectRes = await discoverWebsiteArticles({
      organizationId: orgA._id,
      websiteUrl: "https://redirect-offsite.pressora-test.org/",
    });
    assert.deepEqual(redirectRes.candidates, []);
    assert.ok(
      redirectRes.warnings.some((w) => /Blocked off-origin sitemap redirect/i.test(w))
    );
    assert.ok(
      redirectRes.warnings.some((w) => /Blocked off-origin homepage redirect/i.test(w))
    );
  });

  await t.test("7. Blocks DNS resolution to 127.0.0.1 during sitemap discovery and 302 redirect to private IP before fetch", async () => {
    clearRobotsTxtCacheForTesting();
    let forbiddenPrivateFetchCalled = false;

    setUrlFetcherMocksForTesting({
      dnsLookupFn: async (hostname) => {
        if (hostname === "rebind-map.pressora-test.org") {
          return [{ address: "127.0.0.1", family: 4 }];
        }
        return [{ address: "93.184.216.34", family: 4 }];
      },
      fetchFn: async (url) => {
        if (url.startsWith("http://127.0.0.1")) {
          forbiddenPrivateFetchCalled = true;
          throw new Error(`Private IP destination must never be fetched: ${url}`);
        }
        if (url === "https://dnsblock.pressora-test.org/robots.txt") {
          return new Response(
            [
              "User-agent: *",
              "Allow: /",
              "Sitemap: https://dnsblock.pressora-test.org/redirect-to-loopback.xml",
            ].join("\n"),
            { status: 200, headers: { "content-type": "text/plain" } }
          );
        }
        if (url === "https://dnsblock.pressora-test.org/redirect-to-loopback.xml") {
          return new Response("", {
            status: 302,
            headers: { location: "http://127.0.0.1:8080/internal-map.xml" },
          });
        }
        if (url === "https://dnsblock.pressora-test.org/") {
          return new Response(
            "<html><body><article><a href='/news/safe-story-remains-ok'>Safe Story Remains Ok</a></article></body></html>",
            { status: 200, headers: { "content-type": "text/html" } }
          );
        }
        throw new Error(`Unexpected fetch: ${url}`);
      },
    });

    // Direct sitemap/website host resolving to 127.0.0.1 rejected before HTTP
    await assert.rejects(
      discoverWebsiteArticles({
        organizationId: orgA._id,
        websiteUrl: "https://rebind-map.pressora-test.org/",
      }),
      (err) => err?.statusCode === 400
    );

    const redirectLoopbackRes = await discoverWebsiteArticles({
      organizationId: orgA._id,
      websiteUrl: "https://dnsblock.pressora-test.org/",
    });
    assert.equal(forbiddenPrivateFetchCalled, false);
    assert.ok(
      redirectLoopbackRes.warnings.some((w) => /Blocked unsafe sitemap URL/i.test(w))
    );
    assert.deepEqual(
      redirectLoopbackRes.candidates.map((c) => c.canonicalUrl),
      ["https://dnsblock.pressora-test.org/news/safe-story-remains-ok"]
    );
  });

  await t.test("8. XML DOCTYPE and internal/external ENTITY declarations do not expand", async () => {
    clearRobotsTxtCacheForTesting();

    const ENTITY_XML = `<?xml version="1.0" encoding="UTF-8"?>
    <!DOCTYPE urlset [
      <!ENTITY lol "EXPANDED_BILLION_LAUGHS">
      <!ENTITY ext SYSTEM "file:///etc/passwd">
    ]>
    <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
      <url><loc>https://entity.pressora-test.org/news/story-&lol;</loc></url>
      <url><loc>https://entity.pressora-test.org/news/secret-&ext;</loc></url>
      <url><loc>https://entity.pressora-test.org/news/clean-civic-report</loc></url>
    </urlset>`;

    setUrlFetcherMocksForTesting({
      dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
      fetchFn: async (url) => {
        if (url === "https://entity.pressora-test.org/robots.txt") {
          return new Response("Not Found", { status: 404 });
        }
        if (url === "https://entity.pressora-test.org/sitemap.xml") {
          return new Response(ENTITY_XML, {
            status: 200,
            headers: { "content-type": "application/xml" },
          });
        }
        if (url === "https://entity.pressora-test.org/") {
          return new Response("<html><body></body></html>", {
            status: 200,
            headers: { "content-type": "text/html" },
          });
        }
        return new Response("Not Found", { status: 404 });
      },
    });

    const res = await discoverWebsiteArticles({
      organizationId: orgA._id,
      websiteUrl: "https://entity.pressora-test.org/",
    });
    const urls = res.candidates.map((c) => c.canonicalUrl);
    assert.equal(urls.some((u) => u.includes("EXPANDED_BILLION_LAUGHS")), false);
    assert.equal(urls.some((u) => u.includes("root:")), false);
    assert.ok(urls.includes("https://entity.pressora-test.org/news/clean-civic-report"));
  });

  await t.test("9. Enforces 40-candidate cap without pre-collected starvation & skips invalid index children safely (DISC-AUD-03)", async () => {
    clearRobotsTxtCacheForTesting();

    // Seed 15 already-collected URLs in Org A
    const preCollectedDocs = [];
    const sitemapUrls = [];
    for (let i = 1; i <= 15; i += 1) {
      const url = `https://cap40.pressora-test.org/news/collected-story-${i}`;
      sitemapUrls.push(`<url><loc>${url}</loc></url>`);
      preCollectedDocs.push({
        organization: orgA._id,
        headline: `Collected Story ${i}`,
        originalUrl: url,
        canonicalUrlHash: computeCanonicalNewsHash({ originalUrl: url }),
        createdBy: owner._id,
      });
    }
    await CollectedNews.create(preCollectedDocs);

    // Add 45 uncollected URLs (total 60 in urlset across 2 valid child sitemaps)
    const child2Urls = [];
    for (let i = 1; i <= 45; i += 1) {
      child2Urls.push(
        `<url><loc>https://cap40.pressora-test.org/news/fresh-story-${i}</loc></url>`
      );
    }

    // Sitemap index places 6 malicious children BEFORE the 2 valid child sitemaps
    const INDEX_WITH_EVIL_PREFIX = `<?xml version="1.0" encoding="UTF-8"?>
    <sitemapindex>
      <sitemap><loc>http://127.0.0.1/evil-1.xml</loc></sitemap>
      <sitemap><loc>http://169.254.169.254/evil-2.xml</loc></sitemap>
      <sitemap><loc>https://sub.cap40.pressora-test.org/evil-3.xml</loc></sitemap>
      <sitemap><loc>https://other.pressora-test.org/evil-4.xml</loc></sitemap>
      <sitemap><loc>http://10.0.0.1/evil-5.xml</loc></sitemap>
      <sitemap><loc>ftp://cap40.pressora-test.org/evil-6.xml</loc></sitemap>
      <sitemap><loc>https://cap40.pressora-test.org/sitemap-collected.xml</loc></sitemap>
      <sitemap><loc>https://cap40.pressora-test.org/sitemap-fresh.xml</loc></sitemap>
    </sitemapindex>`;

    setUrlFetcherMocksForTesting({
      dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
      fetchFn: async (url) => {
        if (url === "https://cap40.pressora-test.org/robots.txt") {
          return new Response(
            "User-agent: *\nAllow: /\nSitemap: https://cap40.pressora-test.org/sitemap-index.xml\n",
            { status: 200, headers: { "content-type": "text/plain" } }
          );
        }
        if (url === "https://cap40.pressora-test.org/sitemap-index.xml") {
          return new Response(INDEX_WITH_EVIL_PREFIX, {
            status: 200,
            headers: { "content-type": "application/xml" },
          });
        }
        if (url === "https://cap40.pressora-test.org/sitemap-collected.xml") {
          return new Response(`<urlset>${sitemapUrls.join("")}</urlset>`, {
            status: 200,
            headers: { "content-type": "application/xml" },
          });
        }
        if (url === "https://cap40.pressora-test.org/sitemap-fresh.xml") {
          return new Response(`<urlset>${child2Urls.join("")}</urlset>`, {
            status: 200,
            headers: { "content-type": "application/xml" },
          });
        }
        if (url === "https://cap40.pressora-test.org/") {
          return new Response("<html><body></body></html>", {
            status: 200,
            headers: { "content-type": "text/html" },
          });
        }
        throw new Error(`Unexpected or disallowed fetch: ${url}`);
      },
    });

    const res = await discoverWebsiteArticles({
      organizationId: orgA._id,
      websiteUrl: "https://cap40.pressora-test.org/",
    });

    assert.equal(res.stats.sitemapsFetched, DISCOVERY_LIMITS.MAX_SITEMAP_DOCUMENTS);
    assert.equal(res.stats.alreadyCollectedCount, 15);
    assert.equal(res.candidates.length, 40);
    assert.ok(res.skipped.some((s) => s.reason === "limit_reached"));
    assert.ok(res.skipped.some((s) => s.reason === "ssrf_blocked"));
    assert.ok(res.skipped.some((s) => s.reason === "off_origin"));
  });

  await t.test("10. Enforces response-body timeout during slow sitemap & homepage consumption", async () => {
    clearRobotsTxtCacheForTesting();

    const makeSlowStream = () =>
      new ReadableStream({
        async pull(controller) {
          controller.enqueue(new TextEncoder().encode("<urlset><url>"));
          await new Promise((r) => setTimeout(r, 350));
          controller.enqueue(new TextEncoder().encode("</url></urlset>"));
          controller.close();
        },
      });

    setUrlFetcherMocksForTesting({
      dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
      fetchFn: async (url) => {
        if (url === "https://slowbody.pressora-test.org/robots.txt") {
          return new Response("Not Found", { status: 404 });
        }
        if (url === "https://slowbody.pressora-test.org/sitemap.xml") {
          return new Response(makeSlowStream(), {
            status: 200,
            headers: { "content-type": "application/xml" },
          });
        }
        if (url === "https://slowbody.pressora-test.org/") {
          return new Response(makeSlowStream(), {
            status: 200,
            headers: { "content-type": "text/html" },
          });
        }
        return new Response("Not Found", { status: 404 });
      },
    });

    const res = await discoverWebsiteArticles({
      organizationId: orgA._id,
      websiteUrl: "https://slowbody.pressora-test.org/",
      timeoutMs: 90,
    });
    assert.deepEqual(res.candidates, []);
    assert.ok(res.warnings.some((w) => /timed out/i.test(w)));
  });

  await t.test("11. Rejects malformed/whitespace/empty/overlong URLs and enforces compressed response byte limits", async () => {
    clearRobotsTxtCacheForTesting();

    const overlongUrl = `https://edge-bytes.pressora-test.org/news/${"a".repeat(2010)}`;
    const MALFORMED_SITEMAP = `<?xml version="1.0" encoding="UTF-8"?>
    <urlset>
      <url><loc>   </loc></url>
      <url><loc>https://exa mple.com/bad-space</loc></url>
      <url><loc>${overlongUrl}</loc></url>
      <url><loc>https://edge-bytes.pressora-test.org/news/valid-after-bad-entries</loc></url>
    </urlset>`;

    setUrlFetcherMocksForTesting({
      dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
      fetchFn: async (url) => {
        if (url === "https://edge-bytes.pressora-test.org/robots.txt") {
          return new Response("Not Found", { status: 404 });
        }
        if (url === "https://edge-bytes.pressora-test.org/sitemap.xml") {
          return new Response(MALFORMED_SITEMAP, {
            status: 200,
            headers: { "content-type": "application/xml" },
          });
        }
        if (url === "https://edge-bytes.pressora-test.org/") {
          return new Response(
            "<html><body><a href='https://exa mple.com/homepage-bad'>Bad URL</a></body></html>",
            {
              status: 200,
              headers: { "content-type": "text/html" },
            }
          );
        }
        return new Response("Not Found", { status: 404 });
      },
    });

    const malformedRes = await discoverWebsiteArticles({
      organizationId: orgA._id,
      websiteUrl: "https://edge-bytes.pressora-test.org/",
    });
    assert.deepEqual(
      malformedRes.candidates.map((c) => c.canonicalUrl),
      ["https://edge-bytes.pressora-test.org/news/valid-after-bad-entries"]
    );
    assert.ok(malformedRes.skipped.some((s) => s.reason === "malformed_url"));

    // Real-socket HTTP compressed (>1 MB wire bytes) response aborted safely
    const gzipped = zlib.gzipSync(
      crypto.randomBytes(DISCOVERY_LIMITS.MAX_SITEMAP_BYTES + 8192)
    );
    assert.ok(gzipped.byteLength > DISCOVERY_LIMITS.MAX_SITEMAP_BYTES);

    let serverPort = 0;
    const realServer = await new Promise((resolve) => {
      const s = http.createServer((req, res) => {
        if (req.url === "/robots.txt") {
          res.writeHead(404);
          res.end();
          return;
        }
        if (req.url === "/sitemap.xml") {
          res.writeHead(200, {
            "Content-Type": "application/xml",
            "Content-Encoding": "gzip",
          });
          res.end(gzipped);
          return;
        }
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end("<html><body><article><a href='/news/real-socket-ok'>Real Socket Valid Article Here</a></article></body></html>");
      });
      s.listen(0, "127.0.0.1", () => {
        serverPort = s.address().port;
        resolve(s);
      });
    });

    try {
      clearRobotsTxtCacheForTesting();
      setUrlFetcherMocksForTesting({
        dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
        httpAgentFn: () => {
          const agent = new http.Agent({ keepAlive: false });
          agent.createConnection = (opts, cb) => {
            const sock = new net.Socket();
            Object.defineProperty(sock, "remoteAddress", {
              configurable: true,
              get: () => "93.184.216.34",
            });
            const invokeConnect = () => {
              sock.connect({ host: "127.0.0.1", port: serverPort }, cb);
            };
            if (typeof opts.lookup === "function") {
              opts.lookup(opts.hostname, {}, (err) => {
                if (err) {
                  sock.destroy(err);
                  return;
                }
                invokeConnect();
              });
            } else {
              invokeConnect();
            }
            return sock;
          };
          return agent;
        },
      });

      const realSocketRes = await discoverWebsiteArticles({
        organizationId: orgA._id,
        websiteUrl: "http://compressed-socket.pressora-test.org/",
      });
      assert.ok(
        realSocketRes.warnings.some((w) => /exceeds maximum fetch size/i.test(w))
      );
      assert.deepEqual(
        realSocketRes.candidates.map((c) => c.canonicalUrl),
        ["http://compressed-socket.pressora-test.org/news/real-socket-ok"]
      );
    } finally {
      setUrlFetcherMocksForTesting({});
      await new Promise((resolve) => realServer.close(resolve));
    }
  });
});
