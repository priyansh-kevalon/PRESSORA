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
  FALLBACK_LANGUAGES,
  applyDistributionUpdate,
  buildNewspaperListParams,
  buildNewspaperPayload,
  extractNewspapersListResponse,
  findMatchingLanguage,
  formatCoverageSummary,
  formatSupportedLanguagesDisplay,
  languageLabel,
  mapNewspaperToFormState,
} = await import("../src/utils/bharatMeta.js");

let viteServer;
let NewspaperFormWizard;
let fetchIndiaStates;
let fetchIndiaDistricts;
let fetchLanguages;
let authApiClient;

test.before(async () => {
  viteServer = await createViteServer({
    root: frontendRoot,
    configFile: false,
    cacheDir: null,
    plugins: [reactPlugin()],
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
  });

  NewspaperFormWizard = (
    await viteServer.ssrLoadModule("/src/components/dashboard/NewspaperFormWizard.jsx")
  ).default;
  ({ fetchIndiaStates, fetchIndiaDistricts, fetchLanguages } =
    await viteServer.ssrLoadModule("/src/services/metaService.js"));
  ({ authApiClient } = await viteServer.ssrLoadModule("/src/services/apiClient.js"));
});

test.after(async () => {
  await viteServer?.close();
});

test("1. metaService fetches states, districts dynamically by stateCode, and languages", async () => {
  const originalGet = authApiClient.get;
  const calls = [];
  authApiClient.get = async (url, config) => {
    calls.push({ url, config });
    if (url === "/meta/india/states") {
      return {
        data: {
          states: [
            { code: "GJ", name: "Gujarat", districtCount: 33 },
            { code: "MH", name: "Maharashtra", districtCount: 36 },
          ],
        },
      };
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
            { code: "gu", name: "Gujarati", nativeName: "ગુજરાતી", script: "Gujarati", isIndian: true },
            { code: "hi", name: "Hindi", nativeName: "हिन्दी", script: "Devanagari", isIndian: true },
            { code: "en", name: "English", nativeName: "English", script: "Latin", isIndian: false },
          ],
        },
      };
    }
    return { data: {} };
  };

  try {
    const statesRes = await fetchIndiaStates();
    assert.equal(statesRes.data.states.length, 2);
    assert.equal(statesRes.data.states[0].code, "GJ");

    const distRes = await fetchIndiaDistricts("GJ");
    assert.equal(distRes.data.districts.length, 2);
    assert.equal(distRes.data.districts[0].name, "Ahmedabad");

    const langRes = await fetchLanguages();
    assert.equal(langRes.data.languages.length, 3);
    assert.equal(languageLabel(langRes.data.languages[0]), "Gujarati (ગુજરાતી)");
    assert.deepEqual(
      calls.map((c) => c.url),
      ["/meta/india/states", "/meta/india/states/GJ/districts", "/meta/languages"]
    );
  } finally {
    authApiClient.get = originalGet;
  }
});

test("2. Selecting a state updates state/stateCode and resets district/districtCode cleanly", () => {
  const states = [
    { code: "GJ", name: "Gujarat" },
    { code: "MH", name: "Maharashtra" },
  ];
  const gjDistricts = [
    { code: "GJ-AMD", name: "Ahmedabad" },
    { code: "GJ-SRT", name: "Surat" },
  ];

  let dist = applyDistributionUpdate(
    { country: "India", state: "", stateCode: "", district: "", districtCode: "" },
    "stateCode",
    "GJ",
    states,
    gjDistricts
  );
  assert.equal(dist.state, "Gujarat");
  assert.equal(dist.stateCode, "GJ");
  assert.equal(dist.district, "");

  dist = applyDistributionUpdate(dist, "district", "Ahmedabad", states, gjDistricts);
  assert.equal(dist.district, "Ahmedabad");
  assert.equal(dist.districtCode, "GJ-AMD");

  // Changing state must clear previously chosen district & districtCode
  dist = applyDistributionUpdate(dist, "stateCode", "MH", states, []);
  assert.equal(dist.state, "Maharashtra");
  assert.equal(dist.stateCode, "MH");
  assert.equal(dist.district, "");
  assert.equal(dist.districtCode, "");
});

