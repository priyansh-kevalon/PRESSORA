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
import Newspaper from "../src/models/Newspaper.js";
import NewspaperCategory from "../src/models/NewspaperCategory.js";
import Article, { ARTICLE_STATUSES } from "../src/models/Article.js";
import AiGenerationHistory from "../src/models/AiGenerationHistory.js";
import EditorialActivity from "../src/models/EditorialActivity.js";
import { setAiProviderTransportForTesting } from "../src/services/ai/aiProvider.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_phase8_test";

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
      if (!value) {
        cookies.delete(name);
      } else {
        cookies.set(name, decodeURIComponent(value));
      }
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

    if (body !== null) {
      headers["Content-Type"] = "application/json";
    }

    const response = await fetch(`${baseUrl}${reqPath}`, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
    });

    updateCookies(response);
    const json = await response.json().catch(() => null);
    return { status: response.status, body: json };
  };

  return {
    request,
    initCsrf: () => request("GET", "/api/auth/csrf-token"),
  };
};

let server;
let baseUrl;

const clearCollections = async () => {
  await Promise.all([
    User.deleteMany({}),
    Organization.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    Newspaper.deleteMany({}),
    NewspaperCategory.deleteMany({}),
    Article.deleteMany({}),
    AiGenerationHistory.deleteMany({}),
    EditorialActivity.deleteMany({}),
  ]);
};

