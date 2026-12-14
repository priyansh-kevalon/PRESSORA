import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import reactPlugin from "@vitejs/plugin-react";
import { createServer as createViteServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

const {
  DEFAULT_EDITION_DISTRIBUTION,
  applyEditionDistributionUpdate,
  buildEditionListParams,
  buildEditionPayload,
  extractEditionsListResponse,
  findMatchingLanguage,
  formatEditionCoverageDisplay,
  mapEditionToFormState,
} = await import("../src/utils/bharatMeta.js");

let viteServer;
let fetchIndiaStates;
let fetchIndiaDistricts;
let fetchLanguages;
let authApiClient;
let createEdition;
let updateEdition;
let fetchEditions;

test.before(async () => {
  const mockRouterPlugin = {
    name: "mock-router-ssr",
    enforce: "pre",
    resolveId(id) {
      if (id === "react-router-dom") return "/__mock-router-dom.js";
      return null;
    },
    load(id) {
      if (id === "/__mock-router-dom.js") {
        return `
          import React from "react";
          export const Link = ({ to, children, ...props }) => React.createElement("a", { href: to, ...props }, children);
          export const useNavigate = () => () => {};
          export const useParams = () => ({ editionId: "ed-1" });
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
  ({ createEdition, updateEdition, fetchEditions } =
    await viteServer.ssrLoadModule("/src/services/editionService.js"));
  ({ authApiClient } = await viteServer.ssrLoadModule("/src/services/apiClient.js"));

  // Verify Edition pages compile cleanly in Vite SSR without syntax/import errors
  await viteServer.ssrLoadModule("/src/pages/CreateEditionPage.jsx");
  await viteServer.ssrLoadModule("/src/pages/EditionsPage.jsx");
  await viteServer.ssrLoadModule("/src/pages/EditionDetailPage.jsx");
});

test.after(async () => {
  await viteServer?.close();
});

test("1. Edition metadata loading retrieves India states, districts for selected state, and languages", async () => {
  const originalGet = authApiClient.get;
  authApiClient.get = async (url) => {
    if (url === "/meta/india/states") {
      return { data: { states: [{ code: "MH", name: "Maharashtra" }] } };
    }
    if (url === "/meta/india/states/MH/districts") {
      return { data: { districts: [{ code: "MH-PUN", name: "Pune" }] } };
    }
    if (url === "/meta/languages") {
      return { data: { languages: [{ code: "mr", name: "Marathi", script: "Devanagari" }] } };
    }
    return { data: {} };
  };

  try {
    const [stRes, distRes, langRes] = await Promise.all([
      fetchIndiaStates(),
      fetchIndiaDistricts("MH"),
      fetchLanguages(),
    ]);
    assert.equal(stRes.data.states[0].name, "Maharashtra");
    assert.equal(distRes.data.districts[0].name, "Pune");
    assert.equal(langRes.data.languages[0].code, "mr");
  } finally {
    authApiClient.get = originalGet;
  }
});

test("2. State & district selection updates distribution cleanly and resets district when state changes", () => {
  const states = [
    { code: "GJ", name: "Gujarat" },
    { code: "RJ", name: "Rajasthan" },
  ];
  const gjDistricts = [{ code: "GJ-SRT", name: "Surat" }];

  let dist = applyEditionDistributionUpdate(DEFAULT_EDITION_DISTRIBUTION, "state", "Gujarat", states, gjDistricts);
  assert.equal(dist.state, "Gujarat");
  assert.equal(dist.district, "");

  dist = applyEditionDistributionUpdate(dist, "district", "Surat", states, gjDistricts);
  assert.equal(dist.district, "Surat");

  // Switching state clears prior district immediately
  dist = applyEditionDistributionUpdate(dist, "state", "Rajasthan", states, []);
  assert.equal(dist.state, "Rajasthan");
  assert.equal(dist.district, "");
});

test("3. Creating an edition inherits defaults from selected newspaper and maps full Bharat payload", async () => {
  const parentNewspaper = {
    id: "np-guj-1",
    language: "Gujarati",
    languageCode: "gu",
    timezone: "Asia/Kolkata",
    distribution: {
      state: "Gujarat",
      district: "Ahmedabad",
      city: "Ahmedabad",
      areaLabel: "West Metro",
    },
  };

  const draftForm = mapEditionToFormState(null, parentNewspaper);
  assert.equal(draftForm.language, "Gujarati");
  assert.equal(draftForm.languageCode, "gu");
  assert.equal(draftForm.distribution.state, "Gujarat");
  assert.equal(draftForm.distribution.district, "Ahmedabad");
  assert.equal(draftForm.region, "Gujarat");

  const payload = buildEditionPayload(
    {
      ...draftForm,
      newspaperId: parentNewspaper.id,
      name: "Morning West Edition",
      editionCode: "AMD-AM-01",
      publicationDate: "2026-12-09",
      categories: ["cat-1"],
      selectedArticleIds: ["art-1", "art-2"],
      distribution: {
        state: "Gujarat",
        district: "Ahmedabad",
        city: "Ahmedabad",
        areaLabel: "Navrangpura Corridor",
      },
    },
    {
      states: [{ code: "GJ", name: "Gujarat" }],
      districts: [{ code: "GJ-AMD", name: "Ahmedabad" }],
      languages: [{ code: "gu", name: "Gujarati" }],
    }
  );

  assert.equal(payload.language, "Gujarati");
  assert.equal(payload.languageCode, "gu");
  assert.equal(payload.region, "Gujarat");
  assert.deepEqual(payload.distribution, {
    state: "Gujarat",
    district: "Ahmedabad",
    city: "Ahmedabad",
    areaLabel: "Navrangpura Corridor",
  });
  assert.deepEqual(payload.categories, ["cat-1"]);
  assert.deepEqual(payload.selectedArticleIds, ["art-1", "art-2"]);

  const originalPost = authApiClient.post;
  let captured = null;
  authApiClient.post = async (url, body) => {
    captured = { url, body };
    return { data: { edition: { id: "ed-1", ...body } } };
  };
  try {
    await createEdition(payload);
    assert.equal(captured.url, "/editions");
    assert.equal(captured.body.languageCode, "gu");
    assert.equal(captured.body.distribution.district, "Ahmedabad");
  } finally {
    authApiClient.post = originalPost;
  }
});

test("4. Editing an edition prefills both Bharat and legacy records safely and updates workflow fields cleanly", async () => {
  // Legacy edition without distribution or languageCode
  const legacyEdition = {
    id: "ed-legacy",
    name: "National Sunday Issue",
    editionCode: "NAT-SUN-1",
    publicationDate: "2026-12-08T00:00:00Z",
    language: "Hindi",
    region: "North Zone",
    timezone: "Asia/Kolkata",
    pageCount: 12,
  };

  const prefill = mapEditionToFormState(legacyEdition);
  assert.equal(prefill.language, "Hindi");
  assert.equal(prefill.languageCode, "hi");
  assert.equal(prefill.region, "North Zone");
  assert.deepEqual(prefill.distribution, DEFAULT_EDITION_DISTRIBUTION);
  assert.equal(formatEditionCoverageDisplay(legacyEdition), "North Zone");

  // Full Bharat edition
  const bharatEdition = {
    ...legacyEdition,
    id: "ed-mh",
    languageCode: "mr",
    language: "Marathi",
    distribution: {
      state: "Maharashtra",
      district: "Pune",
      city: "Pune",
      areaLabel: "Deccan & Pimpri",
    },
  };
  const bharatPrefill = mapEditionToFormState(bharatEdition);
  assert.equal(bharatPrefill.distribution.state, "Maharashtra");
  assert.equal(bharatPrefill.distribution.district, "Pune");
  assert.equal(
    formatEditionCoverageDisplay(bharatEdition),
    "Deccan & Pimpri, Pune, Pune, Maharashtra"
  );

  // Verify updateEdition workflow call works cleanly
  const originalPatch = authApiClient.patch;
  let patched = null;
  authApiClient.patch = async (url, body) => {
    patched = { url, body };
    return { data: { edition: { id: "ed-mh", ...body } } };
  };
  try {
    await updateEdition("ed-mh", buildEditionPayload(bharatPrefill));
    assert.equal(patched.url, "/editions/ed-mh");
    assert.equal(patched.body.languageCode, "mr");
    assert.equal(patched.body.distribution.city, "Pune");
    // Ensure workflow status transition stays untouched
    await updateEdition("ed-mh", { status: "Approved" });
    assert.deepEqual(patched.body, { status: "Approved" });
  } finally {
    authApiClient.patch = originalPatch;
  }
});

test("5. Edition list filter params and response unwrapping preserve compatibility with old and new shapes", async () => {
  const params = buildEditionListParams({
    search: "Morning",
    newspaperId: "np-1",
    status: "Scheduled",
    language: "Tamil",
    state: "Tamil Nadu",
    district: "Chennai",
    page: 1,
    limit: 10,
  });

  assert.deepEqual(params, {
    page: 1,
    limit: 10,
    search: "Morning",
    newspaperId: "np-1",
    status: "Scheduled",
    language: "Tamil",
    state: "Tamil Nadu",
    district: "Chennai",
  });

  const directShape = extractEditionsListResponse({
    editions: [{ _id: "ed-old", name: "Old Regional Issue", language: "English", region: "South" }],
  });
  assert.equal(directShape.editions[0].id, "ed-old");
  assert.equal(formatEditionCoverageDisplay(directShape.editions[0]), "South");

  const originalGet = authApiClient.get;
  let passedConfig = null;
  authApiClient.get = async (_url, cfg) => {
    passedConfig = cfg;
    return { data: { editions: [], stats: {}, pagination: {} } };
  };
  try {
    await fetchEditions(params);
    assert.deepEqual(passedConfig.params, params);
  } finally {
    authApiClient.get = originalGet;
  }

  // Fallback language lookup check
  assert.equal(findMatchingLanguage("Tamil")?.code, "ta");
});