test("3. Primary language and multi-select supportedLanguages map cleanly into create & edit payloads", () => {
  const states = [{ code: "GJ", name: "Gujarat" }];
  const districts = [{ code: "GJ-AMD", name: "Ahmedabad" }];
  const languages = [
    { code: "gu", name: "Gujarati", nativeName: "ગુજરાતી", script: "Gujarati" },
    { code: "hi", name: "Hindi", nativeName: "हिन्दी", script: "Devanagari" },
    { code: "en", name: "English", nativeName: "English", script: "Latin" },
  ];

  const baseInitial = {
    name: "",
    slug: "",
    description: "",
    logo: "",
    coverImage: "",
    language: "English",
    languageCode: "en",
    supportedLanguages: [],
    timezone: "Asia/Kolkata",
    publicationFrequency: "Daily",
    publicationDays: ["Monday"],
    primaryColor: "#0B132B",
    secondaryColor: "#1D4ED8",
    publisherName: "",
    editorName: "",
    contactEmail: "",
    website: "",
    address: "",
    status: "Active",
  };

  // Fresh create form defaults to Country: India
  const createState = mapNewspaperToFormState(null, baseInitial);
  assert.equal(createState.distribution.country, "India");

  createState.name = "Amdavad Sandesh";
  createState.languageCode = "gu";
  createState.language = "Gujarati";
  createState.supportedLanguages = ["gu", "hi", "en"];
  createState.distribution = {
    country: "India",
    state: "Gujarat",
    stateCode: "GJ",
    district: "Ahmedabad",
    districtCode: "GJ-AMD",
    city: "Ahmedabad",
    coverageType: "district",
    areaLabel: "Navrangpura & West",
  };

  const createPayload = buildNewspaperPayload(createState, { states, districts, languages });
  assert.equal(createPayload.language, "Gujarati");
  assert.equal(createPayload.languageCode, "gu");
  assert.equal(createPayload.supportedLanguages.length, 3);
  assert.deepEqual(createPayload.supportedLanguages[0], {
    code: "gu",
    name: "Gujarati",
    script: "Gujarati",
  });
  assert.deepEqual(createPayload.distribution, {
    country: "India",
    state: "Gujarat",
    stateCode: "GJ",
    district: "Ahmedabad",
    districtCode: "GJ-AMD",
    city: "Ahmedabad",
    coverageType: "district",
    areaLabel: "Navrangpura & West",
  });

  // Fallback languages keep real BCP-47 codes
  assert.equal(findMatchingLanguage("Hindi", FALLBACK_LANGUAGES)?.code, "hi");
});

test("4. Edit prefill handles both new Bharat records and legacy newspapers safely", () => {
  const baseInitial = {
    name: "",
    slug: "",
    description: "",
    logo: "",
    coverImage: "",
    language: "English",
    languageCode: "en",
    supportedLanguages: [],
    timezone: "UTC",
    publicationFrequency: "Daily",
    publicationDays: [],
    primaryColor: "#0B132B",
    secondaryColor: "#1D4ED8",
    publisherName: "",
    editorName: "",
    contactEmail: "",
    website: "",
    address: "",
    status: "Active",
  };

  // Legacy newspaper without distribution, languageCode, or supportedLanguages
  const legacy = {
    id: "np-legacy-1",
    name: "Legacy Gazette",
    slug: "legacy-gazette",
    language: "Hindi",
    region: "North India",
    status: "Inactive",
  };

  const legacyForm = mapNewspaperToFormState(legacy, baseInitial);
  assert.equal(legacyForm.language, "Hindi");
  assert.equal(legacyForm.languageCode, "hi");
  assert.equal(legacyForm.region, "North India");
  assert.equal(legacyForm.distribution.country, "India");
  assert.equal(legacyForm.distribution.state, "");
  assert.deepEqual(legacyForm.supportedLanguages, []);
  assert.equal(formatCoverageSummary(legacy), "North India");
  assert.deepEqual(formatSupportedLanguagesDisplay(legacy), []);

  const updatedPayload = buildNewspaperPayload(legacyForm);
  assert.equal(updatedPayload.region, "North India");
  assert.equal(updatedPayload.languageCode, "hi");

  // Bharat-enabled newspaper prefill
  const bharatRecord = {
    id: "np-bharat-2",
    name: "Konkan Herald",
    slug: "konkan-herald",
    language: "Marathi",
    languageCode: "mr",
    supportedLanguages: [
      { code: "mr", name: "Marathi", script: "Devanagari" },
      { code: "en", name: "English", script: "Latin" },
    ],
    distribution: {
      country: "India",
      state: "Maharashtra",
      stateCode: "MH",
      district: "Ratnagiri",
      districtCode: "MH-RTN",
      city: "Ratnagiri",
      coverageType: "district",
      areaLabel: "Konkan Coast",
    },
    status: "Active",
  };

  const bharatForm = mapNewspaperToFormState(bharatRecord, baseInitial);
  assert.equal(bharatForm.distribution.stateCode, "MH");
  assert.equal(bharatForm.distribution.district, "Ratnagiri");
  assert.equal(bharatForm.distribution.coverageType, "district");
  assert.deepEqual(bharatForm.supportedLanguages, ["mr", "en"]);
  assert.equal(formatCoverageSummary(bharatRecord), "Ratnagiri, Maharashtra");
  assert.deepEqual(formatSupportedLanguagesDisplay(bharatRecord), ["Marathi", "English"]);
});

