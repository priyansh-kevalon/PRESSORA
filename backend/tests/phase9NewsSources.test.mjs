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
import { runDueRssFetchesOnce } from "../src/services/news/rssSchedulerService.js";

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
    return { status: res.status, body: json };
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

  await mongoose.connect(TEST_MONGODB_URI);

  let server = null;
  t.after(async () => {
    env.ai.provider = prevAiProvider;
    env.ai.apiKey = prevAiApiKey;
    env.ai.model = prevAiModel;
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

  setUrlFetcherMocksForTesting({
    dnsLookupFn: async (hostname) => {
      if (hostname === "evil-rebind.pressora-test.org") {
        return [{ address: "10.0.0.15", family: 4 }];
      }
      return [{ address: "93.184.216.34", family: 4 }];
    },
    fetchFn: async (url) => {
      if (url.includes("civic-wire.pressora-test.org/rss.xml")) {
        return new Response(SAMPLE_RSS_XML, {
          status: 200,
          headers: { "content-type": "application/rss+xml; charset=utf-8" },
        });
      }
      if (url.includes("atom-gov.pressora-test.org/atom.xml")) {
        return new Response(SAMPLE_ATOM_XML, {
          status: 200,
          headers: { "content-type": "application/atom+xml; charset=utf-8" },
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
    const firstDraftId = firstSend.body.data.article._id;

    const secondSend = await journalistClient.post(
      `/api/collected-news/${cppItemId}/send-to-newsroom`,
      {}
    );
    assert.equal(secondSend.status, 200);
    assert.equal(secondSend.body.data.reusedExistingDraft, true);
    assert.equal(secondSend.body.data.article._id, firstDraftId);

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
        language: "English",
        forceNewDraft: true,
      }
    );
    assert.equal(forcedDraft.status, 201);
    assert.equal(forcedDraft.body.data.reusedExistingDraft, false);
    assert.notEqual(forcedDraft.body.data.article._id, firstDraftId);
    assert.equal(forcedDraft.body.data.article.title, "C++ 2026 Editorial Brief");
    assert.equal(forcedDraft.body.data.article.section, "Engineering");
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
});
