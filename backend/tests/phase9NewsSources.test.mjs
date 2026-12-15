import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import env from "../src/config/env.js";
import createApp from "../src/app.js";
import User, { USER_ROLES } from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../src/models/OrganizationMembership.js";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import NewsSource from "../src/models/NewsSource.js";
import CollectedNews from "../src/models/CollectedNews.js";
import NewsFetchHistory from "../src/models/NewsFetchHistory.js";
import EditorialActivity from "../src/models/EditorialActivity.js";
import { setAiProviderTransportForTesting } from "../src/services/ai/aiProvider.js";
import { setUrlFetcherMocksForTesting } from "../src/services/ai/urlFetcher.js";
import { fetchNewsSourceNow } from "../src/services/news/newsCollectionService.js";
import {
  runDueRssFetchesOnce,
  startRssScheduler,
  stopRssScheduler,
} from "../src/services/news/rssSchedulerService.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_phase9_test";

const SAMPLE_RSS_XML = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>Mock Civic Wire RSS</title>
    <link>https://civic-wire.pressora-test.org</link>
    <language>en</language>
    <item>
      <title>Parliament Passes Digital Infrastructure Gazette Policy</title>
      <link>https://civic-wire.pressora-test.org/articles/digital-infra?utm_source=rss</link>
      <guid>civic-item-001</guid>
      <pubDate>Tue, 01 Dec 2026 08:30:00 GMT</pubDate>
      <author>Wire Desk</author>
      <description><![CDATA[<p>Government parliament cabinet announced a broadband expansion policy with public investment.<script>alert(1)</script></p>]]></description>
      <enclosure url="https://civic-wire.pressora-test.org/images/infra.jpg" type="image/jpeg" />
    </item>
    <item>
      <title>Solar Grid Investment Expands Across Gujarat Industrial Corridor</title>
      <link>https://civic-wire.pressora-test.org/articles/solar-gujarat</link>
      <guid>civic-item-002</guid>
      <pubDate>Tue, 01 Dec 2026 09:15:00 GMT</pubDate>
      <description>Renewable solar energy output reaches milestone capacity.</description>
    </item>
  </channel>
</rss>`;

const SAMPLE_ATOM_XML = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Official Municipal Atom Feed</title>
  <link href="https://atom-gov.pressora-test.org"/>
  <entry>
    <title>City Council Approves Monsoon Drainage Upgrade</title>
    <link href="https://atom-gov.pressora-test.org/notices/monsoon-drainage"/>
    <id>atom-notice-99</id>
    <updated>2026-12-01T10:00:00Z</updated>
    <author><name>Municipal Clerk</name></author>
    <summary>Flood resilience and storm drainage works scheduled before monsoon.</summary>
  </entry>
</feed>`;

const SAMPLE_ARTICLE_HTML = `<!doctype html>
<html lang="en">
<head>
  <title>National Export Growth Report Q4 | Public Trade Portal</title>
  <meta name="description" content="Official trade data shows steady manufacturing export growth across port terminals." />
  <meta name="author" content="Trade Bureau" />
  <meta property="article:published_time" content="2026-12-01T07:00:00Z" />
  <meta property="og:image" content="https://trade-portal.pressora-test.org/media/port.jpg" />
</head>
<body>
  <article><p>Public trade summary excerpt from official bureau release.</p></article>
</body>
</html>`;

