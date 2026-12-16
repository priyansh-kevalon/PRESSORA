import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import env from "../src/config/env.js";
import User, { USER_ROLES } from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../src/models/OrganizationMembership.js";
import NewsSource, {
  SCRAPE_MODES,
  SOURCE_FETCH_STATUSES,
} from "../src/models/NewsSource.js";
import CollectedNews from "../src/models/CollectedNews.js";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import AiGenerationHistory from "../src/models/AiGenerationHistory.js";
import EditorialActivity from "../src/models/EditorialActivity.js";
import NewsFetchHistory from "../src/models/NewsFetchHistory.js";
import { setAiProviderTransportForTesting } from "../src/services/ai/aiProvider.js";
import { setUrlFetcherMocksForTesting } from "../src/services/ai/urlFetcher.js";
import { computeCanonicalNewsHash } from "../src/services/news/rssParserService.js";
import {
  acquireWebsiteScrapeLease,
  processClaimedWebsiteScrapeSource,
  renewWebsiteScrapeLease,
  resolveRuntimeScrapeDraftAuthor,
  releaseWebsiteScrapeLease,
  runWebsiteScrapeForSource,
} from "../src/services/news/websiteScrapeCollectionService.js";
import { clearRobotsTxtCacheForTesting } from "../src/services/scraper/robotsTxtService.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_batch3c1_runtime_test";

const ORIGIN = "https://runtime.pressora-test.org";

const makeArticleHtml = (headline, body) => `<!doctype html>
<html lang="en">
<head>
  <title>${headline} | Runtime Herald</title>
  <meta name="description" content="${headline}: verified municipal briefing." />
  <meta name="author" content="Municipal Desk" />
  <meta property="article:published_time" content="2026-12-15T09:30:00Z" />
</head>
<body>
  <article>
    <h1>${headline}</h1>
    <p>${body}</p>
    <p>Regional officials confirmed the published schedule after reviewing the underlying municipal records and public notices.</p>
  </article>
</body>
</html>`;

const DEFAULT_ARTICLE_HTML = makeArticleHtml(
  "Council Approves River Transit Expansion",
  "Municipal transport planners confirmed today that river transit expansion will add three battery powered ferry terminals before the next monsoon season."
);

const makeHomepage = (paths) => `<!doctype html>
<html lang="en">
<head><title>Runtime Herald</title></head>
<body>
  <main>
    ${paths
      .map(
        (path, index) => `
    <article>
      <h2><a href="${path}">Runtime Story ${index + 1}</a></h2>
      <p>Summary for runtime story ${index + 1}.</p>
    </article>`
      )
      .join("")}
    <a href="https://external.pressora-test.org/news/off-origin-story">Off Origin Story</a>
    <a href="http://127.0.0.1:8080/internal-story">Private Story</a>
  </main>
</body>
</html>`;

const rssSnapshot = (doc) => ({
  autoFetchEnabled: doc.autoFetchEnabled,
  fetchIntervalMinutes: doc.fetchIntervalMinutes,
  lastFetchAt: doc.lastFetchAt?.toISOString?.() || null,
  nextFetchAt: doc.nextFetchAt?.toISOString?.() || null,
  lastFetchStatus: doc.lastFetchStatus,
  lastError: doc.lastError,
  consecutiveFailures: doc.consecutiveFailures,
  successCount: doc.successCount,
  failureCount: doc.failureCount,
  totalCollectedCount: doc.totalCollectedCount,
  isFetching: doc.isFetching,
  fetchLockUntil: doc.fetchLockUntil?.toISOString?.() || null,
  fetchLockOwner: doc.fetchLockOwner,
});

