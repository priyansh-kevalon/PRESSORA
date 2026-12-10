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
import AiGenerationHistory from "../src/models/AiGenerationHistory.js";
import EditorialActivity from "../src/models/EditorialActivity.js";
import { LANGUAGES } from "../src/constants/languages.js";
import { setAiProviderTransportForTesting, invokeStructuredAi } from "../src/services/ai/aiProvider.js";
import { SUPPORTED_TRANSLATION_LANGUAGES } from "../src/services/ai/aiTranslationService.js";
import { buildAsciiSeoSlug } from "../src/services/ai/aiSeoService.js";
import { normalizeWords } from "../src/services/ai/aiDuplicateService.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_ai_phaseb_test";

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

  return { request, initCsrf: () => request("GET", "/api/auth/csrf-token") };
};

const registerUser = async (baseUrl, fullName, email, password) => {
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

let server;
let baseUrl;
let org1;
let org2;
let org1Admin;
let org1Editor;
let org1Journalist;
let org2Admin;

const clearCollections = async () => {
  await Promise.all([
    User.deleteMany({}),
    Organization.deleteMany({}),
    OrganizationMembership.deleteMany({}),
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

  const pw = "PhaseBTest!2026";
  org1Admin = await registerUser(baseUrl, "PhaseB Admin", "pb-admin@pressora.test", pw);
  org1Editor = await registerUser(baseUrl, "PhaseB Editor", "pb-editor@pressora.test", pw);
  org1Journalist = await registerUser(
    baseUrl,
    "PhaseB Journalist",
    "pb-journalist@pressora.test",
    pw
  );
  org2Admin = await registerUser(baseUrl, "PhaseB Org2", "pb-org2@pressora.test", pw);

  const org1Res = await org1Admin.client.request("POST", "/api/organizations", {
    name: "PhaseB Newsroom",
  });
  assert.equal(org1Res.status, 201);
  org1 = org1Res.body.data.organization;

  const org2Res = await org2Admin.client.request("POST", "/api/organizations", {
    name: "PhaseB Isolated Org2",
  });
  assert.equal(org2Res.status, 201);
  org2 = org2Res.body.data.organization;

  await OrganizationMembership.create([
    {
      organization: org1.id,
      user: org1Editor.user.id,
      role: USER_ROLES.EDITOR,
      status: MEMBERSHIP_STATUSES.ACTIVE,
      invitedBy: org1Admin.user.id,
    },
    {
      organization: org1.id,
      user: org1Journalist.user.id,
      role: USER_ROLES.JOURNALIST,
      status: MEMBERSHIP_STATUSES.ACTIVE,
      invitedBy: org1Admin.user.id,
    },
  ]);
});

test.after(async () => {
  setAiProviderTransportForTesting(null);
  await clearCollections();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
});

test("1. Translation language registry matches central 27-language catalog", async () => {
  assert.equal(SUPPORTED_TRANSLATION_LANGUAGES.length, LANGUAGES.length);
  assert.equal(SUPPORTED_TRANSLATION_LANGUAGES.length, 27);

  const statusRes = await org1Journalist.client.request("GET", "/api/ai/status", null, {
    headers: { "x-organization-id": org1.id },
  });
  assert.equal(statusRes.status, 200);
  const apiLangs = statusRes.body.data.supportedLanguages;
  assert.equal(apiLangs.length, 27);
  assert.ok(apiLangs.some((l) => l.code === "gu" && l.name === "Gujarati"));
  assert.ok(apiLangs.some((l) => l.code === "hi" && l.name === "Hindi"));
  assert.ok(apiLangs.some((l) => l.code === "ur" && l.direction === "rtl"));
  assert.ok(apiLangs.some((l) => l.code === "ta" && l.name === "Tamil"));
});

test("2. Prompts carry language/script/code metadata, output limits apply, and non-Latin SEO slugs fall back to valid ASCII", async () => {
  // Direct unit check for buildAsciiSeoSlug
  const gujFallbackSlug = buildAsciiSeoSlug({
    rawSlug: "અમદાવાદ-મેટ્રો-વિસ્તરણ",
    seoTitle: "અમદાવાદ મેટ્રો વિસ્તરણ યોજના",
    title: "અમદાવાદ મેટ્રો વિસ્તરણ",
    focusKeyword: "અમદાવાદ મેટ્રો",
    secondaryKeywords: ["મેટ્રો", "ગુજરાત"],
    languageCode: "gu",
  });
  assert.match(gujFallbackSlug, /^gu-story-[a-f0-9]{8}$/);

  const transliteratedSlug = buildAsciiSeoSlug({
    rawSlug: "Ahmedabad Metro Phase 2 Expansion!",
    seoTitle: "અમદાવાદ મેટ્રો",
    languageCode: "gu",
  });
  assert.equal(transliteratedSlug, "ahmedabad-metro-phase-2-expansion");

  const capturedCalls = [];
  const prevMaxTokens = env.ai.maxOutputTokens;
  env.ai.maxOutputTokens = 3200;

  setAiProviderTransportForTesting(async (params) => {
    capturedCalls.push(params);
    if (params.operationType === "news_generation") {
      return {
        provider: "openai",
        model: "gpt-4o-mini",
        rawContent: JSON.stringify({
          headline: "ગુજરાત ટેક કોરિડોર વિસ્તરણ",
          alternativeHeadlines: ["વૈકલ્પિક શીર્ષક"],
          summary: "સરકારી નોંધ મુજબ નવી ટેક યોજના જાહેર કરવામાં આવી છે.",
          content: "વિગતવાર ગુજરાતી સમાચાર અહેવાલ.\n\nબીજો ફકરો.",
          suggestedCategory: "Technology",
          suggestedKeywords: ["ગુજરાત", "ટેકનોલોજી"],
          seoTitle: "ગુજરાત ટેક કોરિડોર",
          seoDescription: "ગુજરાત ટેક યોજના અંગે માહિતી.",
          sourceAttribution: "Official notes",
          suppliedFacts: ["યોજના જાહેર"],
          missingInformation: [],
          unverifiedClaims: [],
        }),
      };
    }
    if (params.operationType === "translation") {
      return {
        provider: "openai",
        model: "gpt-4o-mini",
        rawContent: JSON.stringify({
          headline: "گجرات ٹیک کوریڈور کی توسیع",
          summary: "اردو خلاصہ۔",
          content: "تفصیلی اردو ترجمہ۔\n\nدوسرا پیراگراف۔",
          seoTitle: "گجرات ٹیک کوریڈور",
          seoDescription: "اردو SEO تفصیل۔",
          translationNotes: "Proper nouns preserved.",
        }),
      };
    }
    if (params.operationType === "seo_optimization") {
      return {
        provider: "openai",
        model: "gpt-4o-mini",
        rawContent: JSON.stringify({
          seoTitle: "हिन्दी समाचार शीर्षक परीक्षण",
          metaDescription: "हिन्दी समाचार विवरण।",
          focusKeyword: "हिन्दी समाचार",
          secondaryKeywords: ["भारत", "विकास"],
          suggestedSlug: "हिन्दी-समाचार-शीर्षक",
          readabilitySuggestions: ["स्पष्ट शीर्षक"],
          headlineSuggestions: ["वैकल्पिक हिन्दी शीर्षक"],
        }),
      };
    }
    throw new Error(`Unexpected op: ${params.operationType}`);
  });

  try {
    const genRes = await org1Journalist.client.request(
      "POST",
      "/api/ai/news/generate",
      {
        topic: "Gujarat technology corridor expansion",
        language: "Gujarati",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(genRes.status, 200);
    assert.equal(capturedCalls[0].maxOutputTokens, 3200);
    assert.match(capturedCalls[0].userPrompt, /Gujarati \(code: gu, script: Gujarati, direction: LTR\)/);

    const trRes = await org1Journalist.client.request(
      "POST",
      "/api/ai/translate",
      {
        headline: "ગુજરાત ટેક કોરિડોર વિસ્તરણ",
        content: "વિગતવાર ગુજરાતી સમાચાર અહેવાલ.",
        sourceLanguage: "Gujarati",
        targetLanguage: "Urdu",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(trRes.status, 200);
    assert.equal(trRes.body.data.translation.sourceLanguageCode, "gu");
    assert.equal(trRes.body.data.translation.targetLanguageCode, "ur");
    assert.match(capturedCalls[1].userPrompt, /Urdu \(code: ur, script: Arabic, direction: RTL\)/);

    const seoRes = await org1Editor.client.request(
      "POST",
      "/api/ai/seo/optimize",
      {
        title: "हिन्दी समाचार शीर्षक",
        content: "भारत में नए बुनियादी ढांचे का विस्तार किया गया है।",
        language: "Hindi",
      },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(seoRes.status, 200);
    assert.match(seoRes.body.data.seo.suggestedSlug, /^hi-story-[a-f0-9]{8}$/);
  } finally {
    env.ai.maxOutputTokens = prevMaxTokens;
    setAiProviderTransportForTesting(null);
  }
});

test("3. LanguageCode persistence, multi-translation normalization, and workflow-safe PATCH concurrency", async () => {
  // Invalid languageCode rejected cleanly
  const badLangSave = await org1Journalist.client.request(
    "POST",
    "/api/ai/articles/save",
    {
      title: "Bad Code Draft",
      content: "Body content here.",
      language: "Gujarati",
      languageCode: "xx-invalid",
    },
    { headers: { "x-organization-id": org1.id } }
  );
  assert.equal(badLangSave.status, 400);

  // Create AI Draft with Gujarati derived languageCode ("gu") and 1 initial translation
  const saveRes = await org1Journalist.client.request(
    "POST",
    "/api/ai/articles/save",
    {
      title: "ગુજરાત ડિજિટલ સમાચાર",
      summary: "સારાંશ અહેવાલ.",
      content: "ગુજરાતમાં નવી ડિજિટલ પહેલ શરૂ થઈ.",
      language: "Gujarati",
      status: ARTICLE_STATUSES.DRAFT,
      translations: [
        {
          language: "Hindi",
          title: "गुजरात डिजिटल समाचार",
          summary: "हिन्दी सारांश।",
          content: "गुजरात में नई डिजिटल पहल शुरू हुई।",
        },
      ],
    },
    { headers: { "x-organization-id": org1.id } }
  );
  assert.equal(saveRes.status, 201);
  const article = saveRes.body.data.article;
  assert.equal(article.language, "Gujarati");
  assert.equal(article.languageCode, "gu");
  assert.equal(article.workflowVersion, 0);
  assert.equal(article.translations.length, 1);
  assert.equal(article.translations[0].languageCode, "hi");
  assert.ok(article.translations[0].translatedBy);

  const originalHindiTimestamp = article.translations[0].updatedAt;

  // Attempting to send workflow status in PATCH must fail 400
  const badStatusPatch = await org1Journalist.client.request(
    "PATCH",
    `/api/ai/articles/${article.id}`,
    {
      title: "Updated Headline",
      status: ARTICLE_STATUSES.APPROVED,
      expectedVersion: 0,
    },
    { headers: { "x-organization-id": org1.id } }
  );
  assert.equal(badStatusPatch.status, 400);

  // Valid PATCH updates content, updates language/languageCode, and merges NEW Urdu translation while preserving existing Hindi translation
  const patchRes = await org1Journalist.client.request(
    "PATCH",
    `/api/ai/articles/${article.id}`,
    {
      title: "ગુજરાત અને ભારત ડિજિટલ અહેવાલ",
      language: "Marathi",
      expectedVersion: 0,
      translations: [
        {
          language: "Urdu",
          title: "گجرات ڈیجیٹل خبریں",
          summary: "اردو خلاصہ۔",
          content: "تفصیلی اردو متن۔",
        },
      ],
    },
    { headers: { "x-organization-id": org1.id } }
  );
  assert.equal(patchRes.status, 200);
  const updated = patchRes.body.data.article;
  assert.equal(updated.workflowVersion, 1);
  assert.equal(updated.status, ARTICLE_STATUSES.DRAFT);
  assert.equal(updated.language, "Marathi");
  assert.equal(updated.languageCode, "mr");
  assert.equal(updated.translations.length, 2);

  const hindiEntry = updated.translations.find((t) => t.language === "Hindi");
  const urduEntry = updated.translations.find((t) => t.language === "Urdu");
  assert.ok(hindiEntry);
  assert.equal(hindiEntry.updatedAt, originalHindiTimestamp);
  assert.ok(urduEntry);
  assert.equal(urduEntry.languageCode, "ur");
  assert.equal(String(urduEntry.translatedBy), org1Journalist.user.id);

  // Stale expectedVersion returns 409 conflict
  const stalePatch = await org1Journalist.client.request(
    "PATCH",
    `/api/ai/articles/${article.id}`,
    {
      title: "Should Conflict",
      expectedVersion: 0,
    },
    { headers: { "x-organization-id": org1.id } }
  );
  assert.equal(stalePatch.status, 409);

  // Canonical submission works cleanly with updated workflowVersion
  const submitRes = await org1Journalist.client.request(
    "POST",
    `/api/articles/${article.id}/submit`,
    { expectedVersion: 1 },
    { headers: { "x-organization-id": org1.id } }
  );
  assert.equal(submitRes.status, 200);
  assert.equal(submitRes.body.data.article.status, ARTICLE_STATUSES.SUBMITTED);
});

test("4. Duplicate detection preserves Gujarati, Hindi, Urdu & Arabic Unicode words and organization isolation", async () => {
  const gujWords = normalizeWords("ગુજરાત ડિજિટલ સમાચાર વિકાસ");
  assert.deepEqual(gujWords, ["ગુજરાત", "ડિજિટલ", "સમાચાર", "વિકાસ"]);

  const hinWords = normalizeWords("भारत डिजिटल बुनियादी ढांचा विकास");
  assert.deepEqual(hinWords, ["भारत", "डिजिटल", "बुनियादी", "ढांचा", "विकास"]);

  const urWords = normalizeWords("گجرات ڈیجیٹل خبریں اور ترقی");
  assert.deepEqual(urWords, ["گجرات", "ڈیجیٹل", "خبریں", "اور", "ترقی"]);

  const arWords = normalizeWords("أخبار التكنولوجيا والبنية التحتية");
  assert.deepEqual(arWords, ["أخبار", "التكنولوجيا", "والبنية", "التحتية"]);

  // Save a Hindi + Urdu + Arabic test draft to verify end-to-end multilingual lexical matching
  await org1Journalist.client.request(
    "POST",
    "/api/ai/articles/save",
    {
      title: "भारत डिजिटल समाचार और گجرات خبریں أخبار التكنولوجيا",
      content: "भारत में बुनियादी ढांचे اور التكنولوجيا کی ترقی جاری ہے۔",
      language: "Hindi",
    },
    { headers: { "x-organization-id": org1.id } }
  );

  for (const query of [
    {
      title: "ગુજરાત અને ભારત ડિજિટલ અહેવાલ",
      content: "ગુજરાતમાં નવી ડિજિટલ પહેલ શરૂ થઈ.",
    },
    {
      title: "भारत डिजिटल समाचार",
      content: "भारत में बुनियादी ढांचे का विस्तार।",
    },
    {
      title: "گجرات خبریں",
      content: "ترقی جاری ہے۔",
    },
    {
      title: "أخبار التكنولوجيا",
      content: "التكنولوجيا والبنية التحتية.",
    },
  ]) {
    const dupSameOrg = await org1Editor.client.request(
      "POST",
      "/api/ai/duplicates/check",
      query,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(dupSameOrg.status, 200);
    assert.equal(dupSameOrg.body.data.report.hasPotentialDuplicates, true);

    const dupOtherOrg = await org2Admin.client.request(
      "POST",
      "/api/ai/duplicates/check",
      query,
      { headers: { "x-organization-id": org2.id } }
    );
    assert.equal(dupOtherOrg.status, 200);
    assert.equal(dupOtherOrg.body.data.report.hasPotentialDuplicates, false);
  }
});

test("5. Translation attribution enforces auth userId, backfills legacy translations[].languageCode, and rejects spoofed translatedBy", async () => {
  // Seed legacy article missing languageCode on root and translations[] directly in MongoDB
  const legacyDoc = await Article.create({
    organization: org1.id,
    author: org1Journalist.user.id,
    title: "Legacy Story Missing Translation LanguageCode",
    content: "Legacy body content.",
    language: "English",
    status: ARTICLE_STATUSES.DRAFT,
    workflowVersion: 0,
    translations: [
      {
        language: "Gujarati",
        title: "જૂનું ગુજરાતી શીર્ષક",
        content: "જૂનો અનુવાદ.",
        translatedBy: org1Journalist.user.id,
      },
    ],
  });

  // 1) Hydrating legacy article via GET /api/ai/articles/:id backfills languageCode on root & translations
  const hydrateRes = await org1Editor.client.request(
    "GET",
    `/api/ai/articles/${legacyDoc._id}`,
    null,
    { headers: { "x-organization-id": org1.id } }
  );
  assert.equal(hydrateRes.status, 200);
  assert.equal(hydrateRes.body.data.article.languageCode, "en");
  assert.equal(hydrateRes.body.data.article.translations[0].languageCode, "gu");

  // 2) Singular translation PATCH enforces authenticated userId (ignores spoofed translatedBy) & increments workflowVersion
  const patchRes = await org1Editor.client.request(
    "PATCH",
    `/api/ai/articles/${legacyDoc._id}`,
    {
      expectedVersion: 0,
      translation: {
        language: "Hindi",
        languageCode: "hi",
        title: "नया हिन्दी अनुवाद",
        content: "हिन्दी सामग्री।",
        translatedBy: org1Admin.user.id, // Attempt to spoof actor
      },
    },
    { headers: { "x-organization-id": org1.id } }
  );
  assert.equal(patchRes.status, 200);
  assert.equal(patchRes.body.data.article.workflowVersion, 1);
  assert.equal(patchRes.body.data.article.translations.length, 2);

  const hindiTr = patchRes.body.data.article.translations.find(
    (t) => t.language === "Hindi"
  );
  assert.ok(hindiTr);
  assert.equal(hindiTr.languageCode, "hi");
  assert.equal(String(hindiTr.translatedBy), org1Editor.user.id);
});

test("6. HTTP-level OpenAI & Gemini provider serialization sends max_tokens / maxOutputTokens", async () => {
  setAiProviderTransportForTesting(null);
  const originalFetch = globalThis.fetch;
  const prevAi = { ...env.ai };
  const recordedRequests = [];

  globalThis.fetch = async (url, init = {}) => {
    recordedRequests.push({
      url: String(url),
      headers: init.headers,
      body: JSON.parse(init.body || "{}"),
    });

    if (String(url).includes("generativelanguage.googleapis.com")) {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify({ ok: true }) }],
              },
            },
          ],
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ ok: true }) } }],
        usage: { prompt_tokens: 12, completion_tokens: 6, total_tokens: 18 },
      }),
      { status: 200, headers: { "content-type": "application/json" } }
    );
  };

  try {
    env.ai = {
      ...prevAi,
      provider: "openai",
      apiKey: "test-openai-key",
      model: "gpt-4o-mini",
      baseUrl: "",
      maxOutputTokens: 2048,
      maxRetries: 0,
    };

    const openAiRes = await invokeStructuredAi({
      operationType: "test_openai",
      systemPrompt: "Sys",
      userPrompt: "User",
    });
    assert.deepEqual(openAiRes.data, { ok: true });
    assert.equal(recordedRequests[0].body.max_tokens, 2048);

    env.ai = {
      ...prevAi,
      provider: "gemini",
      apiKey: "test-gemini-key",
      model: "gemini-2.5-flash",
      baseUrl: "",
      maxOutputTokens: 3072,
      maxRetries: 0,
    };

    const geminiRes = await invokeStructuredAi({
      operationType: "test_gemini",
      systemPrompt: "Sys",
      userPrompt: "User",
    });
    assert.deepEqual(geminiRes.data, { ok: true });
    assert.equal(recordedRequests[1].body.generationConfig.maxOutputTokens, 3072);
  } finally {
    globalThis.fetch = originalFetch;
    env.ai = prevAi;
  }
});