test("5. List query params & response unwrapping support state/district/language filters and old/new API shapes", () => {
  const params = buildNewspaperListParams({
    search: "Daily",
    status: "Active",
    language: "Hindi",
    state: "Gujarat",
    district: "Surat",
    page: 2,
    limit: 9,
  });

  assert.deepEqual(params, {
    page: 2,
    limit: 9,
    search: "Daily",
    status: "Active",
    language: "Hindi",
    state: "Gujarat",
    district: "Surat",
  });

  // New wrapped response shape
  const wrapped = extractNewspapersListResponse({
    data: {
      newspapers: [{ id: "1", name: "Surat Times", distribution: { state: "Gujarat", district: "Surat" } }],
      stats: { totalNewspapers: 1, languages: ["Hindi"] },
      pagination: { total: 1, page: 1, limit: 9, totalPages: 1 },
    },
  });
  assert.equal(wrapped.newspapers.length, 1);
  assert.equal(wrapped.newspapers[0].id, "1");

  // Legacy/direct shape with _id
  const direct = extractNewspapersListResponse({
    newspapers: [{ _id: "2", name: "Legacy Weekly", language: "English" }],
  });
  assert.equal(direct.newspapers[0].id, "2");
  assert.equal(direct.pagination.total, 1);
});

test("6. NewspaperFormWizard renders create and edit dialogs cleanly without runtime errors", () => {
  const createHtml = renderToStaticMarkup(
    React.createElement(NewspaperFormWizard, {
      open: true,
      initialNewspaper: null,
      onClose: () => {},
      onSaved: () => {},
    })
  );
  assert.match(createHtml, /Create New Newspaper/);
  assert.match(createHtml, /Publication &amp; Coverage/);

  const editHtml = renderToStaticMarkup(
    React.createElement(NewspaperFormWizard, {
      open: true,
      initialNewspaper: {
        id: "np-1",
        name: "Gujarat Samachar",
        language: "Gujarati",
        languageCode: "gu",
        distribution: { country: "India", state: "Gujarat", stateCode: "GJ", district: "Ahmedabad" },
      },
      onClose: () => {},
      onSaved: () => {},
    })
  );
  assert.match(editHtml, /Edit Gujarat Samachar/);
});

test("7. Slug-only district metadata persists districtCode ('ahmedabad') and wizard options avoid undefined React keys", async () => {
  const states = [{ code: "GJ", name: "Gujarat", slug: "gujarat" }];
  const slugOnlyDistricts = [
    { name: "Ahmedabad", slug: "ahmedabad" },
    { name: "Surat", slug: "surat" },
  ];

  let dist = applyDistributionUpdate(
    { country: "India", state: "Gujarat", stateCode: "GJ", district: "", districtCode: "" },
    "district",
    "Ahmedabad",
    states,
    slugOnlyDistricts
  );
  assert.equal(dist.district, "Ahmedabad");
  assert.equal(dist.districtCode, "ahmedabad");

  const payload = buildNewspaperPayload(
    {
      name: "Ahmedabad Mirror Test",
      language: "Gujarati",
      languageCode: "gu",
      supportedLanguages: ["gu"],
      timezone: "Asia/Kolkata",
      distribution: { ...dist, districtCode: "" },
    },
    { states, districts: slugOnlyDistricts, languages: FALLBACK_LANGUAGES }
  );
  assert.equal(payload.distribution.district, "Ahmedabad");
  assert.equal(payload.distribution.districtCode, "ahmedabad");

  // Matching by slug stored in districtCode also resolves district name cleanly
  const matchedBySlugPayload = buildNewspaperPayload(
    {
      name: "Ahmedabad Slug Match",
      language: "Gujarati",
      languageCode: "gu",
      supportedLanguages: ["gu"],
      timezone: "Asia/Kolkata",
      distribution: {
        country: "India",
        state: "Gujarat",
        stateCode: "GJ",
        district: "",
        districtCode: "ahmedabad",
      },
    },
    { states, districts: slugOnlyDistricts, languages: FALLBACK_LANGUAGES }
  );
  assert.equal(matchedBySlugPayload.distribution.district, "Ahmedabad");
  assert.equal(matchedBySlugPayload.distribution.districtCode, "ahmedabad");

  const fs = await import("node:fs");
  const wizardSource = fs.readFileSync(
    path.join(frontendRoot, "src/components/dashboard/NewspaperFormWizard.jsx"),
    "utf8"
  );
  assert.match(wizardSource, /key=\{d\.code \|\| d\.slug \|\| d\.name\}/);
});