test.before(async () => {
  await mongoose.connect(TEST_MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await clearCollections();

  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  setAiProviderTransportForTesting(null);
  await clearCollections();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
});

const registerUser = async (fullName, email, password) => {
  const client = createClient(baseUrl);
  await client.initCsrf();
  const res = await client.request("POST", "/api/auth/register", {
    fullName,
    email,
    password,
    confirmPassword: password,
    acceptTerms: true,
  });
  assert.equal(res.status, 201);
  return { client, user: res.body.data.user };
};

test("Phase 8 AI Newsroom, Mocked Provider Services, Security & Workflow Integration Suite", async (t) => {
  const password = "Pressora!2026User";

  const org1Admin = await registerUser(
    "P8 Org1 Admin",
    "p8-admin1@pressora.org",
    password
  );
  const org1Editor = await registerUser(
    "P8 Org1 Editor",
    "p8-editor1@pressora.org",
    password
  );
  const org1Journalist = await registerUser(
    "P8 Org1 Journalist",
    "p8-journ1@pressora.org",
    password
  );
  const org2Admin = await registerUser(
    "P8 Org2 Admin",
    "p8-admin2@pressora.org",
    password
  );

  const org1Res = await org1Admin.client.request("POST", "/api/organizations", {
    name: "AI Chronicle Desk",
  });
  assert.equal(org1Res.status, 201);
  const org1 = org1Res.body.data.organization;

  const org2Res = await org2Admin.client.request("POST", "/api/organizations", {
    name: "Competitor Wire",
  });
  assert.equal(org2Res.status, 201);
  const org2 = org2Res.body.data.organization;

  await org1Admin.client.request(
    "POST",
    `/api/organizations/${org1.id}/members`,
    {
      email: "p8-editor1@pressora.org",
      role: USER_ROLES.EDITOR,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    }
  );
  await org1Admin.client.request(
    "POST",
    `/api/organizations/${org1.id}/members`,
    {
      email: "p8-journ1@pressora.org",
      role: USER_ROLES.JOURNALIST,
      status: MEMBERSHIP_STATUSES.ACTIVE,
    }
  );

  const npRes = await org1Admin.client.request(
    "POST",
    "/api/newspapers",
    {
      name: "Chronicle Daily",
      slug: "chronicle-daily",
      language: "English",
      timezone: "UTC",
    },
    { headers: { "x-organization-id": org1.id } }
  );
  assert.equal(npRes.status, 201);
  const newspaper = npRes.body.data.newspaper;

  const catRes = await org1Admin.client.request(
    "POST",
    `/api/newspapers/${newspaper.id}/categories`,
    { name: "Politics", description: "Governance and public policy" },
    { headers: { "x-organization-id": org1.id } }
  );
  assert.equal(catRes.status, 201);
  const politicsCat = catRes.body.data.category;

  let savedAiArticleId;
  let journalistHistoryId;

  await t.test("Unconfigured AI provider returns clear 503 error rather than fake AI content", async () => {
    setAiProviderTransportForTesting(null);
    const savedKey = env.ai.apiKey;
    const savedProvider = env.ai.provider;
    env.ai.apiKey = "";
    env.ai.provider = "";

    try {
      const statusRes = await org1Admin.client.request(
        "GET",
        "/api/ai/status",
        null,
        { headers: { "x-organization-id": org1.id } }
      );
      assert.equal(statusRes.status, 200);
      assert.equal(statusRes.body.data.configured, false);
      assert.ok(statusRes.body.data.configurationIssue);

      // Unsupported provider also reports clear configurationIssue and returns 503
      env.ai.provider = "unsupported_vendor";
      env.ai.apiKey = "dummy-test-value-never-used";
      const badProviderStatus = await org1Admin.client.request(
        "GET",
        "/api/ai/status",
        null,
        { headers: { "x-organization-id": org1.id } }
      );
      assert.equal(badProviderStatus.status, 200);
      assert.equal(badProviderStatus.body.data.configured, false);
      assert.match(badProviderStatus.body.data.configurationIssue, /Unsupported AI_PROVIDER/i);

      env.ai.provider = "";
      env.ai.apiKey = "";
      const genRes = await org1Journalist.client.request(
        "POST",
        "/api/ai/news/generate",
        {
          topic: "Urban transit modernization",
          sourceContent: "City transit agency approved electric bus procurement.",
        },
        { headers: { "x-organization-id": org1.id } }
      );
      assert.equal(genRes.status, 503);
    } finally {
      env.ai.apiKey = savedKey;
      env.ai.provider = savedProvider;
    }
  });

  await t.test("SSRF protection blocks localhost, private IP, and metadata source URLs", async () => {
    setAiProviderTransportForTesting(async () => ({
      provider: "mock-test",
      model: "mock-model",
      rawContent: "{}",
      usage: { promptTokens: 10, completionTokens: 10, totalTokens: 20 },
    }));

    for (const unsafeUrl of [
      "http://127.0.0.1:5000/secret",
      "http://localhost:27017",
      "http://169.254.169.254/latest/meta-data",
      "http://10.0.0.5/internal",
    ]) {
      const res = await org1Journalist.client.request(
        "POST",
        "/api/ai/news/generate",
        {
          topic: "External Briefing",
          sourceUrl: unsafeUrl,
        },
        { headers: { "x-organization-id": org1.id } }
      );
      assert.equal(res.status, 400);
    }
  });

  await t.test("Timeout handling, transient failure retry & malformed AI JSON validation work", async () => {
    // Malformed JSON -> 502
    setAiProviderTransportForTesting(async () => ({
      provider: "mock-test",
      model: "mock-model",
      rawContent: "NOT VALID JSON OUTPUT",
      usage: { totalTokens: 5 },
    }));
    const badJsonRes = await org1Journalist.client.request(
      "POST",
      "/api/ai/headlines/generate",
      {
        content:
          "The city council approved a 12 million dollar transit modernization fund on Tuesday.",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(badJsonRes.status, 502);

    // Timeout -> 504
    const origTimeout = env.ai.timeoutMs;
    const origRetries = env.ai.maxRetries;
    env.ai.timeoutMs = 50;
    env.ai.maxRetries = 1;
    setAiProviderTransportForTesting(async () => {
      await new Promise((r) => setTimeout(r, 200));
      return { rawContent: "{}" };
    });
    const timeoutRes = await org1Journalist.client.request(
      "POST",
      "/api/ai/summarize",
      {
        content:
          "The city council approved a 12 million dollar transit modernization fund on Tuesday.",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(timeoutRes.status, 504);

    // Retry succeeds after 1 transient 503 failure
    env.ai.timeoutMs = origTimeout;
    let attempts = 0;
    setAiProviderTransportForTesting(async () => {
      attempts += 1;
      if (attempts === 1) {
        const transient = new Error("Upstream rate limit");
        transient.statusCode = 503;
        throw transient;
      }
      return {
        provider: "mock-test",
        model: "mock-model",
        rawContent: JSON.stringify({
          oneLineSummary: "Council passed transit budget.",
          shortSummary: "The city council approved a transit budget on Tuesday.",
          detailedSummary: "Full budget summary based strictly on supplied facts.",
          keyPoints: ["Approved $12M budget"],
          importantFacts: ["Approved on Tuesday"],
        }),
        usage: { promptTokens: 20, completionTokens: 30, totalTokens: 50 },
      };
    });
    const retryRes = await org1Journalist.client.request(
      "POST",
      "/api/ai/summarize",
      {
        content:
          "The city council approved a 12 million dollar transit modernization fund on Tuesday.",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(retryRes.status, 200);
    assert.equal(attempts, 2);

    // Invalid upstream credentials (HTTP 401) must fail cleanly on first attempt without retrying
    const origFetch = globalThis.fetch;
    env.ai.provider = "openai";
    env.ai.apiKey = "invalid-credential-sample";
    setAiProviderTransportForTesting(null);
    let upstreamCalls = 0;
    globalThis.fetch = async (url, opts) => {
      if (String(url).includes("api.openai.com")) {
        upstreamCalls += 1;
        return new Response(JSON.stringify({ error: { message: "Incorrect API key" } }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
      return origFetch(url, opts);
    };
    try {
      const invalidAuthRes = await org1Journalist.client.request(
        "POST",
        "/api/ai/summarize",
        {
          content:
            "The city council approved a 12 million dollar transit modernization fund on Tuesday.",
        },
        { headers: { "x-organization-id": org1.id } }
      );
      assert.equal(invalidAuthRes.status, 502);
      assert.equal(upstreamCalls, 1);
      assert.match(invalidAuthRes.body.message, /rejected authentication credentials/i);
      assert.equal(invalidAuthRes.body.message.includes("invalid-credential-sample"), false);
    } finally {
      globalThis.fetch = origFetch;
      env.ai.provider = "";
      env.ai.apiKey = "";
    }

    env.ai.maxRetries = origRetries;

    // Empty alternativeHeadlines from AI provider must return structured 502 ApiError (not 500)
    setAiProviderTransportForTesting(async () => ({
      provider: "mock-test",
      model: "mock-model",
      rawContent: JSON.stringify({
        alternativeHeadlines: [],
        shortHeadlines: [],
        seoHeadlines: [],
        newspaperHeadlines: [],
      }),
    }));
    const emptyHeadlinesRes = await org1Journalist.client.request(
      "POST",
      "/api/ai/headlines/generate",
      {
        content:
          "City lawmakers approved a regional bus transit modernization plan after public hearings on Tuesday.",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(emptyHeadlinesRes.status, 502);
    assert.match(emptyHeadlinesRes.body.message, /alternativeHeadlines/i);
  });

  await t.test("Mocked AI newsroom endpoints generate structured outputs and record history", async () => {
    setAiProviderTransportForTesting(async ({ operationType }) => {
      const payloads = {
        news_generation: {
          headline: "Council Approves Municipal Transit Electrification Plan",
          alternativeHeadlines: [
            "City Transit Shifts Toward Zero-Emission Fleet",
            "Budget Passed for Electric Bus Rollout",
            "Transit Modernization Plan Clears Council Vote",
            "Officials Back Electric Bus Expansion",
            "New Funding Targets Cleaner Urban Transit",
          ],
          summary:
            "Municipal council members approved funding on Tuesday to begin electrifying bus corridors over three phases.",
          content:
            "Municipal officials voted Tuesday to allocate initial funding toward electric transit buses.\n\nNo direct quotes or vendor names were included in the briefing.",
          suggestedCategory: "Politics",
          suggestedKeywords: ["transit", "electrification", "council budget"],
          seoTitle: "Council Approves Transit Electrification Plan",
          seoDescription:
            "Municipal lawmakers approve phased funding to introduce electric buses across core transit routes.",
          sourceAttribution: "Based on user-supplied newsroom notes",
          suppliedFacts: ["Council voted Tuesday on bus electrification funding."],
          missingInformation: ["Total capital cost breakdown per vehicle"],
          unverifiedClaims: ["Exact timeline for final route completion"],
        },
        headline_generation: {
          alternativeHeadlines: ["H1", "H2", "H3", "H4", "H5"],
          shortHeadlines: ["Transit Plan Passes", "Electric Fleet Approved"],
          seoHeadlines: ["City Council Passes Electric Transit Plan"],
          newspaperHeadlines: ["Council Ratifies Urban Transit Electrification Measure"],
        },
        rewrite: {
          rewrittenTitle: "Council Approves Phased Transit Electrification",
          rewrittenContent:
            "On Tuesday, council lawmakers ratified funding to introduce electric buses across major corridors.",
          improvementsMade: ["Clarified active voice"],
          factPreservationNotes: ["Preserved Tuesday vote date"],
        },
        grammar_correction: {
          correctedText: "City lawmakers approved the transit budget on Tuesday.",
          readabilityNotes: "Fixed verb agreement and capitalization.",
          changes: [
            {
              original: "approves",
              corrected: "approved",
              reason: "Past tense consistency with Tuesday vote",
              category: "Grammar",
            },
          ],
        },
        seo_optimization: {
          seoTitle: "Municipal Council Approves Phased Transit Electrification Budget",
          metaDescription:
            "Lawmakers approve multi-phase funding to modernize municipal transit routes with electric buses starting next fiscal quarter.",
          focusKeyword: "transit electrification",
          secondaryKeywords: ["municipal budget", "electric buses"],
          suggestedSlug: "council-approves-transit-electrification-budget",
          readabilitySuggestions: ["Add subheadings for phase breakdown"],
          headlineSuggestions: ["Transit Electrification Budget Clears Vote"],
        },
        categorization: {
          mainCategory: "Politics",
          relevantTags: ["Governance", "Transit Policy"],
          keywords: ["council", "municipal budget"],
          newsTopic: "Urban Transportation Policy",
          geographicRelevance: "Municipal",
          reasoning: "Matches legislative council policy focus.",
        },
        translation: {
          headline: "મ્યુનિસિપલ કાઉન્સિલે ટ્રાન્ઝિટ ઇલેક્ટ્રિફિકેશન યોજના મંજૂર કરી",
          summary: "મંગળવારે કાઉન્સિલના સભ્યોએ ઇલેક્ટ્રિક બસ માટે ભંડોળ મંજૂર કર્યું.",
          content:
            "મંગળવારે મ્યુનિસિપલ અધિકારીઓએ ઇલેક્ટ્રિક ટ્રાન્ઝિટ બસો માટે ભંડોળ ફાળવવાનો નિર્ણય લીધો.",
          seoTitle: "ટ્રાન્ઝિટ ઇલેક્ટ્રિફિકેશન યોજના મંજૂર",
          seoDescription: "મ્યુનિસિપલ સભ્યોએ તબક્કાવાર ભંડોળ મંજૂર કર્યું.",
          translationNotes: "Preserved proper dates and institutional references.",
        },
        image_suggestion: {
          searchKeywords: ["electric city bus", "municipal council chamber"],
          suggestedDescriptions: ["Wide documentary shot of modern electric bus at civic terminal"],
          suggestedCaptions: ["Electric transit vehicle operating on city corridor (File photo / Licensed wire)."],
          suggestedAltText: "Electric municipal bus arriving at downtown transit stop",
          licensingReminder: "Verify wire license before print/web use.",
        },
      };

      return {
        provider: "mock-test",
        model: "mock-structured-v1",
        rawContent: JSON.stringify(payloads[operationType] || {}),
        usage: { promptTokens: 40, completionTokens: 60, totalTokens: 100 },
      };
    });

    // 1. News generation (Journalist)
    const genRes = await org1Journalist.client.request(
      "POST",
      "/api/ai/news/generate",
      {
        topic: "Council Transit Vote",
        sourceContent: "Council lawmakers voted Tuesday for electric bus funding.",
        newspaperId: newspaper.id,
        categoryId: politicsCat.id,
        language: "English",
        articleLength: "Medium",
        writingTone: "Professional",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(genRes.status, 200);
    assert.equal(genRes.body.data.generated.requiresHumanVerification, true);
    assert.equal(genRes.body.data.generated.isAiGenerated, true);
    assert.ok(genRes.body.data.generated.missingInformation.length >= 1);
    journalistHistoryId = genRes.body.data.meta.historyId;

    // 2. Headlines, Rewrite, Grammar, Categorize, Translate (Gujarati), Image Suggest
    assert.equal(
      (
        await org1Journalist.client.request(
          "POST",
          "/api/ai/headlines/generate",
          { content: "Council lawmakers voted Tuesday for electric bus funding across city." },
          { headers: { "x-organization-id": org1.id } }
        )
      ).status,
      200
    );

    assert.equal(
      (
        await org1Journalist.client.request(
          "POST",
          "/api/ai/rewrite",
          {
            title: "Transit Vote",
            content: "Council lawmakers voted Tuesday for electric bus funding across city.",
            writingTone: "Formal",
          },
          { headers: { "x-organization-id": org1.id } }
        )
      ).status,
      200
    );

    assert.equal(
      (
        await org1Journalist.client.request(
          "POST",
          "/api/ai/grammar",
          { text: "Officials approves budget on Tuesday for transit upgrades." },
          { headers: { "x-organization-id": org1.id } }
        )
      ).status,
      200
    );

    const catSuggestRes = await org1Journalist.client.request(
      "POST",
      "/api/ai/categorize",
      {
        newspaperId: newspaper.id,
        title: "Council Transit Plan",
        content: "Council lawmakers voted Tuesday for electric bus funding across city.",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(catSuggestRes.status, 200);
    assert.equal(catSuggestRes.body.data.categorization.matchedCategoryId, politicsCat.id);

    const translateRes = await org1Journalist.client.request(
      "POST",
      "/api/ai/translate",
      {
        headline: "Council Approves Transit Plan",
        summary: "Short transit summary.",
        content: "Council voted Tuesday on transit funding.",
        sourceLanguage: "English",
        targetLanguage: "Gujarati",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(translateRes.status, 200);
    assert.equal(translateRes.body.data.translation.targetLanguage, "Gujarati");

    assert.equal(
      (
        await org1Journalist.client.request(
          "POST",
          "/api/ai/images/suggest",
          { headline: "Council Approves Transit Plan" },
          { headers: { "x-organization-id": org1.id } }
        )
      ).status,
      200
    );

    // 3. SEO RBAC: Journalist blocked (403), Editor allowed (200)
    const jSeoRes = await org1Journalist.client.request(
      "POST",
      "/api/ai/seo/optimize",
      {
        title: "Council Approves Transit Plan",
        content: "Council lawmakers voted Tuesday for electric bus funding across city.",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(jSeoRes.status, 403);

    const eSeoRes = await org1Editor.client.request(
      "POST",
      "/api/ai/seo/optimize",
      {
        title: "Council Approves Transit Plan",
        content: "Council lawmakers voted Tuesday for electric bus funding across city.",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(eSeoRes.status, 200);
    assert.ok(eSeoRes.body.data.seo.scoring.totalScore > 0);
  });

  await t.test("Article saving enforces editorial review, stores separate translations, and detects org-scoped duplicates", async () => {
    // Attempting to publish directly via AI save must fail 400
    const bypassPublishRes = await org1Admin.client.request(
      "POST",
      "/api/ai/articles/save",
      {
        title: "Council Approves Transit Plan",
        content: "Council lawmakers voted Tuesday on transit.",
        status: ARTICLE_STATUSES.PUBLISHED,
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(bypassPublishRes.status, 400);

    // Save as Submitted with Gujarati translation stored separately
    const saveRes = await org1Journalist.client.request(
      "POST",
      "/api/ai/articles/save",
      {
        title: "Council Approves Municipal Transit Electrification Plan",
        summary: "Council voted Tuesday on transit funding.",
        content: "Full English news story content preserved.",
        newspaperId: newspaper.id,
        categoryId: politicsCat.id,
        language: "English",
        status: ARTICLE_STATUSES.SUBMITTED,
        translations: [
          {
            language: "Gujarati",
            title: "મ્યુનિસિપલ કાઉન્સિલે યોજના મંજૂર કરી",
            content: "ગુજરાતી અનુવાદ સામગ્રી.",
          },
        ],
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(saveRes.status, 201);
    savedAiArticleId = saveRes.body.data.article.id;
    assert.equal(saveRes.body.data.article.status, ARTICLE_STATUSES.SUBMITTED);
    assert.equal(saveRes.body.data.article.aiMetadata.isAiGenerated, true);
    assert.equal(saveRes.body.data.article.aiMetadata.requiresHumanVerification, true);
    assert.equal(saveRes.body.data.article.translations.length, 1);
    assert.equal(saveRes.body.data.article.title, "Council Approves Municipal Transit Electrification Plan");

    // Duplicate check detects matching article inside Org1
    const dupRes = await org1Editor.client.request(
      "POST",
      "/api/ai/duplicates/check",
      {
        title: "Council Approves Municipal Transit Electrification Plan",
        content: "Council voted Tuesday on transit funding.",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(dupRes.status, 200);
    assert.equal(dupRes.body.data.report.hasPotentialDuplicates, true);
    assert.equal(dupRes.body.data.report.duplicates[0].articleId, savedAiArticleId);

    // Org2 Admin duplicate check MUST NOT see Org1 articles (strict isolation)
    const org2DupRes = await org2Admin.client.request(
      "POST",
      "/api/ai/duplicates/check",
      {
        title: "Council Approves Municipal Transit Electrification Plan",
        content: "Council voted Tuesday on transit funding.",
      },
      { headers: { "x-organization-id": org2.id } }
    );
    assert.equal(org2DupRes.status, 200);
    assert.equal(org2DupRes.body.data.report.hasPotentialDuplicates, false);

    // Editor approves the AI-generated article -> editorial status transitions without fabricating Phase 10 verification sign-off
    const approveRes = await org1Editor.client.request(
      "PATCH",
      `/api/dashboard/articles/${savedAiArticleId}/status`,
      { status: ARTICLE_STATUSES.APPROVED },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(approveRes.status, 200);

    const dbArt = await Article.findById(savedAiArticleId);
    assert.equal(dbArt.status, ARTICLE_STATUSES.APPROVED);
    assert.equal(dbArt.aiMetadata.humanVerifiedAt, null);
    assert.equal(dbArt.aiMetadata.humanVerifiedBy, null);

    // Article hydration endpoint enforces tenant isolation
    const loadSameOrg = await org1Editor.client.request(
      "GET",
      `/api/ai/articles/${savedAiArticleId}`,
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(loadSameOrg.status, 200);
    assert.equal(loadSameOrg.body.data.article.translations.length, 1);

    const loadCrossOrg = await org2Admin.client.request(
      "GET",
      `/api/ai/articles/${savedAiArticleId}`,
      null,
      { headers: { "x-organization-id": org2.id } }
    );
    assert.equal(loadCrossOrg.status, 403);
  });

  await t.test("AI history isolation, Admin usage analytics & AI rate limiting work properly", async () => {
    // Journalist can inspect own history record
    const ownHist = await org1Journalist.client.request(
      "GET",
      `/api/ai/history/${journalistHistoryId}`,
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(ownHist.status, 200);

    // Editor & Journalist cannot view org usage or org-wide history scope (403)
    const jUsage = await org1Journalist.client.request(
      "GET",
      "/api/ai/usage",
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(jUsage.status, 403);

    const eOrgHist = await org1Editor.client.request(
      "GET",
      "/api/ai/history?scope=organization",
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(eOrgHist.status, 403);

    // Org2 Admin cannot access Org1 history record (403)
    const crossHist = await org2Admin.client.request(
      "GET",
      `/api/ai/history/${journalistHistoryId}`,
      null,
      { headers: { "x-organization-id": org2.id } }
    );
    assert.equal(crossHist.status, 403);

    // Org1 Admin sees organization AI usage metrics
    const adminUsage = await org1Admin.client.request(
      "GET",
      "/api/ai/usage",
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(adminUsage.status, 200);
    assert.ok(adminUsage.body.data.usage.totalOperations >= 8);
    assert.ok(adminUsage.body.data.usage.totalTokens > 0);

    // Rate limiting check (org1Admin has made 0 rate-limited AI POST calls so far)
    const prevRateMax = env.ai.rateLimitMax;
    env.ai.rateLimitMax = 1;
    try {
      const firstLimitCall = await org1Admin.client.request(
        "POST",
        "/api/ai/duplicates/check",
        { title: "Rate Limit Test One" },
        { headers: { "x-organization-id": org1.id } }
      );
      assert.equal(firstLimitCall.status, 200);

      const secondLimitCall = await org1Admin.client.request(
        "POST",
        "/api/ai/duplicates/check",
        { title: "Rate Limit Test Two" },
        { headers: { "x-organization-id": org1.id } }
      );
      assert.equal(secondLimitCall.status, 429);
    } finally {
      env.ai.rateLimitMax = prevRateMax;
    }
  });
});
