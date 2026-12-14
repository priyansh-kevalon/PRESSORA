import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import reactPlugin from "@vitejs/plugin-react";
import { createServer as createViteServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

const {
  buildArticleCreatePayload,
  buildArticleQueryParams,
  buildArticleUpdatePayload,
  deriveArticleGeoContext,
  filterArticlesByBharatMeta,
  resolveLanguageSelection,
} = await import("../src/utils/bharatMeta.js");

let viteServer;
let fetchIndiaStates;
let fetchIndiaDistricts;
let fetchLanguages;
let authApiClient;
let RecentArticlesTable;
let AiArticleEditorPanel;

test.before(async () => {
  const mockRouterPlugin = {
    name: "mock-router-ssr-article",
    enforce: "pre",
    resolveId(id) {
      if (id === "react-router-dom") return "/__mock-router-dom-article.js";
      return null;
    },
    load(id) {
      if (id === "/__mock-router-dom-article.js") {
        return `
          import React from "react";
          export const Link = ({ to, children, ...props }) => React.createElement("a", { href: to, ...props }, children);
          export const useNavigate = () => () => {};
          export const useParams = () => ({ articleId: "art-1" });
          export const useSearchParams = () => [new URLSearchParams(), () => {}];
        `;
      }
      return null;
    },
  };

  viteServer = await createViteServer({
    root: frontendRoot,
    configFile: false,
    cacheDir: null,
    plugins: [mockRouterPlugin, reactPlugin()],
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    ssr: { noExternal: ["react-router-dom"] },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
  });

  ({ fetchIndiaStates, fetchIndiaDistricts, fetchLanguages } =
    await viteServer.ssrLoadModule("/src/services/metaService.js"));
  ({ authApiClient } = await viteServer.ssrLoadModule("/src/services/apiClient.js"));

  RecentArticlesTable = (
    await viteServer.ssrLoadModule("/src/components/dashboard/RecentArticlesTable.jsx")
  ).default;
  AiArticleEditorPanel = (
    await viteServer.ssrLoadModule("/src/components/dashboard/AiArticleEditorPanel.jsx")
  ).default;

  // Verify updated Article & AI Newsroom pages compile cleanly in Vite SSR
  await viteServer.ssrLoadModule("/src/components/dashboard/CreateArticleModal.jsx");
  await viteServer.ssrLoadModule("/src/pages/DashboardArticlesPage.jsx");
  await viteServer.ssrLoadModule("/src/pages/ArticleWorkflowWorkspacePage.jsx");
  await viteServer.ssrLoadModule("/src/pages/AiNewsroomPage.jsx");
  await viteServer.ssrLoadModule("/src/components/dashboard/AiNewsroomPanels.jsx");
});

test.after(async () => {
  await viteServer?.close();
});

test("1. metaService loads states, dynamic districts, and languages for Article & AI workflows", async () => {
  const originalGet = authApiClient.get;
  authApiClient.get = async (url) => {
    if (url === "/meta/india/states") {
      return { data: { states: [{ code: "KA", name: "Karnataka" }] } };
    }
    if (url === "/meta/india/states/KA/districts") {
      return { data: { districts: [{ code: "KA-BLR", name: "Bengaluru Urban" }] } };
    }
    if (url === "/meta/languages") {
      return { data: { languages: [{ code: "kn", name: "Kannada", nativeName: "ಕನ್ನಡ", script: "Kannada" }] } };
    }
    return { data: {} };
  };

  try {
    const [sRes, dRes, lRes] = await Promise.all([
      fetchIndiaStates(),
      fetchIndiaDistricts("KA"),
      fetchLanguages(),
    ]);
    assert.equal(sRes.data.states[0].name, "Karnataka");
    assert.equal(dRes.data.districts[0].name, "Bengaluru Urban");
    assert.equal(lRes.data.languages[0].code, "kn");
  } finally {
    authApiClient.get = originalGet;
  }
});

test("2. Language selection and Article create/update payload mapping send only backend-supported fields", () => {
  const catalog = [
    { code: "kn", name: "Kannada", script: "Kannada" },
    { code: "hi", name: "Hindi", script: "Devanagari" },
  ];

  assert.deepEqual(resolveLanguageSelection("kn", catalog), {
    language: "Kannada",
    languageCode: "kn",
  });
  assert.deepEqual(resolveLanguageSelection("Hindi", catalog), {
    language: "Hindi",
    languageCode: "hi",
  });
  // Preserves custom/legacy language safely without failing
  assert.deepEqual(resolveLanguageSelection("Bhojpuri", catalog), {
    language: "Bhojpuri",
    languageCode: "",
  });

  const createPayload = buildArticleCreatePayload({
    title: "  Metro Rail Phase 2 Opens  ",
    section: "Infrastructure",
    language: "Kannada",
    newspaperId: "np-ka-1",
    categoryId: "cat-1",
    summary: "Short summary.",
    content: "Body paragraphs.",
    status: "Submitted",
  });

  assert.equal(createPayload.language, "Kannada");
  assert.equal(createPayload.languageCode, "kn");
  assert.equal(createPayload.status, "Submitted");
  assert.equal("distribution" in createPayload, false);
  assert.equal("state" in createPayload, false);
  assert.equal("district" in createPayload, false);

  assert.equal(
    buildArticleCreatePayload({ title: "Eng", language: "English" }).languageCode,
    "en"
  );
  assert.equal(
    buildArticleCreatePayload({ title: "Guj", language: "Gujarati", languageCode: "gu" })
      .languageCode,
    "gu"
  );
  assert.equal(
    "languageCode" in buildArticleCreatePayload({ title: "Legacy", language: "Bhojpuri" }),
    false
  );

  const updatePayload = buildArticleUpdatePayload({
    title: "Updated Headline",
    section: "Metro",
    language: "Hindi",
    languageCode: "hi",
    summary: "Updated deck",
    content: "Updated body",
    expectedVersion: 3,
  });

  assert.equal(updatePayload.expectedVersion, 3);
  assert.equal(updatePayload.language, "Hindi");
  assert.equal(updatePayload.languageCode, "hi");
  assert.equal("distribution" in updatePayload, false);
  assert.equal(
    "languageCode" in buildArticleUpdatePayload({ title: "Legacy", language: "Bhojpuri" }),
    false
  );
});

test("3. Article geo context & client filtering safely resolve linked Newspaper State/District and support legacy articles", () => {
  const newspapersById = {
    "np-gj": {
      id: "np-gj",
      name: "Amdavad Times",
      distribution: { state: "Gujarat", district: "Ahmedabad", city: "Ahmedabad" },
    },
    "np-mh": {
      id: "np-mh",
      name: "Pune Kesari",
      distribution: { state: "Maharashtra", district: "Pune", city: "Pune" },
    },
  };

  const articles = [
    {
      id: "art-1",
      title: "Sabarmati Riverfront Solar",
      language: "Gujarati",
      newspaper: { id: "np-gj", name: "Amdavad Times" },
      status: "Draft",
    },
    {
      id: "art-2",
      title: "Pune Tech Summit",
      language: "Marathi",
      newspaper: { id: "np-mh", name: "Pune Kesari" },
      status: "Submitted",
    },
    {
      id: "art-legacy",
      title: "Legacy Organization Piece",
      language: "English",
      newspaper: null,
      status: "Approved",
    },
  ];

  // Query params remain strictly backend-compatible
  assert.deepEqual(
    buildArticleQueryParams({
      search: "Solar",
      status: "Draft",
      mineOnly: true,
      newspaperId: "np-gj",
    }),
    { limit: 50, search: "Solar", status: "Draft", mine: true, newspaperId: "np-gj" }
  );

  // Geo context resolution & legacy fallback
  assert.equal(deriveArticleGeoContext(articles[0], newspapersById).state, "Gujarat");
  assert.equal(deriveArticleGeoContext(articles[0], newspapersById).district, "Ahmedabad");
  assert.equal(deriveArticleGeoContext(articles[2], newspapersById).summary, "Organization-wide");

  // Client filters match primary language (name or ISO code), state, and district
  assert.equal(filterArticlesByBharatMeta(articles, { language: "gu", newspapersById }).length, 1);
  assert.equal(
    filterArticlesByBharatMeta(articles, {
      state: "Maharashtra",
      district: "Pune",
      newspapersById,
    })[0].id,
    "art-2"
  );
  // Resetting district when state changes returns all matching state articles
  assert.equal(
    filterArticlesByBharatMeta(articles, { state: "Gujarat", district: "", newspapersById }).length,
    1
  );
});

test("4. RecentArticlesTable & AiArticleEditorPanel render Bharat languages, geo tags, and workflow controls cleanly", () => {
  const newspapersById = {
    "np-gj": {
      id: "np-gj",
      name: "Amdavad Times",
      distribution: { state: "Gujarat", district: "Ahmedabad" },
    },
  };

  const htmlTable = renderToStaticMarkup(
    React.createElement(RecentArticlesTable, {
      articles: [
        {
          id: "art-1",
          title: "Kutch Renewable Hub",
          section: "Energy",
          language: "Gujarati",
          translationsCount: 2,
          newspaper: { id: "np-gj", name: "Amdavad Times" },
          status: "Draft",
          workflowVersion: 0,
          revisionNumber: 1,
          author: { id: "u-1", fullName: "Reporter One" },
          updatedAt: "2026-12-09T00:00:00Z",
        },
        {
          id: "art-leg",
          title: "Legacy Story",
          section: "General",
          language: "English",
          newspaper: null,
          status: "Published",
          workflowVersion: 4,
          revisionNumber: 2,
          author: { id: "u-1", fullName: "Reporter One" },
          updatedAt: "2026-12-08T00:00:00Z",
        },
      ],
      role: "Journalist",
      currentUserId: "u-1",
      hasOrganization: true,
      newspapersById,
      onWorkflowAction: () => {},
    })
  );

  assert.match(htmlTable, /Kutch Renewable Hub/);
  assert.match(htmlTable, /Gujarati \(gu\)/);
  assert.match(htmlTable, /Ahmedabad, Gujarat/);
  assert.match(htmlTable, /2 translation\(s\)/);
  assert.match(htmlTable, /Edit in AI Newsroom/);
  assert.match(htmlTable, /Legacy Story/);

  const htmlAiEditor = renderToStaticMarkup(
    React.createElement(AiArticleEditorPanel, {
      draft: {
        title: "Tamil Tech Story",
        summary: "Summary",
        content: "Body",
        language: "Tamil",
        section: "Technology",
        seoMetadata: {},
        featuredImage: {},
        aiMetadata: {},
        translations: [],
      },
      onChangeDraft: () => {},
      newspapers: [{ id: "np-tn", name: "Chennai Daily" }],
      categories: [],
    })
  );

  assert.match(htmlAiEditor, /Tamil Tech Story/);
  assert.match(htmlAiEditor, /value="Tamil"/);
});

test("5. AiArticleEditorPanel applies dir='rtl' for Arabic/Urdu and dir='ltr' for English/Gujarati, while RecentArticlesTable shows populated newspaper region without newspapersById", () => {
  for (const rtlLang of ["Arabic", "Urdu"]) {
    const rtlHtml = renderToStaticMarkup(
      React.createElement(AiArticleEditorPanel, {
        draft: {
          title: "RTL Headline",
          summary: "RTL Summary",
          content: "RTL Content",
          language: rtlLang,
          section: "World",
          seoMetadata: {},
          featuredImage: {},
          aiMetadata: {},
          translations: [],
        },
        onChangeDraft: () => {},
        newspapers: [],
        categories: [],
      })
    );
    const rtlMatches = rtlHtml.match(/dir="rtl"/g) || [];
    assert.ok(
      rtlMatches.length >= 3,
      `Expected Headline, Summary, and Body inputs to have dir="rtl" for ${rtlLang}`
    );
  }

  for (const ltrLang of ["English", "Gujarati"]) {
    const ltrHtml = renderToStaticMarkup(
      React.createElement(AiArticleEditorPanel, {
        draft: {
          title: "LTR Headline",
          summary: "LTR Summary",
          content: "LTR Content",
          language: ltrLang,
          section: "General",
          seoMetadata: {},
          featuredImage: {},
          aiMetadata: {},
          translations: [],
        },
        onChangeDraft: () => {},
        newspapers: [],
        categories: [],
      })
    );
    assert.doesNotMatch(ltrHtml, /dir="rtl"/);
    assert.match(ltrHtml, /dir="ltr"/);
  }

  // Review Queue style: RecentArticlesTable called WITHOUT newspapersById relies on populated article.newspaper.distribution
  const queueHtml = renderToStaticMarkup(
    React.createElement(RecentArticlesTable, {
      articles: [
        {
          id: "art-gj-populated",
          title: "Gujarat Tech Corridor",
          section: "Technology",
          language: "English",
          newspaper: {
            id: "np-gj-1",
            name: "Gujarat Daily Samachar",
            slug: "gujarat-daily-samachar",
            region: "",
            distribution: { state: "Gujarat", district: "Ahmedabad", districtCode: "ahmedabad" },
          },
          status: "Submitted",
          workflowVersion: 1,
          revisionNumber: 1,
          author: { id: "u-admin", fullName: "Admin User" },
          updatedAt: "2026-12-09T00:00:00Z",
        },
        {
          id: "art-unassigned-region",
          title: "Unregionalized Paper Story",
          section: "General",
          language: "English",
          newspaper: {
            id: "np-plain",
            name: "Plain Daily",
            slug: "plain-daily",
            region: "",
            distribution: {},
          },
          status: "Submitted",
          workflowVersion: 1,
          revisionNumber: 1,
          author: { id: "u-admin", fullName: "Admin User" },
          updatedAt: "2026-12-09T00:00:00Z",
        },
      ],
      role: "Editor",
      currentUserId: "u-editor",
      hasOrganization: true,
      onWorkflowAction: () => {},
    })
  );

  assert.match(queueHtml, /Ahmedabad, Gujarat/);
  assert.match(queueHtml, /Plain Daily \(All Regions\)/);
  assert.doesNotMatch(queueHtml, /Gujarat Daily Samachar \(All Regions\)/);
});