const createClient = (baseUrl) => {
  const cookies = new Map();

  const updateCookies = (response) => {
    const setCookies = response.headers.getSetCookie
      ? response.headers.getSetCookie()
      : [];
    for (const raw of setCookies) {
      const [pair] = raw.split(";");
      const eqIdx = pair.indexOf("=");
      if (eqIdx === -1) continue;
      const name = pair.slice(0, eqIdx).trim();
      const value = pair.slice(eqIdx + 1).trim();
      if (!value) cookies.delete(name);
      else cookies.set(name, decodeURIComponent(value));
    }
  };

  const request = async (method, reqPath, body = null, options = {}) => {
    const headers = { ...(options.headers || {}) };
    if (cookies.size > 0) {
      headers.Cookie = Array.from(cookies.entries())
        .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
        .join("; ");
    }

    if (["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase())) {
      const csrf = cookies.get("pressora_csrf");
      if (csrf && !headers["X-CSRF-Token"]) {
        headers["X-CSRF-Token"] = csrf;
      }
    }

    const fetchOpts = { method, headers };
    if (body !== null) {
      headers["Content-Type"] = "application/json";
      fetchOpts.body = JSON.stringify(body);
    }

    const res = await fetch(`${baseUrl}${reqPath}`, fetchOpts);
    updateCookies(res);
    const json = await res.json().catch(() => null);
    return { status: res.status, body: json, headers: res.headers };
  };

  return {
    get: (p, o) => request("GET", p, null, o),
    post: (p, b, o) => request("POST", p, b, o),
    patch: (p, b, o) => request("PATCH", p, b, o),
    delete: (p, o) => request("DELETE", p, null, o),
  };
};

test("Phase 9 News Sources, RSS Automation, URL/Manual Import, Duplicates & RBAC", async (t) => {
  const prevAiProvider = env.ai.provider;
  const prevAiApiKey = env.ai.apiKey;
  const prevAiModel = env.ai.model;
  const prevRssTimeout = env.rss.fetchTimeoutMs;
  const prevRssRateLimit = env.rss.importRateLimitMax;
  const prevSchedulerEnabled = env.rss.schedulerEnabled;
  const prevPollInterval = env.rss.pollIntervalMs;
  const prevIsTest = env.isTest;
  const prevIsDevelopment = env.isDevelopment;

  // Isolate AI state from developer .env so fallback behavior is deterministic
  env.ai.provider = "";
  env.ai.apiKey = "";
  env.ai.model = "";

  await mongoose.connect(TEST_MONGODB_URI);

  let server = null;
  t.after(async () => {
    stopRssScheduler();
    env.ai.provider = prevAiProvider;
    env.ai.apiKey = prevAiApiKey;
    env.ai.model = prevAiModel;
    env.rss.fetchTimeoutMs = prevRssTimeout;
    env.rss.importRateLimitMax = prevRssRateLimit;
    env.rss.schedulerEnabled = prevSchedulerEnabled;
    env.rss.pollIntervalMs = prevPollInterval;
    env.isTest = prevIsTest;
    env.isDevelopment = prevIsDevelopment;
    setAiProviderTransportForTesting(null);
    setUrlFetcherMocksForTesting({});
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.dropDatabase().catch(() => {});
      await mongoose.disconnect();
    }
  });

  await Promise.all([
    User.deleteMany({}),
    Organization.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    Article.deleteMany({}),
    NewsSource.deleteMany({}),
    CollectedNews.deleteMany({}),
    NewsFetchHistory.deleteMany({}),
    EditorialActivity.deleteMany({}),
  ]);

  let transientFailOnce = true;
  let oversizedStreamCancelled = false;
  let oversizedChunksRead = 0;

  const ADHOC_RSS_XML = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Adhoc Regional Dispatch</title>
    <item>
      <title>Port Modernization Boosts Cargo Throughput</title>
      <link>https://adhoc-rss.pressora-test.org/stories/port-cargo</link>
      <guid>adhoc-port-1</guid>
      <pubDate>Tue, 02 Dec 2026 07:00:00 GMT</pubDate>
      <description>Shipping terminals expand automated berth logistics.</description>
    </item>
  </channel>
</rss>`;

  const buildPaddedRssOfExactBytes = (targetBytes, slug) => {
    const base = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Sized Feed</title><item><title>Sized Feed Story ${slug}</title><link>https://exact-limit.pressora-test.org/items/${slug}</link><guid>sized-${slug}</guid><description>Boundary test payload.</description></item></channel></rss>`;
    const baseLen = Buffer.byteLength(base, "utf8");
    const commentOverhead = Buffer.byteLength("<!---->", "utf8");
    const padCount = targetBytes - baseLen - commentOverhead;
    if (padCount <= 0) return base;
    return base.replace("</channel>", `<!--${"a".repeat(padCount)}--></channel>`);
  };

  setUrlFetcherMocksForTesting({
    dnsLookupFn: async (hostname) => {
      if (hostname === "evil-rebind.pressora-test.org") {
        return [{ address: "10.0.0.15", family: 4 }];
      }
      return [{ address: "93.184.216.34", family: 4 }];
    },
    fetchFn: async (url, init = {}) => {
      if (url.includes("civic-wire.pressora-test.org/rss.xml")) {
        return new Response(SAMPLE_RSS_XML, {
          status: 200,
          headers: { "content-type": "application/rss+xml; charset=utf-8" },
        });
      }
      if (url.includes("adhoc-rss.pressora-test.org/rss.xml")) {
        return new Response(ADHOC_RSS_XML, {
          status: 200,
          headers: { "content-type": "application/rss+xml; charset=utf-8" },
        });
      }
      if (url.includes("adhoc-atom.pressora-test.org/atom.xml") || url.includes("atom-gov.pressora-test.org/atom.xml")) {
        return new Response(SAMPLE_ATOM_XML, {
          status: 200,
          headers: { "content-type": "application/atom+xml; charset=utf-8" },
        });
      }
      if (url.includes("stale-lock-wire.pressora-test.org/rss.xml")) {
        return new Response(
          `<?xml version="1.0"?><rss version="2.0"><channel><title>Stale Lock Wire</title><item><title>Recovered Lease Feed Story</title><link>https://stale-lock-wire.pressora-test.org/item-1</link><guid>stale-1</guid><description>Recovered lease story.</description></item></channel></rss>`,
          {
            status: 200,
            headers: { "content-type": "application/rss+xml; charset=utf-8" },
          }
        );
      }
      if (url.includes("always-fail-lock.pressora-test.org/rss.xml")) {
        return new Response("Upstream Error", {
          status: 500,
          headers: { "content-type": "text/plain" },
        });
      }
      if (url.includes("redirect-ok.pressora-test.org/feed")) {
        return new Response("", {
          status: 302,
          headers: { location: "https://adhoc-rss.pressora-test.org/rss.xml" },
        });
      }
      if (url.includes("empty-items.pressora-test.org/rss.xml")) {
        return new Response(
          `<?xml version="1.0"?><rss version="2.0"><channel><title>Empty Channel</title></channel></rss>`,
          { status: 200, headers: { "content-type": "application/rss+xml" } }
        );
      }
      if (url.includes("blank-xml.pressora-test.org/rss.xml")) {
        return new Response("   ", {
          status: 200,
          headers: { "content-type": "application/xml" },
        });
      }
      if (url.includes("html-not-rss.pressora-test.org/page")) {
        return new Response("<html><body>Not RSS</body></html>", {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      }
      if (url.includes("exact-limit.pressora-test.org/rss.xml")) {
        const body = buildPaddedRssOfExactBytes(env.rss.maxFeedBytes, "exact");
        return new Response(body, {
          status: 200,
          headers: { "content-type": "application/rss+xml; charset=utf-8" },
        });
      }
      if (url.includes("one-byte-over.pressora-test.org/rss.xml")) {
        const body = buildPaddedRssOfExactBytes(env.rss.maxFeedBytes + 1, "over1");
        return new Response(body, {
          status: 200,
          headers: { "content-type": "application/rss+xml; charset=utf-8" },
        });
      }
      if (url.includes("over-limit-stream.pressora-test.org/rss.xml")) {
        oversizedStreamCancelled = false;
        oversizedChunksRead = 0;
        const encoder = new TextEncoder();
        const chunkBytes = 400 * 1024;
        const stream = new ReadableStream({
          pull(controller) {
            oversizedChunksRead += 1;
            if (oversizedChunksRead > 5) {
              controller.close();
              return;
            }
            controller.enqueue(encoder.encode("x".repeat(chunkBytes)));
          },
          cancel() {
            oversizedStreamCancelled = true;
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { "content-type": "application/rss+xml" },
        });
      }
      if (url.includes("slow-timeout.pressora-test.org/rss.xml")) {
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => {
            resolve(
              new Response(ADHOC_RSS_XML, {
                status: 200,
                headers: { "content-type": "application/rss+xml" },
              })
            );
          }, 5000);
          init?.signal?.addEventListener("abort", () => {
            clearTimeout(timer);
            const abortErr = new Error("Aborted");
            abortErr.name = "AbortError";
            reject(abortErr);
          });
        });
      }
      if (url.includes("fast-before-timeout.pressora-test.org/rss.xml")) {
        return new Promise((resolve) => {
          setTimeout(() => {
            resolve(
              new Response(
                `<?xml version="1.0"?><rss version="2.0"><channel><title>Fast Feed</title><item><title>Fast Timeout Pass Item</title><link>https://fast-before-timeout.pressora-test.org/item-1</link><guid>fast-1</guid><description>Completed before timeout.</description></item></channel></rss>`,
                {
                  status: 200,
                  headers: { "content-type": "application/rss+xml; charset=utf-8" },
                }
              )
            );
          }, 15);
        });
      }
      if (url.includes("flaky-wire.pressora-test.org/rss.xml")) {
        if (transientFailOnce) {
          transientFailOnce = false;
          return new Response("Temporarily Unavailable", {
            status: 503,
            headers: { "content-type": "text/plain" },
          });
        }
        return new Response(SAMPLE_RSS_XML, {
          status: 200,
          headers: { "content-type": "application/rss+xml; charset=utf-8" },
        });
      }
      if (url.includes("bad-xml.pressora-test.org/feed.xml")) {
        return new Response("<not-valid-feed><broken>", {
          status: 200,
          headers: { "content-type": "application/xml" },
        });
      }
      if (url.includes("redirect-ssrf.pressora-test.org/start")) {
        return new Response("", {
          status: 302,
          headers: { location: "http://127.0.0.1:8080/internal-admin" },
        });
      }
      if (url.includes("trade-portal.pressora-test.org/report")) {
        return new Response(SAMPLE_ARTICLE_HTML, {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      }
      return new Response("Not Found", {
        status: 404,
        headers: { "content-type": "text/plain" },
      });
    },
  });

  const app = createApp();
  server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const password = "StrongPassword123!";
  const passwordHash = password;
  const [adminUser, editorUser, journalistUser, orgBAdminUser] =
    await Promise.all([
      User.create({
        fullName: "Phase9 Admin",
        email: "p9admin@pressora.test",
        passwordHash,
        role: USER_ROLES.ADMIN,
        isEmailVerified: true,
        isActive: true,
      }),
      User.create({
        fullName: "Phase9 Editor",
        email: "p9editor@pressora.test",
        passwordHash,
        role: USER_ROLES.EDITOR,
        isEmailVerified: true,
        isActive: true,
      }),
      User.create({
        fullName: "Phase9 Journalist",
        email: "p9journalist@pressora.test",
        passwordHash,
        role: USER_ROLES.JOURNALIST,
        isEmailVerified: true,
        isActive: true,
      }),
      User.create({
        fullName: "OrgB Admin",
        email: "p9orgb@pressora.test",
        passwordHash,
        role: USER_ROLES.ADMIN,
        isEmailVerified: true,
        isActive: true,
      }),
    ]);

  const [orgA, orgB] = await Promise.all([
    Organization.create({
      name: "Chronicle Daily Org",
      slug: "chronicle-daily-p9",
      owner: adminUser._id,
    }),
    Organization.create({
      name: "Metro Dispatch Org",
      slug: "metro-dispatch-p9",
      owner: orgBAdminUser._id,
    }),
  ]);

  await OrganizationMembership.create([
    {
      user: adminUser._id,
      organization: orgA._id,
      role: USER_ROLES.ADMIN,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    },
    {
      user: editorUser._id,
      organization: orgA._id,
      role: USER_ROLES.EDITOR,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    },
    {
      user: journalistUser._id,
      organization: orgA._id,
      role: USER_ROLES.JOURNALIST,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    },
    {
      user: orgBAdminUser._id,
      organization: orgB._id,
      role: USER_ROLES.ADMIN,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    },
  ]);

  const adminClient = createClient(baseUrl);
  const editorClient = createClient(baseUrl);
  const journalistClient = createClient(baseUrl);
  const orgBClient = createClient(baseUrl);

  for (const [client, email] of [
    [adminClient, "p9admin@pressora.test"],
    [editorClient, "p9editor@pressora.test"],
    [journalistClient, "p9journalist@pressora.test"],
    [orgBClient, "p9orgb@pressora.test"],
  ]) {
    await client.get("/api/auth/csrf-token");
    const loginRes = await client.post("/api/auth/login", { email, password });
    assert.equal(loginRes.status, 200);
  }

  let rssSourceId;
  let atomSourceId;
  let flakySourceId;

  await t.test("1. Create sources, enforce default pending reliability, reject duplicate feed URL & SSRF", async () => {
    // Journalist cannot create sources
    const denied = await journalistClient.post("/api/news-sources", {
      name: "Unauthorized Feed",
      sourceType: "rss",
      feedUrl: "https://civic-wire.pressora-test.org/rss.xml",
    });
    assert.equal(denied.status, 403);

    // Reject loopback/private/DNS-rebinding SSRF URLs on create
    for (const badUrl of [
      "http://127.0.0.1/feed.xml",
      "http://169.254.169.254/meta",
      "https://evil-rebind.pressora-test.org/feed.xml",
    ]) {
      const ssrfRes = await adminClient.post("/api/news-sources", {
        name: "SSRF Test",
        sourceType: "rss",
        feedUrl: badUrl,
      });
      assert.equal(ssrfRes.status, 400);
    }

    // Create valid RSS source (must default to pending reliability)
    const createRes = await editorClient.post("/api/news-sources", {
      name: "Civic Wire RSS",
      sourceType: "rss",
      feedUrl: "https://civic-wire.pressora-test.org/rss.xml",
      websiteUrl: "https://civic-wire.pressora-test.org",
      category: "Politics",
      language: "English",
      fetchIntervalMinutes: 30,
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.data.source.reliabilityRating, "pending");
    rssSourceId = createRes.body.data.source._id;

    // Prevent duplicate feed URL in same org
    const dupRes = await adminClient.post("/api/news-sources", {
      name: "Duplicate Civic Wire",
      sourceType: "rss",
      feedUrl: "https://civic-wire.pressora-test.org/rss.xml/",
    });
    assert.equal(dupRes.status, 409);

    // Same feed URL IS permitted in Org B (tenant isolation)
    const orgBCreate = await orgBClient.post("/api/news-sources", {
      name: "OrgB Civic Wire",
      sourceType: "rss",
      feedUrl: "https://civic-wire.pressora-test.org/rss.xml",
      autoFetchEnabled: false,
    });
    assert.equal(orgBCreate.status, 201);

    // Create Atom & Flaky sources for scheduler & retry tests
    const atomRes = await adminClient.post("/api/news-sources", {
      name: "Municipal Atom Wire",
      sourceType: "atom",
      feedUrl: "https://atom-gov.pressora-test.org/atom.xml",
      autoFetchEnabled: true,
    });
    assert.equal(atomRes.status, 201);
    atomSourceId = atomRes.body.data.source._id;

    const flakyRes = await adminClient.post("/api/news-sources", {
      name: "Flaky Retry Source",
      sourceType: "rss",
      feedUrl: "https://flaky-wire.pressora-test.org/rss.xml",
      autoFetchEnabled: false,
    });
    assert.equal(flakyRes.status, 201);
    flakySourceId = flakyRes.body.data.source._id;
  });

  await t.test("2. Test connection, malformed XML handling, manual fetch, duplicate skip & retry", async () => {
    const testRes = await editorClient.post(
      `/api/news-sources/${rssSourceId}/test`
    );
    assert.equal(testRes.status, 200);
    assert.equal(testRes.body.data.preview.reachable, true);
    assert.equal(testRes.body.data.preview.itemCount, 2);

    // Malformed XML returns controlled 400 error & logs failure
    const badSrc = await adminClient.post("/api/news-sources", {
      name: "Broken XML",
      sourceType: "rss",
      feedUrl: "https://bad-xml.pressora-test.org/feed.xml",
      autoFetchEnabled: false,
    });
    const badTest = await adminClient.post(
      `/api/news-sources/${badSrc.body.data.source._id}/fetch`
    );
    assert.equal(badTest.status, 400);

    // First manual fetch imports 2 items cleanly (and strips <script> tags)
    const fetch1 = await editorClient.post(
      `/api/news-sources/${rssSourceId}/fetch`
    );
    assert.equal(fetch1.status, 200);
    assert.equal(fetch1.body.data.itemsImported, 2);
    assert.equal(fetch1.body.data.duplicatesSkipped, 0);

    // Second fetch of identical feed skips both items as duplicates
    const fetch2 = await adminClient.post(
      `/api/news-sources/${rssSourceId}/fetch`
    );
    assert.equal(fetch2.status, 200);
    assert.equal(fetch2.body.data.itemsImported, 0);
    assert.equal(fetch2.body.data.duplicatesSkipped, 2);

    // Transient 503 retries once and succeeds (skipping items already in org by URL, wait - same URLs in Org A so duplicatesSkipped: 2, retryCount: 1!)
    const flakyFetch = await adminClient.post(
      `/api/news-sources/${flakySourceId}/fetch`
    );
    assert.equal(flakyFetch.status, 200);
    assert.equal(flakyFetch.body.data.history.retryCount, 1);

    // Fetch history endpoint verifies records
    const histRes = await journalistClient.get(
      `/api/news-sources/${rssSourceId}/history`
    );
    assert.equal(histRes.status, 200);
    assert.ok(histRes.body.data.history.length >= 3);
  });

  await t.test("3. Scheduler lease lock runs due Atom source once and skips active locks", async () => {
    // Lock rssSource intentionally with future lease so scheduler skips it
    await NewsSource.updateOne(
      { _id: rssSourceId },
      {
        $set: {
          nextFetchAt: new Date(Date.now() - 5000),
          isFetching: true,
          fetchLockUntil: new Date(Date.now() + 60000),
        },
      }
    );
    // Ensure atomSource is due & unlocked
    await NewsSource.updateOne(
      { _id: atomSourceId },
      { $set: { nextFetchAt: new Date(Date.now() - 5000), isFetching: false } }
    );

    const run = await runDueRssFetchesOnce({ maxBatch: 5, retryLimit: 1 });
    assert.equal(run.processed, 1);
    assert.equal(run.succeeded, 1);

    // Unlock rssSource for subsequent steps
    await NewsSource.updateOne(
      { _id: rssSourceId },
      { $set: { isFetching: false, fetchLockUntil: null } }
    );

    const atomItems = await CollectedNews.find({
      organization: orgA._id,
      source: atomSourceId,
    });
    assert.equal(atomItems.length, 1);
    assert.equal(atomItems[0].importMethod, "atom");
    assert.equal(atomItems[0].aiMetadata.status, "unavailable");
  });

  await t.test("4. URL import SSRF redirect block, HTML metadata import, manual entry & duplicate groups", async () => {
    // Redirect SSRF to 127.0.0.1 is blocked
    const redirectBlocked = await journalistClient.post("/api/news-import/url", {
      url: "https://redirect-ssrf.pressora-test.org/start",
    });
    assert.equal(redirectBlocked.status, 400);

    // Valid HTML URL metadata extraction
    const urlImport = await journalistClient.post("/api/news-import/url", {
      url: "https://trade-portal.pressora-test.org/report",
    });
    assert.equal(urlImport.status, 201);
    assert.equal(
      urlImport.body.data.item.headline,
      "National Export Growth Report Q4 | Public Trade Portal"
    );
    assert.equal(urlImport.body.data.item.author, "Trade Bureau");
    assert.equal(urlImport.body.data.item.importMethod, "url");

    // Manual news entry with similar headline creates possible_duplicate without auto-deleting
    env.ai.provider = "openai";
    env.ai.apiKey = "test-mock-key";
    env.ai.model = "gpt-4o-mini";
    setAiProviderTransportForTesting(async () => ({
      rawContent: JSON.stringify({
        suggestedCategory: "Environment",
        suggestedKeywords: ["solar", "gujarat", "grid"],
        language: "English",
        locationLabel: "Gujarat, India",
        shortSummary: "Gujarat corridor scales solar power capacity.",
      }),
      provider: "openai",
      model: "gpt-4o-mini",
      usage: { promptTokens: 50, completionTokens: 30, totalTokens: 80 },
    }));

    const manualRes = await journalistClient.post("/api/news-import/manual", {
      headline: "Solar Grid Investment Expands Across Gujarat Industrial Zone",
      excerpt: "Renewable solar energy output reaches milestone capacity.",
      content: "Field report on Gujarat industrial solar grid rollout.",
      author: "Field Reporter",
    });
    assert.equal(manualRes.status, 201);
    assert.equal(manualRes.body.data.item.aiMetadata.status, "completed");
    assert.equal(manualRes.body.data.item.aiMetadata.suggestedByAi, true);
    assert.equal(
      manualRes.body.data.item.duplicateStatus,
      "possible_duplicate"
    );

    setAiProviderTransportForTesting(null);
    env.ai.provider = "";
    env.ai.apiKey = "";

    const dupGroupsRes = await editorClient.get("/api/collected-news/duplicates");
    assert.equal(dupGroupsRes.status, 200);
    assert.ok(dupGroupsRes.body.data.groups.length >= 1);
  });

  await t.test("5. Reliability verification, RBAC permissions, Tenant isolation & Send to AI Newsroom", async () => {
    // Journalist cannot verify source reliability
    const jVerify = await journalistClient.patch(
      `/api/news-sources/${rssSourceId}/reliability`,
      { reliabilityRating: "trusted" }
    );
    assert.equal(jVerify.status, 403);

    // Editor CAN verify source reliability
    const eVerify = await editorClient.patch(
      `/api/news-sources/${rssSourceId}/reliability`,
      {
        reliabilityRating: "trusted",
        verificationNotes: "Verified official RSS endpoint",
      }
    );
    assert.equal(eVerify.status, 200);
    assert.equal(eVerify.body.data.source.reliabilityRating, "trusted");

    // Org B cannot access Org A resources
    const crossSource = await orgBClient.get(`/api/news-sources/${rssSourceId}`);
    assert.equal(crossSource.status, 404);

    // List collected news & send first item to AI Newsroom as Journalist
    const listRes = await journalistClient.get("/api/collected-news");
    assert.equal(listRes.status, 200);
    const targetItem = listRes.body.data.items[0];
    assert.ok(targetItem);

    const sendRes = await journalistClient.post(
      `/api/collected-news/${targetItem._id}/send-to-newsroom`,
      {}
    );
    assert.equal(sendRes.status, 201);
    assert.equal(sendRes.body.data.article.status, ARTICLE_STATUSES.DRAFT);
    assert.ok(sendRes.body.data.article.sourceInfo.attribution.includes("Collected from"));

    // Stats endpoint reflects sources & collected items
    const statsRes = await adminClient.get("/api/news-sources/stats");
    assert.equal(statsRes.status, 200);
    assert.ok(statsRes.body.data.stats.totalSources >= 3);
    assert.ok(statsRes.body.data.stats.totalCollectedNews >= 4);

    // Editor cannot delete sources, Admin can
    const eDel = await editorClient.delete(`/api/news-sources/${flakySourceId}`);
    assert.equal(eDel.status, 403);
    const aDel = await adminClient.delete(`/api/news-sources/${flakySourceId}`);
    assert.equal(aDel.status, 200);
  });

  await t.test("6. Priority 1: Regex escaping, query validation, Draft reuse, override validation & org isolation", async () => {
    // 1. Regex metacharacter search ("C++ (2026)") on both sources and collected news
    const cppSourceRes = await adminClient.post("/api/news-sources", {
      name: "C++ (2026) Tech Gazette",
      sourceType: "manual_entry",
      category: "Technology",
      language: "English",
    });
    assert.equal(cppSourceRes.status, 201);

    const cppItemRes = await journalistClient.post("/api/news-import/manual", {
      headline: "C++ (2026) Compiler Standard Released for News Engines",
      excerpt: "Modern C++ (2026) features improve backend reliability.",
      category: "Technology",
      language: "English",
    });
    assert.equal(cppItemRes.status, 201);
    const cppItemId = cppItemRes.body.data.item._id;

    const srcSearchRes = await journalistClient.get(
      `/api/news-sources?search=${encodeURIComponent("C++ (2026)")}`
    );
    assert.equal(srcSearchRes.status, 200);
    assert.equal(srcSearchRes.body.data.sources.length, 1);

    const colSearchRes = await journalistClient.get(
      `/api/collected-news?search=${encodeURIComponent("C++ (2026)")}&category=${encodeURIComponent("Tech")}`
    );
    assert.equal(colSearchRes.status, 200);
    assert.equal(colSearchRes.body.data.items.length, 1);

    // 2. Invalid sourceId -> 400
    const badSourceIdRes = await journalistClient.get(
      "/api/collected-news?sourceId=not-a-valid-objectid"
    );
    assert.equal(badSourceIdRes.status, 400);

    // 3. Invalid dateFrom / dateTo & filter enums -> 400
    const badDateFrom = await journalistClient.get(
      "/api/collected-news?dateFrom=not-a-date"
    );
    assert.equal(badDateFrom.status, 400);

    const badDateTo = await journalistClient.get(
      "/api/collected-news?dateTo=2026-99-99"
    );
    assert.equal(badDateTo.status, 400);

    const badEnumFilter = await journalistClient.get(
      "/api/collected-news?verificationStatus=bogus_status"
    );
    assert.equal(badEnumFilter.status, 400);

    const validFiltered = await journalistClient.get(
      "/api/collected-news?dateFrom=2026-01-01&dateTo=2027-12-31&verificationStatus=pending"
    );
    assert.equal(validFiltered.status, 200);

    // 4. Invalid history status -> 400; valid status -> 200
    const badHistStatus = await journalistClient.get(
      `/api/news-sources/${rssSourceId}/history?status=invalid_state`
    );
    assert.equal(badHistStatus.status, 400);

    const validHistStatus = await journalistClient.get(
      `/api/news-sources/${rssSourceId}/history?status=success`
    );
    assert.equal(validHistStatus.status, 200);

    // 5 & 6. Existing linked Draft reuse & duplicate Draft prevention
    const countBefore = await Article.countDocuments({ organization: orgA._id });
    const firstSend = await journalistClient.post(
      `/api/collected-news/${cppItemId}/send-to-newsroom`,
      {}
    );
    assert.equal(firstSend.status, 201);
    assert.equal(firstSend.body.data.reusedExistingDraft, false);
    assert.equal(firstSend.body.data.article.language, "English");
    assert.equal(firstSend.body.data.article.languageCode, "en");
    const firstDraftId = firstSend.body.data.article._id;

    const secondSend = await journalistClient.post(
      `/api/collected-news/${cppItemId}/send-to-newsroom`,
      {}
    );
    assert.equal(secondSend.status, 200);
    assert.equal(secondSend.body.data.reusedExistingDraft, true);
    assert.equal(secondSend.body.data.article._id, firstDraftId);
    assert.equal(secondSend.body.data.article.languageCode, "en");
    assert.deepEqual(
      Object.keys(firstSend.body.data.article).sort(),
      Object.keys(secondSend.body.data.article).sort()
    );

    const countAfterReuse = await Article.countDocuments({ organization: orgA._id });
    assert.equal(countAfterReuse, countBefore + 1);

    // 8. Invalid override fields -> 400
    const badTitleOverride = await journalistClient.post(
      `/api/collected-news/${cppItemId}/send-to-newsroom`,
      { title: "ab" }
    );
    assert.equal(badTitleOverride.status, 400);

    const badForceFlag = await journalistClient.post(
      `/api/collected-news/${cppItemId}/send-to-newsroom`,
      { forceNewDraft: "yes" }
    );
    assert.equal(badForceFlag.status, 400);

    const badSectionOverride = await journalistClient.post(
      `/api/collected-news/${cppItemId}/send-to-newsroom`,
      { section: "A" }
    );
    assert.equal(badSectionOverride.status, 400);

    // 7. Valid overrides + explicit forceNewDraft: true
    const forcedDraft = await journalistClient.post(
      `/api/collected-news/${cppItemId}/send-to-newsroom`,
      {
        title: "C++ 2026 Editorial Brief",
        section: "Engineering",
        language: "Gujarati",
        forceNewDraft: true,
      }
    );
    assert.equal(forcedDraft.status, 201);
    assert.equal(forcedDraft.body.data.reusedExistingDraft, false);
    assert.notEqual(forcedDraft.body.data.article._id, firstDraftId);
    assert.equal(forcedDraft.body.data.article.title, "C++ 2026 Editorial Brief");
    assert.equal(forcedDraft.body.data.article.section, "Engineering");
    assert.equal(forcedDraft.body.data.article.language, "Gujarati");
    assert.equal(forcedDraft.body.data.article.languageCode, "gu");
    assert.equal(forcedDraft.body.data.article.status, ARTICLE_STATUSES.DRAFT);

    // 9. Organization isolation during Draft reuse
    const orgBCrossSend = await orgBClient.post(
      `/api/collected-news/${cppItemId}/send-to-newsroom`,
      {}
    );
    assert.equal(orgBCrossSend.status, 404);

    // Even if linkedArticle referenced an Org B article, Org A never reuses across tenant boundary
    const orgBArticle = await Article.create({
      organization: orgB._id,
      author: orgBAdminUser._id,
      title: "Org B Secret Story",
      status: ARTICLE_STATUSES.DRAFT,
    });
    await CollectedNews.updateOne(
      { _id: cppItemId },
      { $set: { linkedArticle: orgBArticle._id } }
    );

    const isolatedSend = await journalistClient.post(
      `/api/collected-news/${cppItemId}/send-to-newsroom`,
      {}
    );
    assert.equal(isolatedSend.status, 201);
    assert.notEqual(isolatedSend.body.data.article._id, orgBArticle._id.toString());
    assert.equal(isolatedSend.body.data.article.status, ARTICLE_STATUSES.DRAFT);
  });

  await t.test("7. Priority 3 (Area 1): PATCH /api/news-sources/:id updates, conflicts, isolation & RBAC", async () => {
    const secondOrgASourceRes = await adminClient.post("/api/news-sources", {
      name: "Second OrgA Feed",
      sourceType: "rss",
      feedUrl: "https://adhoc-rss.pressora-test.org/rss.xml",
      autoFetchEnabled: true,
    });
    assert.equal(secondOrgASourceRes.status, 201);
    const secondSourceId = secondOrgASourceRes.body.data.source._id;

    // Journalist cannot PATCH -> 403
    const jPatch = await journalistClient.patch(
      `/api/news-sources/${secondSourceId}`,
      { name: "Unauthorized Rename" }
    );
    assert.equal(jPatch.status, 403);

    // Org B cannot PATCH Org A source -> 404
    const orgBPatch = await orgBClient.patch(
      `/api/news-sources/${secondSourceId}`,
      { name: "Cross Org Tamper" }
    );
    assert.equal(orgBPatch.status, 404);

    // Invalid ID -> 400
    const badIdPatch = await editorClient.patch(
      "/api/news-sources/invalid-mongo-id",
      { name: "Valid Name" }
    );
    assert.equal(badIdPatch.status, 400);

    // Invalid payload -> 400
    const badPayloadPatch = await editorClient.patch(
      `/api/news-sources/${secondSourceId}`,
      { name: "A", fetchIntervalMinutes: 1, websiteUrl: "ftp://invalid.test" }
    );
    assert.equal(badPayloadPatch.status, 400);

    // Duplicate feedUrl in same org -> 409
    const dupFeedPatch = await editorClient.patch(
      `/api/news-sources/${secondSourceId}`,
      { feedUrl: "https://civic-wire.pressora-test.org/rss.xml" }
    );
    assert.equal(dupFeedPatch.status, 409);

    // Authorized Editor updates fields & toggles isActive / autoFetchEnabled -> persisted
    const validPatch = await editorClient.patch(
      `/api/news-sources/${secondSourceId}`,
      {
        name: "Updated Regional Wire",
        category: "Business",
        language: "Gujarati",
        fetchIntervalMinutes: 45,
        autoFetchEnabled: false,
        isActive: false,
        location: { city: "Vadodara", state: "Gujarat", country: "India" },
      }
    );
    assert.equal(validPatch.status, 200);
    assert.equal(validPatch.body.data.source.name, "Updated Regional Wire");
    assert.equal(validPatch.body.data.source.autoFetchEnabled, false);
    assert.equal(validPatch.body.data.source.isActive, false);

    // Re-enable and verify persistence via GET
    const reEnable = await adminClient.patch(
      `/api/news-sources/${secondSourceId}`,
      { isActive: true, autoFetchEnabled: false }
    );
    assert.equal(reEnable.status, 200);

    const getPersisted = await journalistClient.get(
      `/api/news-sources/${secondSourceId}`
    );
    assert.equal(getPersisted.status, 200);
    assert.equal(getPersisted.body.data.source.name, "Updated Regional Wire");
    assert.equal(getPersisted.body.data.source.category, "Business");
    assert.equal(getPersisted.body.data.source.language, "Gujarati");
    assert.equal(getPersisted.body.data.source.isActive, true);
    assert.equal(getPersisted.body.data.source.location.city, "Vadodara");
  });

  await t.test("8. Priority 3 (Area 2): POST /api/news-import/rss RSS 2.0, Atom, edge errors, SSRF & isolation", async () => {
    // Valid RSS 2.0 import with language/category & attribution
    const rssOk = await journalistClient.post("/api/news-import/rss", {
      feedUrl: "https://adhoc-rss.pressora-test.org/rss.xml",
      sourceName: "Maritime Trade Wire",
      category: "Business",
      language: "Hindi",
      limit: 5,
    });
    assert.equal(rssOk.status, 201);
    assert.equal(rssOk.body.data.itemsImported, 1);

    const importedPort = await CollectedNews.findOne({
      organization: orgA._id,
      originalUrl: "https://adhoc-rss.pressora-test.org/stories/port-cargo",
    });
    assert.ok(importedPort);
    assert.equal(importedPort.sourceNameSnapshot, "Maritime Trade Wire");
    assert.equal(importedPort.language, "Hindi");
    assert.equal(importedPort.organization.toString(), orgA._id.toString());

    // Org B does NOT see Org A's imported item
    const orgBList = await orgBClient.get("/api/collected-news");
    assert.equal(orgBList.status, 200);
    assert.equal(
      orgBList.body.data.items.some((i) => i._id === importedPort._id.toString()),
      false
    );

    // Duplicate RSS re-import skips item cleanly
    const rssDup = await journalistClient.post("/api/news-import/rss", {
      feedUrl: "https://adhoc-rss.pressora-test.org/rss.xml",
    });
    assert.equal(rssDup.status, 201);
    assert.equal(rssDup.body.data.itemsImported, 0);
    assert.equal(rssDup.body.data.duplicatesSkipped, 1);

    // Valid Atom feed import via /api/news-import/rss (different guid/url or orgB so not duplicate)
    const atomOk = await orgBClient.post("/api/news-import/rss", {
      feedUrl: "https://adhoc-atom.pressora-test.org/atom.xml",
    });
    assert.equal(atomOk.status, 201);
    assert.equal(atomOk.body.data.itemsImported, 1);

    // Valid 302 redirect to safe public RSS feed (Org B deduplicates URL cleanly against its empty items)
    const redirectOk = await orgBClient.post("/api/news-import/rss", {
      feedUrl: "https://redirect-ok.pressora-test.org/feed",
    });
    assert.equal(redirectOk.status, 201);
    assert.equal(redirectOk.body.data.itemsImported, 1);

    // Zero-item valid RSS feed -> 201 with 0 imported
    const emptyItemsRes = await journalistClient.post("/api/news-import/rss", {
      feedUrl: "https://empty-items.pressora-test.org/rss.xml",
    });
    assert.equal(emptyItemsRes.status, 201);
    assert.equal(emptyItemsRes.body.data.itemsFound, 0);
    assert.equal(emptyItemsRes.body.data.itemsImported, 0);

    // Blank XML, malformed XML, unsupported HTML content-type, invalid URL, SSRF & SSRF redirect -> 400
    for (const badFeedUrl of [
      "https://blank-xml.pressora-test.org/rss.xml",
      "https://bad-xml.pressora-test.org/feed.xml",
      "https://html-not-rss.pressora-test.org/page",
      "not-a-valid-url",
      "http://127.0.0.1/feed.xml",
      "http://10.0.0.1/feed.xml",
      "https://redirect-ssrf.pressora-test.org/start",
    ]) {
      const failRes = await journalistClient.post("/api/news-import/rss", {
        feedUrl: badFeedUrl,
      });
      assert.equal(failRes.status, 400);
    }
  });

  await t.test("9. Priority 3 (Area 3): PATCH /api/collected-news/:id/review RBAC, audit & rejected Draft block", async () => {
    const item = await CollectedNews.findOne({ organization: orgA._id }).sort({
      createdAt: -1,
    });
    assert.ok(item);
    const itemId = item._id.toString();

    // Journalist cannot review -> 403
    const jReview = await journalistClient.patch(
      `/api/collected-news/${itemId}/review`,
      { verificationStatus: "verified" }
    );
    assert.equal(jReview.status, 403);

    // Invalid ID & invalid status -> 400
    const badId = await editorClient.patch(
      "/api/collected-news/invalid-id/review",
      { verificationStatus: "verified" }
    );
    assert.equal(badId.status, 400);

    const badStatus = await editorClient.patch(
      `/api/collected-news/${itemId}/review`,
      { verificationStatus: "published_auto" }
    );
    assert.equal(badStatus.status, 400);

    // Org B cross-org review -> 404
    const orgBReview = await orgBClient.patch(
      `/api/collected-news/${itemId}/review`,
      { verificationStatus: "verified" }
    );
    assert.equal(orgBReview.status, 404);

    // Editor verifies + marks reviewed_distinct + writes EditorialActivity
    const okVerify = await editorClient.patch(
      `/api/collected-news/${itemId}/review`,
      {
        verificationStatus: "verified",
        duplicateStatus: "reviewed_distinct",
        verificationNotes: "Corroborated by dispatch desk",
        category: "Environment",
      }
    );
    assert.equal(okVerify.status, 200);
    assert.equal(okVerify.body.data.item.verificationStatus, "verified");
    assert.equal(okVerify.body.data.item.duplicateStatus, "reviewed_distinct");
    assert.equal(okVerify.body.data.item.category, "Environment");

    const auditEntry = await EditorialActivity.findOne({
      organization: orgA._id,
      action: "collected_news.reviewed",
      "metadata.collectedNewsId": item._id,
    });
    assert.ok(auditEntry);

    // Editor marks separate collected item Rejected -> Send to AI Newsroom prohibited (400)
    const freshItem = await journalistClient.post("/api/news-import/manual", {
      headline: "Unverified Rumor Report Requiring Rejection",
      excerpt: "Sample rumor item for rejection test.",
    });
    assert.equal(freshItem.status, 201);
    const freshId = freshItem.body.data.item._id;

    const rejectRes = await adminClient.patch(
      `/api/collected-news/${freshId}/review`,
      { verificationStatus: "rejected", verificationNotes: "Insufficient evidence" }
    );
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.body.data.item.verificationStatus, "rejected");

    const sendRejected = await adminClient.post(
      `/api/collected-news/${freshId}/send-to-newsroom`,
      {}
    );
    assert.equal(sendRejected.status, 400);
  });

  await t.test("10. Priority 3 (Area 4): Scheduler stale lease recovery, concurrency, error unlock & timer lifecycle", async () => {
    // Prepare one isolated due source with autoFetchEnabled: true
    // Temporarily pause other autoFetch sources in DB so runDueRssFetchesOnce targets only our test sources cleanly
    await NewsSource.updateMany({}, { $set: { autoFetchEnabled: false } });

    const staleSrc = await NewsSource.create({
      organization: orgA._id,
      name: "Stale Lease Source",
      sourceType: "rss",
      feedUrl: "https://stale-lock-wire.pressora-test.org/rss.xml",
      autoFetchEnabled: true,
      isActive: true,
      nextFetchAt: new Date(Date.now() - 10000),
      isFetching: true,
      fetchLockUntil: new Date(Date.now() - 5000), // expired stale lease!
      fetchLockOwner: "crashed-worker-old",
      createdBy: adminUser._id,
    });

    // Active future lock is skipped
    const activeLockedSrc = await NewsSource.create({
      organization: orgA._id,
      name: "Active Locked Source",
      sourceType: "rss",
      feedUrl: "https://civic-wire.pressora-test.org/rss.xml?v=locked",
      normalizedFeedUrl: "https://civic-wire.pressora-test.org/rss.xml?v=locked",
      autoFetchEnabled: true,
      isActive: true,
      nextFetchAt: new Date(Date.now() - 10000),
      isFetching: true,
      fetchLockUntil: new Date(Date.now() + 60000),
      fetchLockOwner: "healthy-worker-2",
      createdBy: adminUser._id,
    });

    const recoveryRun = await runDueRssFetchesOnce({ maxBatch: 5, retryLimit: 0 });
    assert.equal(recoveryRun.processed, 1);
    assert.equal(recoveryRun.succeeded, 1);

    const reloadedStale = await NewsSource.findById(staleSrc._id);
    assert.equal(reloadedStale.isFetching, false);
    assert.equal(reloadedStale.fetchLockUntil, null);
    assert.equal(reloadedStale.fetchLockOwner, "");
    assert.equal(reloadedStale.successCount, 1);

    const reloadedLocked = await NewsSource.findById(activeLockedSrc._id);
    assert.equal(reloadedLocked.isFetching, true);
    assert.equal(reloadedLocked.fetchLockOwner, "healthy-worker-2");

    // Concurrent fetch attempts on same unlocked source: only 1 executes, 2nd receives 409
    await NewsSource.updateOne(
      { _id: staleSrc._id },
      { $set: { nextFetchAt: new Date(Date.now() - 1000) } }
    );
    const [concurrentA, concurrentB] = await Promise.allSettled([
      fetchNewsSourceNow({ sourceId: staleSrc._id, retryLimit: 0 }),
      fetchNewsSourceNow({ sourceId: staleSrc._id, retryLimit: 0 }),
    ]);
    const fulfilledCount = [concurrentA, concurrentB].filter(
      (r) => r.status === "fulfilled"
    ).length;
    const conflictCount = [concurrentA, concurrentB].filter(
      (r) => r.status === "rejected" && r.reason?.statusCode === 409
    ).length;
    assert.equal(fulfilledCount, 1);
    assert.equal(conflictCount, 1);

    // Failed fetch releases lease lock cleanly & records failure metrics
    const failingSrc = await NewsSource.create({
      organization: orgA._id,
      name: "Failing Lock Source",
      sourceType: "rss",
      feedUrl: "https://always-fail-lock.pressora-test.org/rss.xml",
      autoFetchEnabled: false,
      isActive: true,
      createdBy: adminUser._id,
    });

    await assert.rejects(
      fetchNewsSourceNow({ sourceId: failingSrc._id, retryLimit: 0 }),
      (err) => err?.statusCode === 500
    );
    const reloadedFail = await NewsSource.findById(failingSrc._id);
    assert.equal(reloadedFail.isFetching, false);
    assert.equal(reloadedFail.fetchLockUntil, null);
    assert.equal(reloadedFail.failureCount, 1);
    assert.equal(reloadedFail.consecutiveFailures, 1);

    // Scheduler start/stop lifecycle does not create duplicate timers
    try {
      env.isTest = false;
      env.rss.schedulerEnabled = true;
      env.rss.pollIntervalMs = 60000;
      const t1 = startRssScheduler();
      const t2 = startRssScheduler();
      assert.ok(t1);
      assert.strictEqual(t1, t2);
      stopRssScheduler();
    } finally {
      stopRssScheduler();
      env.isTest = prevIsTest;
      env.rss.schedulerEnabled = prevSchedulerEnabled;
      env.rss.pollIntervalMs = prevPollInterval;
    }
  });

  await t.test("11. Priority 3 (Area 5): RSS feed byte limit boundary & streaming overflow cancellation", async () => {
    // 1. Feed below limit -> accepted
    const belowRes = await journalistClient.post("/api/news-import/rss", {
      feedUrl: "https://adhoc-rss.pressora-test.org/rss.xml",
    });
    assert.equal(belowRes.status, 201);

    // 2. Feed exactly at configured maxFeedBytes (1,048,576 bytes) -> accepted
    const exactRes = await journalistClient.post("/api/news-import/rss", {
      feedUrl: "https://exact-limit.pressora-test.org/rss.xml",
    });
    assert.equal(exactRes.status, 201);
    assert.equal(exactRes.body.data.itemsImported, 1);

    // 3. Feed 1 byte over limit (1,048,577 bytes) -> rejected with 400
    const overOneRes = await journalistClient.post("/api/news-import/rss", {
      feedUrl: "https://one-byte-over.pressora-test.org/rss.xml",
    });
    assert.equal(overOneRes.status, 400);
    assert.match(overOneRes.body.message, /maximum fetch size/i);

    // 4. Streaming oversized payload -> cancels stream early before consuming full 5 chunks (2MB)
    const streamOverRes = await journalistClient.post("/api/news-import/rss", {
      feedUrl: "https://over-limit-stream.pressora-test.org/rss.xml",
    });
    assert.equal(streamOverRes.status, 400);
    assert.equal(oversizedStreamCancelled, true);
    assert.ok(oversizedChunksRead <= 4);
  });

  await t.test("12. Priority 3 (Area 6): RSS timeout HTTP 504, lease release, zero partial records & clean error JSON", async () => {
    const fastSrc = await adminClient.post("/api/news-sources", {
      name: "Fast Timeout Check",
      sourceType: "rss",
      feedUrl: "https://fast-before-timeout.pressora-test.org/rss.xml",
      autoFetchEnabled: false,
    });
    assert.equal(fastSrc.status, 201);

    const slowSrc = await adminClient.post("/api/news-sources", {
      name: "Slow Timeout Source",
      sourceType: "rss",
      feedUrl: "https://slow-timeout.pressora-test.org/rss.xml",
      autoFetchEnabled: false,
    });
    assert.equal(slowSrc.status, 201);
    const slowSrcId = slowSrc.body.data.source._id;

    try {
      env.rss.fetchTimeoutMs = 120;
      const fastFetch = await adminClient.post(
        `/api/news-sources/${fastSrc.body.data.source._id}/fetch`
      );
      assert.equal(fastFetch.status, 200);
      assert.equal(fastFetch.body.data.itemsImported, 1);

      env.rss.fetchTimeoutMs = 45;
      env.isDevelopment = false;
      const slowFetch = await adminClient.post(
        `/api/news-sources/${slowSrcId}/fetch`
      );
      assert.equal(slowFetch.status, 504);
      assert.equal(slowFetch.body.success, false);
      assert.equal(slowFetch.body.statusCode, 504);
      assert.equal(slowFetch.body.message, "Fetching source URL timed out.");
      assert.equal(slowFetch.body.stack, undefined);

      // Lease lock released & zero misleading collected items created
      const slowSourceDoc = await NewsSource.findById(slowSrcId);
      assert.equal(slowSourceDoc.isFetching, false);
      assert.equal(slowSourceDoc.fetchLockUntil, null);

      const partialItems = await CollectedNews.countDocuments({
        organization: orgA._id,
        source: slowSrcId,
      });
      assert.equal(partialItems, 0);

      const failLog = await NewsFetchHistory.findOne({
        organization: orgA._id,
        source: slowSrcId,
        status: "failed",
      });
      assert.ok(failLog);
      assert.match(failLog.errorMessage, /timed out/i);
    } finally {
      env.rss.fetchTimeoutMs = prevRssTimeout;
      env.isDevelopment = prevIsDevelopment;
    }
  });

  await t.test("13. Priority 3 (Area 7): newsIngestionRateLimiter 429 enforcement, headers & auth/RBAC isolation", async () => {
    // Create an isolated dedicated user for rate-limit testing so prior subtests are unaffected
    const rlUser = await User.create({
      fullName: "Phase9 RateLimit Editor",
      email: "p9ratelimit@pressora.test",
      passwordHash: password,
      role: USER_ROLES.EDITOR,
      isEmailVerified: true,
      isActive: true,
    });
    await OrganizationMembership.create({
      user: rlUser._id,
      organization: orgA._id,
      role: USER_ROLES.EDITOR,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    });

    const rlClient = createClient(baseUrl);
    await rlClient.get("/api/auth/csrf-token");
    const rlLogin = await rlClient.post("/api/auth/login", {
      email: "p9ratelimit@pressora.test",
      password,
    });
    assert.equal(rlLogin.status, 200);

    try {
      env.rss.importRateLimitMax = 2;

      // Unauthenticated request still fails with 401 before rate limiter
      const anonClient = createClient(baseUrl);
      await anonClient.get("/api/auth/csrf-token");
      const unauthTest = await anonClient.post(
        `/api/news-sources/${rssSourceId}/test`
      );
      assert.equal(unauthTest.status, 401);

      // Journalist lacks SOURCES_FETCH -> fails with 403 before consuming limiter
      const jDenied = await journalistClient.post(
        `/api/news-sources/${rssSourceId}/test`
      );
      assert.equal(jDenied.status, 403);

      // 1st and 2nd authorized requests succeed with RateLimit-* headers
      const req1 = await rlClient.post(`/api/news-sources/${rssSourceId}/test`);
      assert.equal(req1.status, 200);
      assert.equal(req1.headers.get("ratelimit-limit"), "2");
      assert.equal(req1.headers.get("ratelimit-remaining"), "1");

      const req2 = await rlClient.post(`/api/news-sources/${rssSourceId}/test`);
      assert.equal(req2.status, 200);
      assert.equal(req2.headers.get("ratelimit-remaining"), "0");

      // 3rd request exceeds configured limit -> 429 with standardized PRESSORA error format
      const req3 = await rlClient.post(`/api/news-sources/${rssSourceId}/test`);
      assert.equal(req3.status, 429);
      assert.equal(req3.body.success, false);
      assert.equal(req3.body.statusCode, 429);
      assert.match(req3.body.message, /rate limit reached/i);
    } finally {
      env.rss.importRateLimitMax = prevRssRateLimit;
    }
  });
});