test("PRESSORA Batch 3C.1 – Website Scraping Runtime Core", async (t) => {
  await mongoose.connect(TEST_MONGODB_URI);
  await CollectedNews.syncIndexes();
  await NewsSource.syncIndexes();

  const prevEnv = {
    isTest: env.isTest,
    isDevelopment: env.isDevelopment,
    schedulerEnabled: env.rss.schedulerEnabled,
    ai: { ...env.ai },
  };
  env.isTest = true;
  env.isDevelopment = false;
  env.rss.schedulerEnabled = false;
  env.ai.provider = "gemini";
  env.ai.apiKey = "test-batch3c1-key";
  env.ai.model = "gemini-3.5-flash-lite";
  env.ai.maxRetries = 0;
  env.ai.rateLimitMax = 200;

  t.after(async () => {
    Object.assign(env.ai, prevEnv.ai);
    env.isTest = prevEnv.isTest;
    env.isDevelopment = prevEnv.isDevelopment;
    env.rss.schedulerEnabled = prevEnv.schedulerEnabled;
    setAiProviderTransportForTesting(null);
    setUrlFetcherMocksForTesting({});
    clearRobotsTxtCacheForTesting();
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.dropDatabase().catch(() => {});
      await mongoose.disconnect();
    }
  });

  const resetDb = async () => {
    await Promise.all([
      User.deleteMany({}),
      Organization.deleteMany({}),
      OrganizationMembership.deleteMany({}),
      NewsSource.deleteMany({}),
      CollectedNews.deleteMany({}),
      Article.deleteMany({}),
      AiGenerationHistory.deleteMany({}),
      EditorialActivity.deleteMany({}),
      NewsFetchHistory.deleteMany({}),
    ]);
    clearRobotsTxtCacheForTesting();
    setAiProviderTransportForTesting(null);
    setUrlFetcherMocksForTesting({});
  };

  let uid = 0;
  const nextId = () => `${Date.now()}-${process.pid}-${uid++}`;

  const createFixture = async ({
    authorRole = USER_ROLES.EDITOR,
    membershipStatus = MEMBERSHIP_STATUSES.ACTIVE,
    authorIsActive = true,
    sourceOverrides = {},
  } = {}) => {
    const id = nextId();
    const author = await User.create({
      fullName: "Runtime Designated Author",
      email: `runtime-author-${id}@pressora.test`,
      passwordHash: "hashed-password",
      role: authorRole,
      isActive: authorIsActive,
      isEmailVerified: true,
    });
    const organization = await Organization.create({
      name: `Runtime Org ${id}`,
      slug: `runtime-org-${id}`,
      owner: author._id,
    });
    await OrganizationMembership.create({
      organization: organization._id,
      user: author._id,
      role: authorRole,
      status: membershipStatus,
    });

    const source = await NewsSource.create({
      organization: organization._id,
      name: `Runtime Source ${id}`,
      sourceType: "trusted_website",
      websiteUrl: ORIGIN,
      scrapingEnabled: true,
      scrapeMode: SCRAPE_MODES.WEBSITE_DISCOVERY,
      scrapeUseSitemap: false,
      scrapeUseHomepage: true,
      scrapeMaxPagesPerRun: 1,
      scrapeMaxArticleCandidatesPerRun: 5,
      scrapeDraftAuthor: author._id,
      scrapeIntervalMinutes: 30,
      scrapeBackoffBaseMinutes: 2,
      scrapeBackoffMaxMinutes: 4,
      createdBy: author._id,
      ...sourceOverrides,
    });

    return { author, organization, source };
  };

  let aiCalls = 0;
  const installAiMock = ({
    headline = "Council Approves River Transit Expansion",
    fail = false,
    waitFor = null,
  } = {}) => {
    aiCalls = 0;
    setAiProviderTransportForTesting(async ({ cfg }) => {
      aiCalls += 1;
      if (waitFor) await waitFor;
      if (fail) throw new Error("Simulated AI provider outage");
      return {
        provider: cfg.provider || "gemini",
        model: cfg.model || "gemini-3.5-flash-lite",
        usage: { promptTokens: 120, completionTokens: 80, totalTokens: 200 },
        rawContent: JSON.stringify({
          headline,
          alternativeHeadlines: [`${headline} – Municipal Report`],
          summary: "Municipal transport planners confirmed a bounded infrastructure schedule.",
          content:
            "Municipal transport planners confirmed today that river transit expansion will add three battery powered ferry terminals before the next monsoon season.\n\nRegional officials confirmed the published schedule after reviewing the underlying municipal records and public notices.",
          suggestedCategory: "Local",
          suggestedKeywords: ["transit", "municipal", "river", "ferry"],
          seoTitle: `${headline} | Runtime Herald`,
          seoDescription: "Verified municipal transit expansion briefing for regional readers.",
          focusKeyword: "river transit expansion",
          suppliedFacts: [
            "Three battery powered ferry terminals are planned before the next monsoon season.",
            "Regional officials confirmed the published schedule after reviewing municipal records.",
          ],
          missingInformation: ["Final project budget was not disclosed."],
          unverifiedClaims: ["Construction timing depends on seasonal weather windows."],
          sourceAttribution: "Runtime Herald Municipal Desk",
        }),
      };
    });
  };

  const installFetchMock = ({
    robots = "User-agent: *\nAllow: /\n",
    robotsStatus = 200,
    homepage = null,
    pages = {},
    redirects = {},
    fetchCalls = [],
  } = {}) => {
    clearRobotsTxtCacheForTesting();
    setUrlFetcherMocksForTesting({
      dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
      fetchFn: async (url) => {
        fetchCalls.push(url);
        if (url === `${ORIGIN}/robots.txt`) {
          return new Response(robots, {
            status: robotsStatus,
            headers: { "content-type": "text/plain" },
          });
        }
        if (url === `${ORIGIN}/`) {
          return new Response(homepage || makeHomepage([`${ORIGIN}/news/alpha`]), {
            status: 200,
            headers: { "content-type": "text/html; charset=utf-8" },
          });
        }
        if (redirects[url]) {
          return new Response("", {
            status: 302,
            headers: { location: redirects[url] },
          });
        }
        if (Object.prototype.hasOwnProperty.call(pages, url)) {
          const page = pages[url];
          if (typeof page === "number") {
            return new Response("Not Found", {
              status: page,
              headers: { "content-type": "text/plain" },
            });
          }
          return new Response(page || DEFAULT_ARTICLE_HTML, {
            status: 200,
            headers: { "content-type": "text/html; charset=utf-8" },
          });
        }
        if (url === `${ORIGIN}/news/alpha`) {
          return new Response(DEFAULT_ARTICLE_HTML, {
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
    return fetchCalls;
  };

  await t.test("1. successful discovery-to-Draft flow, attribution and RSS isolation", async () => {
    await resetDb();
    const { author, organization, source } = await createFixture({
      sourceOverrides: { consecutiveScrapeFailures: 2 },
    });
    const rssBefore = rssSnapshot(
      await NewsSource.findById(source._id).lean()
    );
    const fetchCalls = installFetchMock({
      homepage: makeHomepage([`${ORIGIN}/news/alpha`]),
      pages: { [`${ORIGIN}/news/alpha`]: DEFAULT_ARTICLE_HTML },
    });
    installAiMock();

    const result = await runWebsiteScrapeForSource({
      sourceId: source._id,
      organizationId: organization._id,
      leaseMs: 10000,
      heartbeatMs: 15000,
    });

    assert.equal(result.claimed, true);
    assert.equal(result.status, SOURCE_FETCH_STATUSES.SUCCESS);
    assert.equal(result.created, 1);
    assert.equal(result.failed, 0);
    assert.ok(fetchCalls.includes(`${ORIGIN}/robots.txt`));
    assert.ok(fetchCalls.includes(`${ORIGIN}/`));
    assert.ok(fetchCalls.includes(`${ORIGIN}/news/alpha`));
    assert.ok(!fetchCalls.some((url) => url.includes("external.pressora-test.org")));
    assert.ok(!fetchCalls.some((url) => url.includes("127.0.0.1")));
    assert.ok(!fetchCalls.some((url) => url.includes("sitemap.xml")));

    const article = await Article.findOne({ organization: organization._id });
    assert.ok(article);
    assert.equal(article.status, ARTICLE_STATUSES.DRAFT);
    assert.equal(article.workflowVersion, 0);
    assert.equal(article.aiMetadata.requiresHumanVerification, true);
    assert.equal(article.submittedBy, null);
    assert.equal(article.submittedAt, null);
    assert.equal(article.submissionCount, 0);
    assert.equal(article.author.toString(), author._id.toString());

    const collected = await CollectedNews.findOne({ organization: organization._id });
    assert.ok(collected);
    assert.equal(collected.createdBy.toString(), author._id.toString());
    assert.equal(collected.linkedArticle.toString(), article._id.toString());

    const activity = await EditorialActivity.findOne({
      organization: organization._id,
      article: article._id,
    });
    assert.ok(activity);
    assert.equal(activity.actor.toString(), author._id.toString());
    assert.equal(activity.toStatus, ARTICLE_STATUSES.DRAFT);

    const refreshed = await NewsSource.findById(source._id).lean();
    assert.equal(refreshed.consecutiveScrapeFailures, 0);
    assert.equal(refreshed.scrapeBackoffUntil, null);
    assert.equal(refreshed.lastScrapeStatus, SOURCE_FETCH_STATUSES.SUCCESS);
    assert.equal(refreshed.isScraping, false);
    assert.deepEqual(rssSnapshot(refreshed), rssBefore);
  });

  await t.test("2. invalid designated author creates no records", async () => {
    await resetDb();
    const { author, organization, source } = await createFixture();
    await User.updateOne({ _id: author._id }, { $set: { isActive: false } });

    await assert.rejects(
      resolveRuntimeScrapeDraftAuthor({
        organizationId: organization._id,
        authorId: author._id,
      }),
      (err) => err?.statusCode === 400 && /not active/i.test(err.message)
    );

    const fetchCalls = installFetchMock();
    installAiMock();

    const result = await runWebsiteScrapeForSource({
      sourceId: source._id,
      organizationId: organization._id,
      leaseMs: 10000,
    });

    assert.equal(result.claimed, true);
    assert.equal(result.status, SOURCE_FETCH_STATUSES.FAILED);
    assert.equal(fetchCalls.length, 0);
    assert.equal(aiCalls, 0);
    assert.equal(await Article.countDocuments({ organization: organization._id }), 0);
    assert.equal(await CollectedNews.countDocuments({ organization: organization._id }), 0);
    assert.equal(
      await EditorialActivity.countDocuments({ organization: organization._id }),
      0
    );
  });

  await t.test("3. inactive, wrong-role and cross-org authors are rejected", async () => {
    await resetDb();
    const { author, organization } = await createFixture();

    await assert.rejects(
      resolveRuntimeScrapeDraftAuthor({
        organizationId: organization._id,
        authorId: new mongoose.Types.ObjectId(),
      }),
      (err) => /not found/i.test(err?.message || "")
    );

    const journalist = await User.create({
      fullName: "Runtime Journalist",
      email: `runtime-journalist-${nextId()}@pressora.test`,
      passwordHash: "hashed-password",
      role: USER_ROLES.JOURNALIST,
      isEmailVerified: true,
    });
    await OrganizationMembership.create({
      organization: organization._id,
      user: journalist._id,
      role: USER_ROLES.JOURNALIST,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    });
    await assert.rejects(
      resolveRuntimeScrapeDraftAuthor({
        organizationId: organization._id,
        authorId: journalist._id,
      }),
      (err) => /Admin or Editor/i.test(err?.message || "")
    );

    const outsider = await User.create({
      fullName: "Runtime Outsider",
      email: `runtime-outsider-${nextId()}@pressora.test`,
      passwordHash: "hashed-password",
      role: USER_ROLES.ADMIN,
      isEmailVerified: true,
    });
    await assert.rejects(
      resolveRuntimeScrapeDraftAuthor({
        organizationId: organization._id,
        authorId: outsider._id,
      }),
      (err) => /member of this organization/i.test(err?.message || "")
    );

    assert.ok(author);
  });

  await t.test("4. unsafe stored URL is rejected before any fetch", async () => {
    await resetDb();
    const { organization, source } = await createFixture({
      sourceOverrides: { websiteUrl: "http://127.0.0.1:8080/internal" },
    });
    const fetchCalls = installFetchMock();
    installAiMock();

    const result = await runWebsiteScrapeForSource({
      sourceId: source._id,
      organizationId: organization._id,
      leaseMs: 10000,
    });

    assert.equal(result.status, SOURCE_FETCH_STATUSES.FAILED);
    assert.equal(fetchCalls.length, 0);
    assert.equal(await Article.countDocuments({ organization: organization._id }), 0);
    assert.equal(await CollectedNews.countDocuments({ organization: organization._id }), 0);
  });

  await t.test("5. robots denial stops discovery", async () => {
    await resetDb();
    const { organization, source } = await createFixture();
    const fetchCalls = installFetchMock({ robotsStatus: 403, robots: "Forbidden" });
    installAiMock();

    const result = await runWebsiteScrapeForSource({
      sourceId: source._id,
      organizationId: organization._id,
      leaseMs: 10000,
    });

    assert.equal(result.status, SOURCE_FETCH_STATUSES.FAILED);
    assert.deepEqual(fetchCalls, [`${ORIGIN}/robots.txt`]);
    assert.equal(aiCalls, 0);
    assert.equal(await Article.countDocuments({ organization: organization._id }), 0);
  });

  await t.test("6. off-origin candidate redirect is rejected", async () => {
    await resetDb();
    const { organization, source } = await createFixture();
    const fetchCalls = installFetchMock({
      homepage: makeHomepage([`${ORIGIN}/news/redirect`]),
      redirects: {
        [`${ORIGIN}/news/redirect`]: "https://external.pressora-test.org/secret",
      },
    });
    installAiMock();

    const result = await runWebsiteScrapeForSource({
      sourceId: source._id,
      organizationId: organization._id,
      leaseMs: 10000,
    });

    assert.equal(result.status, SOURCE_FETCH_STATUSES.FAILED);
    assert.equal(result.failed, 1);
    assert.ok(fetchCalls.includes(`${ORIGIN}/news/redirect`));
    assert.ok(!fetchCalls.some((url) => url.includes("external.pressora-test.org/secret")));
    assert.equal(aiCalls, 0);
    assert.equal(await Article.countDocuments({ organization: organization._id }), 0);
  });

  await t.test("7. existing collected URL is skipped without a new Article", async () => {
    await resetDb();
    const { author, organization, source } = await createFixture();
    const existingUrl = `${ORIGIN}/news/alpha`;
    await CollectedNews.create({
      organization: organization._id,
      headline: "Previously Collected Runtime Story",
      originalUrl: existingUrl,
      canonicalUrlHash: computeCanonicalNewsHash({ originalUrl: existingUrl }),
      createdBy: author._id,
    });

    installFetchMock({ homepage: makeHomepage([existingUrl]) });
    installAiMock();

    const result = await runWebsiteScrapeForSource({
      sourceId: source._id,
      organizationId: organization._id,
      leaseMs: 10000,
    });

    assert.equal(result.status, SOURCE_FETCH_STATUSES.SUCCESS);
    assert.equal(result.created, 0);
    assert.equal(aiCalls, 0);
    assert.equal(await CollectedNews.countDocuments({ organization: organization._id }), 1);
    assert.equal(await Article.countDocuments({ organization: organization._id }), 0);
  });

  await t.test("8. duplicate-key race resolves to the existing Draft safely", async () => {
    await resetDb();
    const { author, organization, source } = await createFixture();
    const candidateUrl = `${ORIGIN}/news/alpha`;
    installFetchMock({ homepage: makeHomepage([candidateUrl]) });
    installAiMock();

    const originalCollectedCreate = CollectedNews.create;
    let injectedRace = false;
    CollectedNews.create = async (...args) => {
      if (!injectedRace) {
        injectedRace = true;
        const existingArticleId = new mongoose.Types.ObjectId();
        await originalCollectedCreate.call(CollectedNews, [
          {
            organization: organization._id,
            headline: "Existing Race Story",
            originalUrl: candidateUrl,
            canonicalUrlHash: computeCanonicalNewsHash({ originalUrl: candidateUrl }),
            linkedArticle: existingArticleId,
            createdBy: author._id,
          },
        ]);
        await Article.create([
          {
            _id: existingArticleId,
            organization: organization._id,
            author: author._id,
            title: "Existing Race Story",
            status: ARTICLE_STATUSES.DRAFT,
            workflowVersion: 0,
          },
        ]);
        const raceError = new Error("Simulated canonical URL duplicate-key race");
        raceError.code = 11000;
        throw raceError;
      }
      return originalCollectedCreate.apply(CollectedNews, args);
    };

    try {
      const result = await runWebsiteScrapeForSource({
        sourceId: source._id,
        organizationId: organization._id,
        leaseMs: 10000,
      });
      assert.equal(
        result.status,
        SOURCE_FETCH_STATUSES.SUCCESS,
        JSON.stringify(result.errors)
      );
      assert.equal(result.duplicates, 1);
      assert.equal(result.reused, 1);
      assert.equal(result.created, 0);
      assert.equal(await CollectedNews.countDocuments({ organization: organization._id }), 1);
      assert.equal(await Article.countDocuments({ organization: organization._id }), 1);
    } finally {
      CollectedNews.create = originalCollectedCreate;
    }
  });

  await t.test("9. Article write failure compensates CollectedNews", async () => {
    await resetDb();
    const { organization, source } = await createFixture();
    installFetchMock({ homepage: makeHomepage([`${ORIGIN}/news/alpha`]) });
    installAiMock();

    const originalArticleCreate = Article.create;
    let failOnce = true;
    Article.create = async (...args) => {
      if (failOnce) {
        failOnce = false;
        throw new Error("Simulated Article persistence failure");
      }
      return originalArticleCreate.apply(Article, args);
    };

    try {
      const result = await runWebsiteScrapeForSource({
        sourceId: source._id,
        organizationId: organization._id,
        leaseMs: 10000,
      });
      assert.equal(result.status, SOURCE_FETCH_STATUSES.FAILED);
      assert.equal(result.failed, 1);
      assert.equal(await CollectedNews.countDocuments({ organization: organization._id }), 0);
      assert.equal(await Article.countDocuments({ organization: organization._id }), 0);
    } finally {
      Article.create = originalArticleCreate;
    }
  });

  await t.test("10. partial success uses bounded retry, total failure increments backoff", async () => {
    await resetDb();
    const { organization, source } = await createFixture({
      sourceOverrides: { consecutiveScrapeFailures: 1 },
    });
    const alpha = `${ORIGIN}/news/alpha`;
    const broken = `${ORIGIN}/news/broken`;
    const fetchCalls = installFetchMock({
      robots: "User-agent: *\nAllow: /\nCrawl-delay: 0.25\n",
      homepage: makeHomepage([alpha, broken]),
      pages: {
        [alpha]: DEFAULT_ARTICLE_HTML,
        [broken]: 503,
      },
    });
    installAiMock();

    const startedAt = Date.now();
    const partial = await runWebsiteScrapeForSource({
      sourceId: source._id,
      organizationId: organization._id,
      leaseMs: 10000,
    });
    const elapsed = Date.now() - startedAt;

    assert.equal(partial.status, SOURCE_FETCH_STATUSES.PARTIAL);
    assert.equal(partial.created, 1);
    assert.equal(partial.failed, 1);
    assert.ok(elapsed >= 240, `crawl-delay pacing was not applied (${elapsed}ms)`);
    assert.ok(fetchCalls.indexOf(alpha) < fetchCalls.indexOf(broken));

    const partialDoc = await NewsSource.findById(source._id).lean();
    assert.equal(partialDoc.lastScrapeStatus, SOURCE_FETCH_STATUSES.PARTIAL);
    assert.equal(partialDoc.consecutiveScrapeFailures, 1);
    assert.ok(partialDoc.scrapeBackoffUntil instanceof Date);
    assert.equal(
      partialDoc.scrapeBackoffUntil.getTime() - partialDoc.lastScrapeAt.getTime(),
      2 * 60 * 1000
    );
    assert.equal(
      partialDoc.nextScrapeAt.getTime(),
      partialDoc.scrapeBackoffUntil.getTime()
    );

    await resetDb();
    const totalFixture = await createFixture();
    installFetchMock({
      homepage: makeHomepage([alpha, broken]),
      pages: { [alpha]: 503, [broken]: 503 },
    });
    installAiMock();

    const total = await runWebsiteScrapeForSource({
      sourceId: totalFixture.source._id,
      organizationId: totalFixture.organization._id,
      leaseMs: 10000,
    });
    assert.equal(total.status, SOURCE_FETCH_STATUSES.FAILED);
    assert.equal(total.created, 0);
    assert.equal(total.failed, 2);

    const totalDoc = await NewsSource.findById(totalFixture.source._id).lean();
    assert.equal(totalDoc.consecutiveScrapeFailures, 1);
    assert.equal(
      totalDoc.scrapeBackoffUntil.getTime() - totalDoc.lastScrapeAt.getTime(),
      2 * 60 * 1000
    );
    assert.equal(
      totalDoc.nextScrapeAt.getTime(),
      totalDoc.scrapeBackoffUntil.getTime()
    );
  });

  await t.test("11. exponential backoff is capped by configured maximum", async () => {
    await resetDb();
    const { organization, source } = await createFixture();
    installFetchMock({ homepage: makeHomepage([`${ORIGIN}/news/alpha`]) });
    installAiMock({ fail: true });

    const expectedMinutes = [2, 4, 4];
    let claimNow = new Date();

    for (let index = 0; index < expectedMinutes.length; index += 1) {
      const result = await runWebsiteScrapeForSource({
        sourceId: source._id,
        organizationId: organization._id,
        now: claimNow,
        leaseMs: 10000,
      });
      assert.equal(result.status, SOURCE_FETCH_STATUSES.FAILED);

      const refreshed = await NewsSource.findById(source._id).lean();
      assert.equal(refreshed.consecutiveScrapeFailures, index + 1);
      assert.equal(
        refreshed.scrapeBackoffUntil.getTime() - refreshed.lastScrapeAt.getTime(),
        expectedMinutes[index] * 60 * 1000
      );
      assert.equal(
        refreshed.nextScrapeAt.getTime(),
        refreshed.scrapeBackoffUntil.getTime()
      );
      claimNow = new Date(refreshed.scrapeBackoffUntil.getTime() + 1000);
    }
  });

  await t.test("12. lease claim is atomic under contention", async () => {
    await resetDb();
    const { organization, source } = await createFixture();
    installFetchMock({ homepage: makeHomepage([`${ORIGIN}/news/alpha`]) });
    installAiMock();

    const [a, b] = await Promise.all([
      acquireWebsiteScrapeLease({
        sourceId: source._id,
        organizationId: organization._id,
        lockOwner: "owner-a",
        leaseMs: 10000,
      }),
      acquireWebsiteScrapeLease({
        sourceId: source._id,
        organizationId: organization._id,
        lockOwner: "owner-b",
        leaseMs: 10000,
      }),
    ]);

    const claimed = [a, b].filter((entry) => entry.claimed);
    assert.equal(claimed.length, 1);
    assert.equal(claimed[0].lockOwner, a.claimed ? "owner-a" : "owner-b");

    const released = await releaseWebsiteScrapeLease({
      sourceId: source._id,
      organizationId: organization._id,
      lockOwner: claimed[0].lockOwner,
    });
    assert.ok(released);
  });

  await t.test("13. stale lease is recoverable", async () => {
    await resetDb();
    const { organization, source } = await createFixture();
    await NewsSource.updateOne(
      { _id: source._id },
      {
        $set: {
          isScraping: true,
          scrapeLockOwner: "expired-owner",
          scrapeLockUntil: new Date(Date.now() - 60000),
        },
      }
    );
    installFetchMock({ homepage: makeHomepage([`${ORIGIN}/news/alpha`]) });
    installAiMock();

    const result = await runWebsiteScrapeForSource({
      sourceId: source._id,
      organizationId: organization._id,
      leaseMs: 10000,
    });

    assert.equal(result.claimed, true);
    assert.equal(result.status, SOURCE_FETCH_STATUSES.SUCCESS);
    assert.equal(result.created, 1);
    const refreshed = await NewsSource.findById(source._id).lean();
    assert.equal(refreshed.isScraping, false);
    assert.equal(refreshed.scrapeLockOwner, "");
  });

  await t.test("14. renew and release are owner-fenced", async () => {
    await resetDb();
    const { organization, source } = await createFixture();
    const lease = await acquireWebsiteScrapeLease({
      sourceId: source._id,
      organizationId: organization._id,
      lockOwner: "rightful-owner",
      leaseMs: 10000,
    });
    assert.ok(lease.claimed);

    await NewsSource.updateOne(
      { _id: source._id },
      {
        $set: {
          scrapeLockOwner: "stolen-owner",
          scrapeLockUntil: new Date(Date.now() + 60000),
        },
      }
    );

    assert.equal(
      await renewWebsiteScrapeLease({
        sourceId: source._id,
        organizationId: organization._id,
        lockOwner: "rightful-owner",
        leaseMs: 10000,
      }),
      null
    );
    assert.equal(
      await releaseWebsiteScrapeLease({
        sourceId: source._id,
        organizationId: organization._id,
        lockOwner: "rightful-owner",
        updates: { lastScrapeStatus: SOURCE_FETCH_STATUSES.SUCCESS },
      }),
      null
    );

    const refreshed = await NewsSource.findById(source._id).lean();
    assert.equal(refreshed.isScraping, true);
    assert.equal(refreshed.scrapeLockOwner, "stolen-owner");
    assert.equal(refreshed.lastScrapeStatus, SOURCE_FETCH_STATUSES.IDLE);
  });

  await t.test("15. heartbeat renewal and lease-loss cancellation prevent writes", async () => {
    await resetDb();
    const { organization, source } = await createFixture();
    installFetchMock({ homepage: makeHomepage([`${ORIGIN}/news/alpha`]) });

    let releaseAi = null;
    const aiGate = new Promise((resolve) => {
      releaseAi = resolve;
    });
    installAiMock({ waitFor: aiGate });

    const lease = await acquireWebsiteScrapeLease({
      sourceId: source._id,
      organizationId: organization._id,
      lockOwner: "heartbeat-owner",
      leaseMs: 5000,
    });
    assert.ok(lease.claimed);
    const initialUntil = lease.claimed.scrapeLockUntil.getTime();

    const runPromise = processClaimedWebsiteScrapeSource({
      source: lease.claimed,
      lockOwner: lease.lockOwner,
      leaseMs: 5000,
      heartbeatMs: 1000,
    });

    await new Promise((resolve) => setTimeout(resolve, 1250));
    const renewed = await NewsSource.findById(source._id).lean();
    assert.ok(renewed.scrapeLockUntil.getTime() > initialUntil);

    await NewsSource.updateOne(
      { _id: source._id },
      {
        $set: {
          scrapeLockOwner: "lease-thief",
          isScraping: true,
          scrapeLockUntil: new Date(Date.now() + 60000),
        },
      }
    );
    await new Promise((resolve) => setTimeout(resolve, 1150));
    releaseAi();

    await assert.rejects(
      runPromise,
      (err) => err?.code === "LEASE_LOST" || err?.code === "LEASE_ABORTED"
    );
    assert.equal(aiCalls, 1);
    assert.equal(await Article.countDocuments({ organization: organization._id }), 0);
    assert.equal(await CollectedNews.countDocuments({ organization: organization._id }), 0);
    assert.equal(
      await EditorialActivity.countDocuments({ organization: organization._id }),
      0
    );

    const finalDoc = await NewsSource.findById(source._id).lean();
    assert.equal(finalDoc.scrapeLockOwner, "lease-thief");
    assert.equal(finalDoc.isScraping, true);
    assert.equal(finalDoc.lastScrapeStatus, SOURCE_FETCH_STATUSES.IDLE);
  });

  await t.test("16. graceful cancellation of an in-flight run writes nothing", async () => {
    await resetDb();
    const { organization, source } = await createFixture();
    installFetchMock({ homepage: makeHomepage([`${ORIGIN}/news/alpha`]) });

    let releaseAi = null;
    const aiGate = new Promise((resolve) => {
      releaseAi = resolve;
    });
    installAiMock({ waitFor: aiGate });

    const lease = await acquireWebsiteScrapeLease({
      sourceId: source._id,
      organizationId: organization._id,
      lockOwner: "cancellable-owner",
      leaseMs: 10000,
    });
    const controller = new AbortController();
    const runPromise = processClaimedWebsiteScrapeSource({
      source: lease.claimed,
      lockOwner: lease.lockOwner,
      leaseMs: 10000,
      heartbeatMs: 15000,
      signal: controller.signal,
    });

    await new Promise((resolve) => setTimeout(resolve, 150));
    controller.abort(new Error("operator requested cancellation"));
    releaseAi();

    await assert.rejects(runPromise, (err) => /operator requested cancellation/i.test(err?.message || ""));
    assert.equal(await Article.countDocuments({ organization: organization._id }), 0);
    assert.equal(await CollectedNews.countDocuments({ organization: organization._id }), 0);
    assert.equal(
      await EditorialActivity.countDocuments({ organization: organization._id }),
      0
    );
  });

  await t.test("17. systemic failure outranks partial candidate success", async () => {
    await resetDb();
    const { organization, source } = await createFixture();
    installFetchMock({ homepage: makeHomepage([`${ORIGIN}/news/alpha`]) });
    installAiMock();

    const originalNewsSourceFindOne = NewsSource.findOne;
    const originalEditorialActivityCreate = EditorialActivity.create;
    let activityCreated = false;
    EditorialActivity.create = async (...args) => {
      const created = await originalEditorialActivityCreate.apply(
        EditorialActivity,
        args
      );
      activityCreated = true;
      return created;
    };
    NewsSource.findOne = function injectedFindOne(...args) {
      if (activityCreated) {
        NewsSource.findOne = originalNewsSourceFindOne;
        EditorialActivity.create = originalEditorialActivityCreate;
        throw new Error("Simulated systemic post-candidate failure");
      }
      return originalNewsSourceFindOne.apply(this, args);
    };

    let result;
    try {
      result = await runWebsiteScrapeForSource({
        sourceId: source._id,
        organizationId: organization._id,
        leaseMs: 10000,
      });
    } finally {
      NewsSource.findOne = originalNewsSourceFindOne;
      EditorialActivity.create = originalEditorialActivityCreate;
    }

    assert.equal(
      result.status,
      SOURCE_FETCH_STATUSES.FAILED,
      JSON.stringify(result)
    );
    assert.equal(result.created, 1, JSON.stringify(result));
    assert.equal(result.failed, 1, JSON.stringify(result));
    assert.match(result.errors[0], /Simulated systemic post-candidate failure/);

    const refreshed = await NewsSource.findById(source._id).lean();
    assert.equal(refreshed.lastScrapeStatus, SOURCE_FETCH_STATUSES.FAILED);
    assert.equal(refreshed.consecutiveScrapeFailures, 1);
    assert.ok(refreshed.scrapeBackoffUntil instanceof Date);
    assert.equal(refreshed.isScraping, false);
  });
});
