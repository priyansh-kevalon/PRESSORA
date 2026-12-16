import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import env from "../src/config/env.js";
import NewsSource, {
  NEWS_SOURCE_TYPES,
  SCRAPE_MODES,
  SOURCE_FETCH_STATUSES,
} from "../src/models/NewsSource.js";
import User, { USER_ROLES } from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../src/models/OrganizationMembership.js";
import Article from "../src/models/Article.js";
import CollectedNews from "../src/models/CollectedNews.js";
import {
  createNewsSource,
  updateNewsSource,
} from "../src/services/news/newsSourceService.js";
import {
  validateCreateNewsSource,
  validateUpdateNewsSource,
} from "../src/middlewares/newsSourceValidation.js";
import { setUrlFetcherMocksForTesting } from "../src/services/ai/urlFetcher.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_batch3b_scrape_config_test";

const runMiddlewares = async (middlewares, req) => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  for (const mw of middlewares) {
    let nextCalled = false;
    let nextErr = null;
    await mw(req, res, (err) => {
      nextCalled = true;
      nextErr = err || null;
    });
    if (!nextCalled) {
      return { nextCalled: false, status: res.statusCode, body: res.body };
    }
    if (nextErr) {
      return {
        nextCalled: false,
        status: nextErr.statusCode || 500,
        body: { message: nextErr.message, errors: nextErr.errors || [] },
        error: nextErr,
      };
    }
  }
  return { nextCalled: true, status: res.statusCode, body: res.body };
};

const objectId = () => new mongoose.Types.ObjectId();

async function makeUser(overrides = {}) {
  const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  return User.create({
    fullName: overrides.fullName || "Test User",
    email: overrides.email || `batch3b-${suffix}@pressora.test`,
    passwordHash: "hashed-password",
    role: overrides.role || USER_ROLES.EDITOR,
    isEmailVerified: true,
    isActive: overrides.isActive !== undefined ? overrides.isActive : true,
    ...overrides,
  });
}

