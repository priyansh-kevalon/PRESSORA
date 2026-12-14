import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import reactPlugin from "@vitejs/plugin-react";
import { createServer as createViteServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = path.resolve(__dirname, "..");

const {
  buildAdminBharatSummary,
  buildEditorialBharatBreakdown,
  buildJournalistBharatInsights,
  buildOrganizationBharatProfile,
  filterArticlesByBharatMeta,
  filterNewspapersByBharatMeta,
} = await import("../src/utils/bharatMeta.js");

let viteServer;
let RouterComponent;
let AdminDashboardWorkspace;
let EditorDashboardWorkspace;
let JournalistDashboardWorkspace;
let BharatFilterBar;
let fetchIndiaStates;
let fetchIndiaDistricts;
let fetchLanguages;
let authApiClient;
let PERMISSIONS;
let hasRolePermission;

const renderWithRouter = (element, initialEntry = "/dashboard") =>
  renderToStaticMarkup(
    React.createElement(RouterComponent, { initialEntries: [initialEntry] }, element)
  );

test.before(async () => {
  viteServer = await createViteServer({
    root: FRONTEND_ROOT,
    configFile: false,
    cacheDir: null,
    plugins: [reactPlugin()],
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    resolve: {
      alias: {
        "react-router-dom": path.join(
          FRONTEND_ROOT,
          "node_modules/react-router-dom/dist/index.mjs"
        ),
        "react-router": path.join(
          FRONTEND_ROOT,
          "node_modules/react-router/dist/development/index.mjs"
        ),
      },
    },
    ssr: { noExternal: ["react-router-dom", "react-router"] },
  });

  const rr = await viteServer.ssrLoadModule("react-router-dom");
  RouterComponent = rr.MemoryRouter;

  ({ fetchIndiaStates, fetchIndiaDistricts, fetchLanguages } =
    await viteServer.ssrLoadModule("/src/services/metaService.js"));
  ({ authApiClient } = await viteServer.ssrLoadModule("/src/services/apiClient.js"));
  ({ PERMISSIONS, hasRolePermission } = await viteServer.ssrLoadModule(
    "/src/utils/permissions.js"
  ));

  AdminDashboardWorkspace = (
    await viteServer.ssrLoadModule(
      "/src/components/dashboard/AdminDashboardWorkspace.jsx"
    )
  ).default;
  EditorDashboardWorkspace = (
    await viteServer.ssrLoadModule(
      "/src/components/dashboard/EditorDashboardWorkspace.jsx"
    )
  ).default;
  JournalistDashboardWorkspace = (
    await viteServer.ssrLoadModule(
      "/src/components/dashboard/JournalistDashboardWorkspace.jsx"
    )
  ).default;
  BharatFilterBar = (
    await viteServer.ssrLoadModule(
      "/src/components/dashboard/BharatFilterBar.jsx"
    )
  ).default;

  // Verify updated wrapper & organization settings pages compile cleanly
  await viteServer.ssrLoadModule("/src/components/dashboard/NewsroomOverviewDashboard.jsx");
  await viteServer.ssrLoadModule("/src/pages/OrganizationSettingsPage.jsx");
  await viteServer.ssrLoadModule("/src/hooks/useBharatMetaFilters.js");
});

test.after(async () => {
  await viteServer?.close();
});

const SAMPLE_NEWSPAPERS = [
  {
    id: "np-gj",
    name: "Gujarat Lokpatra",
    language: "Gujarati",
    languageCode: "gu",
    supportedLanguages: ["gu", "hi", "en"],
    distribution: {
      country: "India",
      state: "Gujarat",
      stateCode: "GJ",
      district: "Ahmedabad",
      districtCode: "GJ-AMD",
      coverageType: "district",
    },
  },
  {
    id: "np-mh",
    name: "Pune Civic Chronicle",
    language: "Marathi",
    languageCode: "mr",
    supportedLanguages: ["mr", "en"],
    distribution: {
      country: "India",
      state: "Maharashtra",
      stateCode: "MH",
      district: "Pune",
      districtCode: "MH-PUN",
      coverageType: "district",
    },
  },
  {
    id: "np-legacy",
    name: "Legacy National Daily",
    region: "National",
    // Missing languageCode, supportedLanguages, and distribution
  },
];

test("1. Admin analytics compute Newspapers by State/UT, Primary Language, Supported Languages & legacy fallbacks", () => {
  const summary = buildAdminBharatSummary(SAMPLE_NEWSPAPERS);
  assert.equal(summary.totalNewspapers, 3);
  assert.equal(summary.coveredStatesCount, 2);
  assert.equal(summary.coveredDistrictsCount, 2);
  assert.equal(summary.newspapersByState[0].count, 1);

  const states = summary.newspapersByState.map((s) => s.state);
  assert.ok(states.includes("Gujarat"));
  assert.ok(states.includes("Maharashtra"));
  assert.ok(states.includes("National"));

  const langCodes = summary.supportedLanguages.map((l) => l.code);
  assert.ok(langCodes.includes("gu"));
  assert.ok(langCodes.includes("hi"));
  assert.ok(langCodes.includes("mr"));
  assert.ok(langCodes.includes("en"));

  // Legacy empty array gracefully degrades
  const empty = buildAdminBharatSummary([]);
  assert.equal(empty.totalNewspapers, 0);
  assert.equal(empty.coverageSummaryText, "No newspapers configured yet");
});

test("2. AdminDashboardWorkspace renders geographic & language insights without Editor/Journalist leaks", () => {
  const html = renderWithRouter(
    React.createElement(AdminDashboardWorkspace, {
      hasOrganization: true,
      activeOrganization: {
        id: "org-1",
        name: "Bharat Press Group",
        slug: "bharat-press",
        status: "active",
      },
      overview: {
        memberCount: 4,
        stats: { totalArticles: 10, publishedArticles: 4 },
        newspaperStats: { totalNewspapers: 3, activeNewspapers: 3 },
        editionStats: { totalEditions: 2, publishedEditions: 1 },
        recentEditions: [],
      },
      workflow: { stages: [], chartSeries: [] },
      members: [{ role: "Admin", status: "active", user: { id: "u1", fullName: "Admin One" } }],
      invitations: [],
      newspapers: SAMPLE_NEWSPAPERS,
      mediaSummary: { total: 0, assets: [] },
      activities: [],
    })
  );

  for (const needle of [
    "Newspapers by State / UT",
    "Newspapers by Primary Language",
    "Organization Supported Languages",
    "Gujarat",
    "Ahmedabad",
    "Maharashtra",
    "Marathi",
    "2 States",
  ]) {
    assert.ok(html.includes(needle), `Missing Admin Bharat text: ${needle}`);
  }

  assert.doesNotMatch(html, /Recent Editorial Decisions/);
  assert.doesNotMatch(html, /My Story Pipeline/);
});

test("3. EditorDashboardWorkspace renders Articles by Language, State/UT coverage & preserves Editor queues", () => {
  const editorPool = [
    {
      id: "art-1",
      title: "Sabarmati Water Audit",
      language: "Gujarati",
      status: "Submitted",
      newspaper: { id: "np-gj", name: "Gujarat Lokpatra" },
      author: { id: "u-j1", fullName: "Reporter A" },
      submittedAt: "2026-12-08T00:00:00Z",
    },
    {
      id: "art-2",
      title: "Pune Ring Road Update",
      language: "Marathi",
      status: "Published",
      newspaper: { id: "np-mh", name: "Pune Civic Chronicle" },
      author: { id: "u-j2", fullName: "Reporter B" },
      publishedAt: "2026-12-08T02:00:00Z",
    },
  ];

  const breakdown = buildEditorialBharatBreakdown(editorPool, SAMPLE_NEWSPAPERS);
  assert.equal(breakdown.byLanguage.length, 2);
  assert.equal(breakdown.byState.length, 2);
  assert.equal(breakdown.coveredDistrictsCount, 2);

  const html = renderWithRouter(
    React.createElement(EditorDashboardWorkspace, {
      hasOrganization: true,
      currentUserId: "u-ed-1",
      overview: { stats: { totalArticles: 2, pendingReview: 1, publishedArticles: 1 } },
      workflow: { stages: [{ stage: "Submitted", count: 1 }, { stage: "Published", count: 1 }], chartSeries: [] },
      pendingReviewArticles: [editorPool[0]],
      decisionPool: editorPool,
      articles: editorPool,
      newspapers: SAMPLE_NEWSPAPERS,
      members: [],
      activities: [],
      onCreateArticle: () => {},
      onWorkflowAction: () => {},
    })
  );

  for (const needle of [
    "Articles by Language",
    "Articles by State / UT",
    "Editorial Language &amp; Regional Filter",
    "Sabarmati Water Audit",
    "Gujarat",
    "Marathi",
    "Articles Awaiting Review",
  ]) {
    assert.ok(html.includes(needle), `Missing Editor Bharat text: ${needle}`);
  }

  assert.doesNotMatch(html, /Invitations &amp; Access/);
  assert.doesNotMatch(html, /Organization Settings/);
});

test("4. JournalistDashboardWorkspace enforces strict author scoping for language/geo insights & writing languages", () => {
  const mixedArticlesLeakAttempt = [
    {
      id: "art-mine-1",
      title: "Vadodara Metro Brief",
      language: "Gujarati",
      status: "Draft",
      newspaper: { id: "np-gj", name: "Gujarat Lokpatra" },
      author: { id: "u-j1", fullName: "Self Reporter" },
      updatedAt: "2026-12-08T00:00:00Z",
    },
    {
      id: "art-other-journalist",
      title: "Private Other Journalist Draft",
      language: "Marathi",
      status: "Draft",
      newspaper: { id: "np-mh", name: "Pune Civic Chronicle" },
      author: { id: "u-j-OTHER", fullName: "Someone Else" },
      updatedAt: "2026-12-08T01:00:00Z",
    },
  ];

  const personalOnlyInsights = buildJournalistBharatInsights(
    [mixedArticlesLeakAttempt[0]],
    SAMPLE_NEWSPAPERS
  );
  assert.equal(personalOnlyInsights.totalArticles, 1);
  assert.deepEqual(
    personalOnlyInsights.supportedWritingLanguages.map((l) => l.code),
    ["en", "gu", "hi"]
  );

  const html = renderWithRouter(
    React.createElement(JournalistDashboardWorkspace, {
      hasOrganization: true,
      currentUserId: "u-j1",
      overview: {
        stats: { totalArticles: 99, publishedArticles: 50 },
        personalStats: { myArticles: 1, myDrafts: 1, mySubmitted: 0, myPublished: 0 },
      },
      workflow: { stages: [{ stage: "Draft", count: 1 }], chartSeries: [] },
      personalArticlesPool: mixedArticlesLeakAttempt,
      articles: mixedArticlesLeakAttempt,
      newspapers: SAMPLE_NEWSPAPERS,
      activities: [],
      onCreateArticle: () => {},
      onWorkflowAction: () => {},
    })
  );

  assert.ok(html.includes("My Articles by Language"));
  assert.ok(html.includes("My Articles by State / UT"));
  assert.ok(html.includes("My Supported Writing Languages"));
  assert.ok(html.includes("Vadodara Metro Brief"));
  // Strictly excluded: other journalist's article & Marathi state count from other journalist
  assert.doesNotMatch(html, /Private Other Journalist Draft/);
  assert.doesNotMatch(html, /Maharashtra/);
  assert.doesNotMatch(html, /Manage Users/);
  assert.doesNotMatch(html, /Organization Settings/);
});

test("5. Organization language profile derives safely without inventing unsupported fields", () => {
  const profile = buildOrganizationBharatProfile(SAMPLE_NEWSPAPERS);
  assert.equal(profile.totalNewspapers, 3);
  assert.equal(profile.hasMultiLanguageSupport, true);
  assert.ok(profile.defaultPrimaryLanguage.length > 0);

  const legacyProfile = buildOrganizationBharatProfile([]);
  assert.equal(legacyProfile.defaultPrimaryLanguage, "English [en] (Default Fallback)");
  assert.equal(legacyProfile.hasMultiLanguageSupport, false);
});

test("6. State, District & Language filters match codes/names cleanly and BharatFilterBar disables district until state selected", () => {
  const filteredByStateCode = filterNewspapersByBharatMeta(SAMPLE_NEWSPAPERS, {
    state: "GJ",
  });
  assert.equal(filteredByStateCode.length, 1);
  assert.equal(filteredByStateCode[0].id, "np-gj");

  const filteredBySupportedLang = filterNewspapersByBharatMeta(SAMPLE_NEWSPAPERS, {
    language: "Hindi",
  });
  assert.equal(filteredBySupportedLang.length, 1);
  assert.equal(filteredBySupportedLang[0].id, "np-gj");

  const articles = [
    { id: "a1", language: "Gujarati", newspaper: "np-gj" },
    { id: "a2", language: "Marathi", newspaper: "np-mh" },
    { id: "a3", newspaper: "np-legacy" },
  ];
  const npMap = { "np-gj": SAMPLE_NEWSPAPERS[0], "np-mh": SAMPLE_NEWSPAPERS[1], "np-legacy": SAMPLE_NEWSPAPERS[2] };
  assert.equal(
    filterArticlesByBharatMeta(articles, { state: "MH", district: "Pune", newspapersById: npMap }).length,
    1
  );

  // District dropdown is disabled when state is empty
  const barHtmlNoState = renderToStaticMarkup(
    React.createElement(BharatFilterBar, {
      filters: { language: "", state: "", district: "" },
      states: [{ code: "GJ", name: "Gujarat" }],
      districts: [],
    })
  );
  assert.match(barHtmlNoState, /Select State First/);
  assert.match(barHtmlNoState, /disabled=""/);
});

test("7. metaService endpoints & role RBAC newspaper view permissions remain intact", async () => {
  assert.equal(hasRolePermission("Admin", PERMISSIONS.NEWSPAPERS_VIEW), true);
  assert.equal(hasRolePermission("Editor", PERMISSIONS.NEWSPAPERS_VIEW), true);
  assert.equal(hasRolePermission("Journalist", PERMISSIONS.NEWSPAPERS_VIEW), true);
  assert.equal(hasRolePermission("Journalist", PERMISSIONS.ORG_SETTINGS_MANAGE), false);

  const originalGet = authApiClient.get;
  authApiClient.get = async (url) => {
    if (url === "/meta/india/states") return { data: { states: [{ code: "GJ", name: "Gujarat" }] } };
    if (url === "/meta/india/states/GJ/districts") return { data: { districts: [{ code: "GJ-AMD", name: "Ahmedabad" }] } };
    if (url === "/meta/languages") return { data: { languages: [{ code: "gu", name: "Gujarati" }] } };
    return { data: {} };
  };

  try {
    assert.equal((await fetchIndiaStates()).data.states[0].code, "GJ");
    assert.equal((await fetchIndiaDistricts("GJ")).data.districts[0].name, "Ahmedabad");
    assert.equal((await fetchLanguages()).data.languages[0].code, "gu");
  } finally {
    authApiClient.get = originalGet;
  }
});
