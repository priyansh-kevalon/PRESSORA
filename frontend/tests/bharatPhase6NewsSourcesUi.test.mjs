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
  applySourceLocationDistrictChange,
  applySourceLocationStateChange,
  buildCollectedNewsQueryParams,
  buildNewsSourcePayload,
  buildNewsSourcesQueryParams,
  deriveCollectedNewsGeoContext,
  deriveSourceGeoContext,
  filterCollectedNewsByBharatMeta,
  filterNewsSourcesByBharatMeta,
  mapNewsSourceToFormState,
  resolveSourceLanguageInfo,
} = await import("../src/utils/bharatMeta.js");

let viteServer;
let fetchIndiaStates;
let fetchIndiaDistricts;
let fetchLanguages;
let authApiClient;
let newsSourceService;
let NewsSourceFormModal;

test.before(async () => {
  const mockRouterPlugin = {
    name: "mock-router-ssr-news-sources",
    enforce: "pre",
    resolveId(id) {
      if (id === "react-router-dom") return "/__mock-router-dom-sources.js";
      return null;
    },
    load(id) {
      if (id === "/__mock-router-dom-sources.js") {
        return `
          import React from "react";
          export const Link = ({ to, children, ...props }) => React.createElement("a", { href: to, ...props }, children);
          export const useNavigate = () => () => {};
          export const useParams = () => ({ id: "src-1" });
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
  newsSourceService = await viteServer.ssrLoadModule(
    "/src/services/newsSourceService.js"
  );

  NewsSourceFormModal = (
    await viteServer.ssrLoadModule(
      "/src/components/dashboard/NewsSourceFormModal.jsx"
    )
  ).default;

  // Verify updated News Sources, Collected News, and News Import pages compile cleanly
  await viteServer.ssrLoadModule("/src/pages/NewsSourcesPage.jsx");
  await viteServer.ssrLoadModule("/src/pages/NewsSourceDetailPage.jsx");
  await viteServer.ssrLoadModule("/src/pages/CollectedNewsPage.jsx");
  await viteServer.ssrLoadModule("/src/pages/NewsImportPage.jsx");
});

test.after(async () => {
  await viteServer?.close();
});

test("1. metaService loads states, dynamic districts, and languages for News Sources workflows", async () => {
  const originalGet = authApiClient.get;
  authApiClient.get = async (url) => {
    if (url === "/meta/india/states") {
      return { data: { states: [{ code: "GJ", name: "Gujarat" }, { code: "MH", name: "Maharashtra" }] } };
    }
    if (url === "/meta/india/states/GJ/districts") {
      return {
        data: {
          districts: [
            { code: "GJ-AMD", name: "Ahmedabad" },
            { code: "GJ-SRT", name: "Surat" },
          ],
        },
      };
    }
    if (url === "/meta/languages") {
      return {
        data: {
          languages: [
            { code: "gu", name: "Gujarati", nativeName: "ગુજરાતી", script: "Gujarati" },
            { code: "mr", name: "Marathi", nativeName: "मराठी", script: "Devanagari" },
          ],
        },
      };
    }
    return { data: {} };
  };

  try {
    const statesRes = await fetchIndiaStates();
    assert.equal(statesRes.data.states[0].code, "GJ");

    const distRes = await fetchIndiaDistricts("GJ");
    assert.equal(distRes.data.districts.length, 2);
    assert.equal(distRes.data.districts[1].name, "Surat");

    const langRes = await fetchLanguages();
    assert.equal(langRes.data.languages[0].code, "gu");
  } finally {
    authApiClient.get = originalGet;
  }
});

test("2. state and district selection populate codes and changing state resets district", () => {
  const states = [
    { code: "GJ", name: "Gujarat" },
    { code: "MH", name: "Maharashtra" },
  ];
  const gjDistricts = [
    { code: "GJ-AMD", name: "Ahmedabad" },
    { code: "GJ-RJT", name: "Rajkot" },
  ];

  let form = mapNewsSourceToFormState(null);
  assert.equal(form.country, "India");

  form = applySourceLocationStateChange(form, "GJ", states);
  assert.equal(form.state, "Gujarat");
  assert.equal(form.stateCode, "GJ");
  assert.equal(form.district, "");
  assert.equal(form.districtCode, "");

  form = applySourceLocationDistrictChange(form, "GJ-AMD", gjDistricts);
  assert.equal(form.district, "Ahmedabad");
  assert.equal(form.districtCode, "GJ-AMD");

  // Switching to Maharashtra must clear previous district and districtCode
  form = applySourceLocationStateChange(form, "MH", states);
  assert.equal(form.state, "Maharashtra");
  assert.equal(form.stateCode, "MH");
  assert.equal(form.district, "");
  assert.equal(form.districtCode, "");
});

test("3. Create and Edit News Source mapping preserves RSS workflow fields and location metadata", () => {
  const createdForm = {
    name: "Gujarat Samachar Civic Desk",
    sourceType: "rss",
    feedUrl: "https://example.in/gj/rss.xml",
    websiteUrl: "https://example.in",
    category: "Local",
    language: "gu",
    country: "India",
    state: "Gujarat",
    stateCode: "GJ",
    district: "Surat",
    districtCode: "GJ-SRT",
    city: "Surat",
    locationLabel: "",
    fetchIntervalMinutes: "30",
    autoFetchEnabled: true,
    isActive: true,
    description: "Regional district news wire",
  };

  const payload = buildNewsSourcePayload(createdForm);
  assert.equal(payload.name, "Gujarat Samachar Civic Desk");
  assert.equal(payload.sourceType, "rss");
  assert.equal(payload.feedUrl, "https://example.in/gj/rss.xml");
  assert.equal(payload.language, "Gujarati");
  assert.equal(payload.languageCode, undefined);
  assert.deepEqual(payload.location, {
    country: "India",
    state: "Gujarat",
    stateCode: "GJ",
    district: "Surat",
    districtCode: "GJ-SRT",
    city: "Surat",
    label: "Surat, Gujarat, India",
  });
  assert.equal(payload.fetchIntervalMinutes, 30);
  assert.equal(payload.autoFetchEnabled, true);
  assert.equal(payload.isActive, true);

  // Edit existing source prefill round-trip
  const prefilled = mapNewsSourceToFormState({
    _id: "src-99",
    name: payload.name,
    sourceType: payload.sourceType,
    feedUrl: payload.feedUrl,
    websiteUrl: payload.websiteUrl,
    category: payload.category,
    language: "Gujarati",
    location: payload.location,
    fetchIntervalMinutes: 30,
    autoFetchEnabled: false,
    isActive: true,
  });

  assert.equal(prefilled.language, "Gujarati");
  assert.equal(prefilled.languageCode, "gu");
  assert.equal(prefilled.stateCode, "GJ");
  assert.equal(prefilled.districtCode, "GJ-SRT");
  assert.equal(prefilled.autoFetchEnabled, false);
});

test("4. Legacy source compatibility & NewsSourceFormModal renders new Bharat fields cleanly", () => {
  const legacySource = {
    _id: "src-legacy",
    name: "National Gazette Wire",
    sourceType: "government",
    language: "Hindi",
    location: {
      label: "New Delhi, India",
    },
  };

  const legacyForm = mapNewsSourceToFormState(legacySource);
  assert.equal(legacyForm.country, "India");
  assert.equal(legacyForm.language, "Hindi");
  assert.equal(legacyForm.languageCode, "hi");
  assert.equal(legacyForm.locationLabel, "New Delhi, India");

  const legacyGeo = deriveSourceGeoContext(legacySource);
  assert.equal(legacyGeo.coverageSummary, "New Delhi, India");

  const html = renderToStaticMarkup(
    React.createElement(NewsSourceFormModal, {
      initialSource: legacySource,
      onClose: () => {},
      onSubmit: () => {},
    })
  );

  assert.match(html, /Edit News Source/);
  assert.match(html, /Source Language/);
  assert.match(html, /Geographic Coverage/);
  assert.match(html, /National Gazette Wire/);
  assert.match(html, /New Delhi, India/);
});

test("5. Collected News derives geo coverage from item or linked source and handles language/code labels", () => {
  const sourcesById = {
    "src-mh": {
      _id: "src-mh",
      name: "Pune Civic RSS",
      language: "Marathi",
      location: {
        country: "India",
        state: "Maharashtra",
        stateCode: "MH",
        district: "Pune",
        districtCode: "MH-PUN",
        city: "Pune",
        label: "Pune, Maharashtra, India",
      },
    },
  };

  // Item with missing item.location falls back cleanly to linked source.location
  const itemWithSourceFallback = {
    _id: "col-1",
    headline: "Pune Metro Expansion Update",
    source: { _id: "src-mh", name: "Pune Civic RSS" },
    language: "Marathi",
    location: {},
  };

  const geoFromFallback = deriveCollectedNewsGeoContext(
    itemWithSourceFallback,
    sourcesById
  );
  assert.equal(geoFromFallback.sourceName, "Pune Civic RSS");
  assert.equal(geoFromFallback.language, "Marathi");
  assert.equal(geoFromFallback.languageCode, "mr");
  assert.equal(geoFromFallback.state, "Maharashtra");
  assert.equal(geoFromFallback.district, "Pune");
  assert.equal(geoFromFallback.coverageSummary, "Pune, Maharashtra, India");

  // Legacy item with only label
  const legacyItem = {
    _id: "col-legacy",
    headline: "Union Budget Summary",
    sourceNameSnapshot: "PIB Wire",
    language: "English",
    location: { label: "New Delhi" },
  };
  const legacyGeo = deriveCollectedNewsGeoContext(legacyItem, sourcesById);
  assert.equal(legacyGeo.coverageSummary, "New Delhi");
  assert.equal(legacyGeo.languageCode, "en");
});

test("6. Query parameter builders only emit backend-supported params and client filters work safely", () => {
  const sourceQuery = buildNewsSourcesQueryParams({
    search: "pib",
    sourceType: "rss",
    state: "GJ",
    district: "Surat",
    language: "Gujarati",
    page: 2,
    limit: 10,
  });
  assert.deepEqual(sourceQuery, {
    page: 2,
    limit: 10,
    search: "pib",
    sourceType: "rss",
  });
  assert.equal("state" in sourceQuery, false);
  assert.equal("district" in sourceQuery, false);
  assert.equal("language" in sourceQuery, false);

  const collectedQuery = buildCollectedNewsQueryParams({
    search: "metro",
    language: "Marathi",
    state: "MH",
    district: "Pune",
    location: "Pune",
    verificationStatus: "verified",
    page: 1,
    limit: 12,
  });
  assert.equal(collectedQuery.language, "Marathi");
  assert.equal(collectedQuery.location, "Pune");
  assert.equal("state" in collectedQuery, false);
  assert.equal("district" in collectedQuery, false);

  const sampleSources = [
    {
      _id: "s1",
      name: "Kutch Desk",
      language: "Gujarati",
      location: { state: "Gujarat", stateCode: "GJ", district: "Kachchh", country: "India" },
    },
    {
      _id: "s2",
      name: "Jaipur Civic",
      language: "Hindi",
      location: { state: "Rajasthan", stateCode: "RJ", district: "Jaipur", country: "India" },
    },
  ];
  assert.equal(
    filterNewsSourcesByBharatMeta(sampleSources, { state: "GJ", language: "gu" }).length,
    1
  );

  const sampleCollected = [
    {
      _id: "c1",
      headline: "Bhuj Port Update",
      language: "Gujarati",
      source: { _id: "s1", name: "Kutch Desk" },
      location: {},
    },
    {
      _id: "c2",
      headline: "Jaipur Metro Notice",
      language: "Hindi",
      source: { _id: "s2", name: "Jaipur Civic" },
      location: {},
    },
  ];
  const sourcesById = Object.fromEntries(sampleSources.map((s) => [s._id, s]));
  const filteredCollected = filterCollectedNewsByBharatMeta(sampleCollected, {
    state: "GJ",
    district: "Kachchh",
    language: "Gujarati",
    sourcesById,
  });
  assert.equal(filteredCollected.length, 1);
  assert.equal(filteredCollected[0]._id, "c1");
});

test("7. Existing RSS fetch and News Import service contracts remain compatible", async () => {
  const originalPost = authApiClient.post;
  const calls = [];
  authApiClient.post = async (url, body) => {
    calls.push({ url, body });
    return { data: { itemsImported: 3, duplicatesSkipped: 1 } };
  };

  try {
    await newsSourceService.fetchNewsSourceNow("src-1");
    await newsSourceService.importNewsFromRss({
      feedUrl: "https://example.in/rss.xml",
      limit: 10,
      category: "Politics",
      language: resolveSourceLanguageInfo("hi").name,
    });
    await newsSourceService.importManualNews({
      headline: "Municipal Council Budget Approved",
      language: "Gujarati",
      location: {
        country: "India",
        state: "Gujarat",
        stateCode: "GJ",
        district: "Vadodara",
        districtCode: "GJ-BRC",
        city: "Vadodara",
        label: "Vadodara, Gujarat, India",
      },
    });

    assert.equal(calls[0].url, "/news-sources/src-1/fetch");
    assert.equal(calls[1].url, "/news-import/rss");
    assert.equal(calls[1].body.language, "Hindi");
    assert.equal(calls[2].url, "/news-import/manual");
    assert.equal(calls[2].body.location.stateCode, "GJ");
    assert.equal(calls[2].body.location.district, "Vadodara");
  } finally {
    authApiClient.post = originalPost;
  }
});