async function makeOrg(name = "Batch3B Org", ownerId) {
  return Organization.create({
    name,
    slug: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${objectId().toString().slice(-6)}`,
    owner: ownerId,
  });
}

async function makeMembership({ user, organization, role, status = MEMBERSHIP_STATUSES.ACTIVE }) {
  return OrganizationMembership.create({
    user: user._id,
    organization: organization._id,
    role,
    status,
  });
}

test("Batch 3B NewsSource website scraping configuration & attribution", async (t) => {
  const prevScheduler = env.rss.schedulerEnabled;
  env.rss.schedulerEnabled = false;
  await mongoose.connect(TEST_MONGODB_URI);

  setUrlFetcherMocksForTesting({
    dnsLookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
  });

  t.after(async () => {
    env.rss.schedulerEnabled = prevScheduler;
    setUrlFetcherMocksForTesting({});
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.dropDatabase().catch(() => {});
      await mongoose.disconnect();
    }
  });

  await Promise.all([
    User.deleteMany({}),
    Organization.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    NewsSource.deleteMany({}),
    Article.deleteMany({}),
    CollectedNews.deleteMany({}),
  ]);

  const admin = await makeUser({ role: USER_ROLES.ADMIN, email: "admin-b3b@pressora.test", fullName: "Admin User" });
  const org = await makeOrg("Org A", admin._id);
  const orgB = await makeOrg("Org B", admin._id);
  const editor = await makeUser({ role: USER_ROLES.EDITOR, email: "editor-b3b@pressora.test", fullName: "Editor User" });
  const journalist = await makeUser({ role: USER_ROLES.JOURNALIST, email: "journalist-b3b@pressora.test", fullName: "Journalist User" });
  const outsider = await makeUser({ role: USER_ROLES.ADMIN, email: "outsider-b3b@pressora.test", fullName: "Outsider Admin" });
  const inactiveUser = await makeUser({ role: USER_ROLES.EDITOR, email: "inactive-b3b@pressora.test", fullName: "Inactive Editor", isActive: false });

  await makeMembership({ user: admin, organization: org, role: USER_ROLES.ADMIN });
  await makeMembership({ user: editor, organization: org, role: USER_ROLES.EDITOR });
  await makeMembership({ user: journalist, organization: org, role: USER_ROLES.JOURNALIST });
  await makeMembership({ user: inactiveUser, organization: org, role: USER_ROLES.EDITOR });
  await makeMembership({ user: outsider, organization: orgB, role: USER_ROLES.ADMIN });
  const invitedEditor = await makeUser({ role: USER_ROLES.EDITOR, email: "invited-b3b@pressora.test", fullName: "Invited Editor" });
  const suspendedEditor = await makeUser({ role: USER_ROLES.EDITOR, email: "suspended-b3b@pressora.test", fullName: "Suspended Editor" });
  await makeMembership({ user: invitedEditor, organization: org, role: USER_ROLES.EDITOR, status: MEMBERSHIP_STATUSES.INVITED });
  await makeMembership({ user: suspendedEditor, organization: org, role: USER_ROLES.EDITOR, status: MEMBERSHIP_STATUSES.SUSPENDED });

  await t.test("defaults/backward compat: existing RSS source shape unchanged", async () => {
    const source = await createNewsSource({
      organizationId: org._id,
      actorId: admin._id,
      payload: {
        name: "RSS Legacy",
        sourceType: NEWS_SOURCE_TYPES.RSS,
        feedUrl: "https://example.com/rss.xml",
        websiteUrl: "https://example.com",
      },
    });

    assert.equal(source.scrapingEnabled, false);
    assert.equal(source.scrapeMode, SCRAPE_MODES.DISABLED);
    assert.equal(source.scrapeIntervalMinutes, 360);
    assert.equal(source.scrapeMaxPagesPerRun, 1);
    assert.equal(source.scrapeMaxArticleCandidatesPerRun, 20);
    assert.equal(source.scrapeUseSitemap, true);
    assert.equal(source.scrapeUseHomepage, true);
    assert.equal(source.scrapeDraftAuthor, null);
    assert.equal(source.lastScrapeAt, null);
    assert.equal(source.nextScrapeAt, null);
    assert.equal(source.lastScrapeStatus, SOURCE_FETCH_STATUSES.IDLE);
    assert.equal(source.lastScrapeError, "");
    assert.equal(source.consecutiveScrapeFailures, 0);
    assert.equal(source.scrapeBackoffBaseMinutes, 30);
    assert.equal(source.scrapeBackoffMaxMinutes, 1440);
    assert.equal(source.scrapeBackoffUntil, null);
    assert.equal(source.isScraping, false);
    assert.equal(source.scrapeLockUntil, null);
    assert.equal(source.autoFetchEnabled, true);
    assert.equal(source.fetchIntervalMinutes, 60);
    assert.equal(source.isFetching, false);
    assert.ok(source.nextFetchAt instanceof Date);
    assert.equal(source.feedUrl, "https://example.com/rss.xml");
  });

  await t.test("RSS/Atom feedUrl requirement remains unchanged", async () => {
    await assert.rejects(
      () => createNewsSource({
        organizationId: org._id,
        actorId: admin._id,
        payload: { name: "Bad RSS", sourceType: NEWS_SOURCE_TYPES.RSS, websiteUrl: "https://example.com" },
      }),
      (err) => err?.statusCode === 400 && /Feed URL is required/i.test(err.message)
    );
    await assert.rejects(
      () => createNewsSource({
        organizationId: org._id,
        actorId: admin._id,
        payload: { name: "Bad Atom", sourceType: NEWS_SOURCE_TYPES.ATOM, websiteUrl: "https://example.com" },
      }),
      (err) => err?.statusCode === 400 && /Feed URL is required/i.test(err.message)
    );
  });

  await t.test("valid website scraping config is accepted (Admin author)", async () => {
    const source = await createNewsSource({
      organizationId: org._id,
      actorId: admin._id,
      payload: {
        name: "Scrape Admin",
        sourceType: NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
        websiteUrl: "https://news.example.org",
        scrapingEnabled: true,
        scrapeMode: SCRAPE_MODES.WEBSITE_DISCOVERY,
        scrapeIntervalMinutes: 120,
        scrapeMaxPagesPerRun: 2,
        scrapeMaxArticleCandidatesPerRun: 15,
        scrapeUseSitemap: true,
        scrapeUseHomepage: false,
        scrapeDraftAuthor: admin._id.toString(),
      },
    });
    assert.equal(source.scrapingEnabled, true);
    assert.equal(source.scrapeMode, SCRAPE_MODES.WEBSITE_DISCOVERY);
    assert.equal(source.scrapeIntervalMinutes, 120);
    assert.equal(source.scrapeMaxPagesPerRun, 2);
    assert.equal(source.scrapeMaxArticleCandidatesPerRun, 15);
    assert.equal(source.scrapeUseSitemap, true);
    assert.equal(source.scrapeUseHomepage, false);
    assert.equal(String(source.scrapeDraftAuthor), String(admin._id));
    assert.ok(source.nextScrapeAt instanceof Date);
    assert.equal(source.lastScrapeStatus, SOURCE_FETCH_STATUSES.IDLE);
  });

  await t.test("valid website scraping config is accepted (Editor author) and update works", async () => {
    const source = await createNewsSource({
      organizationId: org._id,
      actorId: admin._id,
      payload: {
        name: "Scrape Editor",
        sourceType: NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
        websiteUrl: "https://editor-news.example.org",
        scrapingEnabled: true,
        scrapeDraftAuthor: editor._id.toString(),
      },
    });
    assert.equal(String(source.scrapeDraftAuthor), String(editor._id));
    assert.equal(source.scrapeMode, SCRAPE_MODES.WEBSITE_DISCOVERY);

    const updated = await updateNewsSource({
      organizationId: org._id,
      sourceId: source._id,
      actorId: admin._id,
      payload: {
        scrapeIntervalMinutes: 45,
        scrapeMaxPagesPerRun: 5,
        scrapeMaxArticleCandidatesPerRun: 40,
        scrapeUseHomepage: true,
        scrapeUseSitemap: false,
        scrapeDraftAuthor: admin._id.toString(),
      },
    });
    assert.equal(updated.scrapeIntervalMinutes, 45);
    assert.equal(updated.scrapeMaxPagesPerRun, 5);
    assert.equal(updated.scrapeMaxArticleCandidatesPerRun, 40);
    assert.equal(updated.scrapeUseSitemap, false);
    assert.equal(updated.scrapeUseHomepage, true);
    assert.equal(String(updated.scrapeDraftAuthor), String(admin._id));
    assert.equal(updated.scrapingEnabled, true);
  });
  await t.test("enabling scraping without websiteUrl is rejected", async () => {
    await assert.rejects(
      () => createNewsSource({
        organizationId: org._id,
        actorId: admin._id,
        payload: {
          name: "No Website",
          sourceType: NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
          scrapingEnabled: true,
          scrapeDraftAuthor: admin._id.toString(),
        },
      }),
      (err) => err?.statusCode === 400 && /Website URL is required/i.test(err.message)
    );
  });

  await t.test("missing/invalid designated author is rejected", async () => {
    await assert.rejects(
      () => createNewsSource({
        organizationId: org._id,
        actorId: admin._id,
        payload: {
          name: "No Author",
          sourceType: NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
          websiteUrl: "https://no-author.example.org",
          scrapingEnabled: true,
        },
      }),
      (err) => err?.statusCode === 400 && /designated scrape draft author is required/i.test(err.message)
    );

    await assert.rejects(
      () => createNewsSource({
        organizationId: org._id,
        actorId: admin._id,
        payload: {
          name: "Bad Author",
          sourceType: NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
          websiteUrl: "https://bad-author.example.org",
          scrapingEnabled: true,
          scrapeDraftAuthor: new mongoose.Types.ObjectId().toString(),
        },
      }),
      (err) => err?.statusCode === 400 && /not found/i.test(err.message)
    );
  });

  await t.test("rejects wrong-org, inactive, invited, suspended, journalist author", async () => {
    const base = {
      name: "Role Checks",
      sourceType: NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
      websiteUrl: "https://role-checks.example.org",
      scrapingEnabled: true,
    };

    await assert.rejects(
      () => createNewsSource({ organizationId: org._id, actorId: admin._id, payload: { ...base, name: "Wrong Org", websiteUrl: "https://wrong-org.example.org", scrapeDraftAuthor: outsider._id.toString() } }),
      (err) => err?.statusCode === 400 && /member of this organization/i.test(err.message)
    );
    await assert.rejects(
      () => createNewsSource({ organizationId: org._id, actorId: admin._id, payload: { ...base, name: "Inactive", websiteUrl: "https://inactive.example.org", scrapeDraftAuthor: inactiveUser._id.toString() } }),
      (err) => err?.statusCode === 400 && /active user/i.test(err.message)
    );
    await assert.rejects(
      () => createNewsSource({ organizationId: org._id, actorId: admin._id, payload: { ...base, name: "Invited", websiteUrl: "https://invited.example.org", scrapeDraftAuthor: invitedEditor._id.toString() } }),
      (err) => err?.statusCode === 400 && /active organization membership/i.test(err.message)
    );
    await assert.rejects(
      () => createNewsSource({ organizationId: org._id, actorId: admin._id, payload: { ...base, name: "Suspended", websiteUrl: "https://suspended.example.org", scrapeDraftAuthor: suspendedEditor._id.toString() } }),
      (err) => err?.statusCode === 400 && /active organization membership/i.test(err.message)
    );
    await assert.rejects(
      () => createNewsSource({ organizationId: org._id, actorId: admin._id, payload: { ...base, name: "Journalist", websiteUrl: "https://journalist.example.org", scrapeDraftAuthor: journalist._id.toString() } }),
      (err) => err?.statusCode === 400 && /Admin or Editor/i.test(err.message)
    );
  });

  await t.test("update validation: enable requires websiteUrl/author; author changes revalidated; disable clears state", async () => {
    const source = await createNewsSource({
      organizationId: org._id,
      actorId: admin._id,
      payload: {
        name: "Update Target",
        sourceType: NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
        websiteUrl: "https://update-target.example.org",
        scrapingEnabled: false,
      },
    });
    assert.equal(source.scrapingEnabled, false);
    assert.equal(source.nextScrapeAt, null);

    await assert.rejects(
      () => updateNewsSource({ organizationId: org._id, sourceId: source._id, actorId: admin._id, payload: { scrapingEnabled: true } }),
      (err) => err?.statusCode === 400 && /designated scrape draft author is required/i.test(err.message)
    );

    // Enable with valid config
    const enabled = await updateNewsSource({
      organizationId: org._id,
      sourceId: source._id,
      actorId: admin._id,
      payload: { scrapingEnabled: true, scrapeDraftAuthor: editor._id.toString(), scrapeMode: SCRAPE_MODES.WEBSITE_DISCOVERY },
    });
    assert.equal(enabled.scrapingEnabled, true);
    assert.equal(String(enabled.scrapeDraftAuthor), String(editor._id));
    assert.ok(enabled.nextScrapeAt instanceof Date);

    // Invalid author change rejected
    await assert.rejects(
      () => updateNewsSource({ organizationId: org._id, sourceId: source._id, actorId: admin._id, payload: { scrapeDraftAuthor: journalist._id.toString() } }),
      (err) => err?.statusCode === 400 && /Admin or Editor/i.test(err.message)
    );

    // Disable clears scheduling/failure/backoff state
    const disabled = await updateNewsSource({
      organizationId: org._id,
      sourceId: source._id,
      actorId: admin._id,
      payload: { scrapingEnabled: false },
    });
    assert.equal(disabled.scrapingEnabled, false);
    assert.equal(disabled.nextScrapeAt, null);
    assert.equal(disabled.lastScrapeStatus, SOURCE_FETCH_STATUSES.IDLE);
    assert.equal(disabled.lastScrapeError, "");
    assert.equal(disabled.consecutiveScrapeFailures, 0);
    assert.equal(disabled.scrapeBackoffUntil, null);
  });

  await t.test("validation middleware: bounds/mode/internal fields", async () => {
    const badCreate = await runMiddlewares(validateCreateNewsSource, {
      body: {
        name: "Bad",
        sourceType: NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
        websiteUrl: "https://bad.example.org",
        scrapingEnabled: true,
        scrapeDraftAuthor: admin._id.toString(),
        scrapeMode: "nope",
        scrapeIntervalMinutes: 5,
        scrapeMaxPagesPerRun: 99,
        scrapeMaxArticleCandidatesPerRun: 0,
      },
    });
    assert.equal(badCreate.nextCalled, false);
    assert.equal(badCreate.status, 400);
    const messages = (badCreate.body?.errors || []).map((e) => e.message).join(" | ");
    assert.match(messages, /Scrape mode/i);
    assert.match(messages, /Scrape interval/i);
    assert.match(messages, /max pages per run/i);
    assert.match(messages, /max article candidates/i);

    const internalField = await runMiddlewares(validateUpdateNewsSource, {
      params: { id: new mongoose.Types.ObjectId().toString() },
      body: { isScraping: true, scrapeLockOwner: "x", consecutiveScrapeFailures: 3, nextScrapeAt: new Date().toISOString() },
    });
    assert.equal(internalField.nextCalled, false);
    assert.equal(internalField.status, 400);
    const internalMessages = (internalField.body?.errors || []).map((e) => e.message).join(" | ");
    assert.match(internalMessages, /cannot be set by clients/i);
  });

  await t.test("scrape lock fields independent from RSS lock fields; no article/collected news side effects", async () => {
    const beforeArticles = await Article.countDocuments({ organization: org._id });
    const beforeCollected = await CollectedNews.countDocuments({ organization: org._id });

    const source = await createNewsSource({
      organizationId: org._id,
      actorId: admin._id,
      payload: {
        name: "Lock Independence",
        sourceType: NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
        websiteUrl: "https://locks.example.org",
        scrapingEnabled: true,
        scrapeDraftAuthor: admin._id.toString(),
      },
    });

    // Simulate RSS lock state existing; scrape fields remain independent/default.
    source.isFetching = true;
    source.fetchLockUntil = new Date(Date.now() + 60000);
    source.fetchLockOwner = "rss-worker:test";
    await source.save();

    const reloaded = await NewsSource.findById(source._id).lean();
    assert.equal(reloaded.isFetching, true);
    assert.equal(reloaded.fetchLockOwner, "rss-worker:test");
    assert.equal(reloaded.isScraping, false);
    assert.equal(reloaded.scrapeLockOwner, "");
    assert.equal(reloaded.scrapeLockUntil, null);

    // Config update does not create articles/collected news or run scheduler.
    await updateNewsSource({
      organizationId: org._id,
      sourceId: source._id,
      actorId: admin._id,
      payload: { scrapeIntervalMinutes: 60, scrapeMaxPagesPerRun: 3 },
    });

    const afterArticles = await Article.countDocuments({ organization: org._id });
    const afterCollected = await CollectedNews.countDocuments({ organization: org._id });
    assert.equal(afterArticles, beforeArticles);
    assert.equal(afterCollected, beforeCollected);

    // Ensure no fetch lock fields were touched by scrape config update.
    const after = await NewsSource.findById(source._id).lean();
    assert.equal(after.isFetching, true);
    assert.equal(after.fetchLockOwner, "rss-worker:test");
    assert.equal(after.isScraping, false);
  });

  await t.test("hardening: enable existing source with stored websiteUrl+author when omitted from update payload", async () => {
    const source = await createNewsSource({
      organizationId: org._id,
      actorId: admin._id,
      payload: {
        name: "Enable Existing Stored",
        sourceType: NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
        websiteUrl: "https://stored-enable.example.org",
        scrapingEnabled: false,
        scrapeDraftAuthor: editor._id.toString(),
      },
    });
    const enabled = await updateNewsSource({
      organizationId: org._id,
      sourceId: source._id,
      actorId: admin._id,
      payload: { scrapingEnabled: true },
    });
    assert.equal(enabled.scrapingEnabled, true);
    assert.equal(String(enabled.scrapeDraftAuthor), String(editor._id));
    assert.equal(enabled.websiteUrl, "https://stored-enable.example.org/");
    assert.ok(enabled.nextScrapeAt instanceof Date);
    assert.equal(enabled.scrapeMode, SCRAPE_MODES.WEBSITE_DISCOVERY);
  });

  await t.test("hardening: enabling without effective websiteUrl is rejected", async () => {
    const source = await createNewsSource({
      organizationId: org._id,
      actorId: admin._id,
      payload: {
        name: "No Effective Website",
        sourceType: NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
        websiteUrl: "",
        scrapingEnabled: false,
      },
    });
    await assert.rejects(
      () => updateNewsSource({
        organizationId: org._id,
        sourceId: source._id,
        actorId: admin._id,
        payload: { scrapingEnabled: true, scrapeDraftAuthor: admin._id.toString() },
      }),
      (err) => err?.statusCode === 400 && /Website URL is required/i.test(err.message)
    );
  });

  await t.test("hardening: clearing websiteUrl while scraping enabled is rejected (service final-state)", async () => {
    const source = await createNewsSource({
      organizationId: org._id,
      actorId: admin._id,
      payload: {
        name: "Clear URL Enabled",
        sourceType: NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
        websiteUrl: "https://keep-url.example.org",
        scrapingEnabled: true,
        scrapeDraftAuthor: admin._id.toString(),
      },
    });
    await assert.rejects(
      () => updateNewsSource({
        organizationId: org._id,
        sourceId: source._id,
        actorId: admin._id,
        payload: { websiteUrl: "" },
      }),
      (err) => err?.statusCode === 400 && /Website URL is required/i.test(err.message)
    );
  });

  await t.test("hardening: clearing/invalidating author on already-enabled source is rejected", async () => {
    const source = await createNewsSource({
      organizationId: org._id,
      actorId: admin._id,
      payload: {
        name: "Clear Author Enabled",
        sourceType: NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
        websiteUrl: "https://keep-author.example.org",
        scrapingEnabled: true,
        scrapeDraftAuthor: admin._id.toString(),
      },
    });
    await assert.rejects(
      () => updateNewsSource({
        organizationId: org._id,
        sourceId: source._id,
        actorId: admin._id,
        payload: { scrapeDraftAuthor: null },
      }),
      (err) => err?.statusCode === 400 && /designated scrape draft author is required/i.test(err.message)
    );
    await assert.rejects(
      () => updateNewsSource({
        organizationId: org._id,
        sourceId: source._id,
        actorId: admin._id,
        payload: { scrapeDraftAuthor: new mongoose.Types.ObjectId().toString() },
      }),
      (err) => err?.statusCode === 400 && /not found/i.test(err.message)
    );
  });

  await t.test("hardening: setting disabled mode on already-enabled source is rejected", async () => {
    const source = await createNewsSource({
      organizationId: org._id,
      actorId: admin._id,
      payload: {
        name: "Mode Disable Enabled",
        sourceType: NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
        websiteUrl: "https://mode-disable.example.org",
        scrapingEnabled: true,
        scrapeDraftAuthor: admin._id.toString(),
      },
    });
    await assert.rejects(
      () => updateNewsSource({
        organizationId: org._id,
        sourceId: source._id,
        actorId: admin._id,
        payload: { scrapeMode: SCRAPE_MODES.DISABLED },
      }),
      (err) => err?.statusCode === 400 && /Scrape mode cannot be disabled/i.test(err.message)
    );
  });

  await t.test("hardening: backoff bounds and base>max rejection", async () => {
    await assert.rejects(
      () => createNewsSource({
        organizationId: org._id,
        actorId: admin._id,
        payload: {
          name: "Bad Backoff Bounds",
          sourceType: NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
          websiteUrl: "https://bad-backoff.example.org",
          scrapingEnabled: true,
          scrapeDraftAuthor: admin._id.toString(),
          scrapeBackoffBaseMinutes: 0,
        },
      }),
      (err) => err?.statusCode === 400 && /Scrape backoff base/i.test(err.message)
    );

    await assert.rejects(
      () => createNewsSource({
        organizationId: org._id,
        actorId: admin._id,
        payload: {
          name: "Bad Backoff Max",
          sourceType: NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
          websiteUrl: "https://bad-backoff-max.example.org",
          scrapingEnabled: true,
          scrapeDraftAuthor: admin._id.toString(),
          scrapeBackoffMaxMinutes: 20000,
        },
      }),
      (err) => err?.statusCode === 400 && /Scrape backoff max/i.test(err.message)
    );

    const baseGtMax = await runMiddlewares(validateCreateNewsSource, {
      body: {
        name: "Base GT Max",
        sourceType: NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
        websiteUrl: "https://basegtmax.example.org",
        scrapingEnabled: true,
        scrapeDraftAuthor: admin._id.toString(),
        scrapeBackoffBaseMinutes: 120,
        scrapeBackoffMaxMinutes: 60,
      },
    });
    assert.equal(baseGtMax.nextCalled, false);
    assert.equal(baseGtMax.status, 400);
    assert.match((baseGtMax.body?.errors || []).map((e) => e.message).join(" | "), /base backoff/i);

    await assert.rejects(
      () => createNewsSource({
        organizationId: org._id,
        actorId: admin._id,
        payload: {
          name: "Base GT Max Service",
          sourceType: NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
          websiteUrl: "https://basegtmax-service.example.org",
          scrapingEnabled: true,
          scrapeDraftAuthor: admin._id.toString(),
          scrapeBackoffBaseMinutes: 120,
          scrapeBackoffMaxMinutes: 60,
        },
      }),
      (err) => err?.statusCode === 400 && /base backoff/i.test(err.message)
    );
  });

  await t.test("hardening: relevant config changes reset failure/backoff state; explicit disable leaves mode disabled", async () => {
    const source = await createNewsSource({
      organizationId: org._id,
      actorId: admin._id,
      payload: {
        name: "Reset State",
        sourceType: NEWS_SOURCE_TYPES.TRUSTED_WEBSITE,
        websiteUrl: "https://reset-state.example.org",
        scrapingEnabled: true,
        scrapeDraftAuthor: admin._id.toString(),
      },
    });

    // Simulate prior failure/backoff state (would be set by future Batch 3C runtime).
    source.lastScrapeStatus = SOURCE_FETCH_STATUSES.FAILED;
    source.lastScrapeError = "timeout";
    source.consecutiveScrapeFailures = 4;
    source.scrapeBackoffUntil = new Date(Date.now() + 3600000);
    await source.save();

    const updated = await updateNewsSource({
      organizationId: org._id,
      sourceId: source._id,
      actorId: admin._id,
      payload: { scrapeIntervalMinutes: 45 },
    });
    assert.equal(updated.scrapingEnabled, true);
    assert.equal(updated.scrapeIntervalMinutes, 45);
    assert.equal(updated.consecutiveScrapeFailures, 0);
    assert.equal(updated.scrapeBackoffUntil, null);
    assert.equal(updated.lastScrapeStatus, SOURCE_FETCH_STATUSES.IDLE);
    assert.equal(updated.lastScrapeError, "");

    // Explicit disable always leaves mode disabled, even if mode was requested.
    const disabled = await updateNewsSource({
      organizationId: org._id,
      sourceId: source._id,
      actorId: admin._id,
      payload: { scrapingEnabled: false, scrapeMode: SCRAPE_MODES.WEBSITE_DISCOVERY },
    });
    assert.equal(disabled.scrapingEnabled, false);
    assert.equal(disabled.scrapeMode, SCRAPE_MODES.DISABLED);
    assert.equal(disabled.nextScrapeAt, null);
  });
});
