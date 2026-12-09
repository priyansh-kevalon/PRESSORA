import assert from "node:assert/strict";
import test from "node:test";

import Newspaper from "../src/models/Newspaper.js";
import Edition from "../src/models/Edition.js";
import Article from "../src/models/Article.js";
import NewsSource from "../src/models/NewsSource.js";
import CollectedNews from "../src/models/CollectedNews.js";

import { getIndiaStates, getIndiaStateDistricts, getLanguages } from "../src/controllers/metaController.js";
import { normalizeLanguageCode, getLanguageByCode } from "../src/utils/languageUtils.js";
import { validateStateDistrict } from "../src/utils/indiaGeoUtils.js";

const makeRes = () => {
  const res = {};
  res.statusCode = 200;
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (payload) => { res.payload = payload; return res; };
  return res;
};

test("Newspaper model accepts new optional Bharat fields and keeps legacy fields", () => {
  const doc = new Newspaper({
    organization: "507f1f77bcf86cd799439011",
    name: "Gujarat Samachar",
    slug: "gujarat-samachar",
    language: "Gujarati",
    languageCode: "gu",
    supportedLanguages: [{ code: "gu", name: "Gujarati", script: "Gujarati" }, { code: "en", name: "English", script: "Latin" }],
    distribution: {
      country: "India",
      state: "Gujarat",
      stateCode: "GJ",
      district: "Ahmedabad",
      districtCode: "AHM",
      city: "Ahmedabad",
      coverageType: "district",
      areaLabel: "Ahmedabad Edition",
    },
    timezone: "Asia/Kolkata",
    createdBy: "507f1f77bcf86cd799439012",
  });
  const err = doc.validateSync();
  assert.equal(err, undefined);
  assert.equal(doc.language, "Gujarati");
  assert.equal(doc.languageCode, "gu");
  assert.equal(doc.distribution.state, "Gujarat");
  assert.equal(doc.distribution.district, "Ahmedabad");
  assert.equal(doc.supportedLanguages.length, 2);
});

test("Newspaper model remains valid for legacy payload without new fields", () => {
  const doc = new Newspaper({
    organization: "507f1f77bcf86cd799439011",
    name: "Legacy Paper",
    slug: "legacy-paper",
    language: "English",
    timezone: "UTC",
    createdBy: "507f1f77bcf86cd799439012",
  });
  const err = doc.validateSync();
  assert.equal(err, undefined);
  assert.equal(doc.languageCode, "");
  assert.deepEqual(doc.supportedLanguages, []);
  assert.equal(doc.distribution.state, "");
  assert.equal(doc.distribution.district, "");
});

test("Edition model accepts languageCode and structured distribution and preserves legacy region/language", () => {
  const doc = new Edition({
    organization: "507f1f77bcf86cd799439011",
    newspaper: "507f1f77bcf86cd799439013",
    name: "Morning Edition",
    editionCode: "AHM-001",
    publicationDate: new Date("2026-01-01"),
    language: "Gujarati",
    languageCode: "gu",
    region: "Ahmedabad",
    distribution: { state: "Gujarat", district: "Ahmedabad", city: "Ahmedabad", areaLabel: "Ahmedabad City" },
    timezone: "Asia/Kolkata",
    createdBy: "507f1f77bcf86cd799439012",
  });
  const err = doc.validateSync();
  assert.equal(err, undefined);
  assert.equal(doc.languageCode, "gu");
  assert.equal(doc.region, "Ahmedabad");
  assert.equal(doc.distribution.state, "Gujarat");
  assert.equal(doc.distribution.district, "Ahmedabad");

  const legacy = new Edition({
    organization: "507f1f77bcf86cd799439011",
    newspaper: "507f1f77bcf86cd799439013",
    name: "Legacy Edition",
    editionCode: "LEG-001",
    publicationDate: new Date("2026-01-01"),
    language: "English",
    region: "National",
    timezone: "UTC",
    createdBy: "507f1f77bcf86cd799439012",
  });
  assert.equal(legacy.validateSync(), undefined);
  assert.equal(legacy.languageCode, "");
  assert.equal(legacy.distribution.state, "");
});

test("Article model accepts optional languageCode and preserves language/translations", () => {
  const doc = new Article({
    organization: "507f1f77bcf86cd799439011",
    author: "507f1f77bcf86cd799439012",
    title: "Test article",
    language: "Hindi",
    languageCode: "hi",
    translations: [{ language: "gu", title: "પરિક્ષણ", summary: "", content: "સામગ્રી" }],
  });
  const err = doc.validateSync();
  assert.equal(err, undefined);
  assert.equal(doc.languageCode, "hi");
  assert.equal(doc.language, "Hindi");
  assert.equal(doc.translations.length, 1);

  const legacy = new Article({
    organization: "507f1f77bcf86cd799439011",
    author: "507f1f77bcf86cd799439012",
    title: "Legacy article",
  });
  assert.equal(legacy.validateSync(), undefined);
  assert.equal(legacy.languageCode, "");
  assert.equal(legacy.language, "English");
});

test("NewsSource and CollectedNews preserve location fields and accept district/stateCode/districtCode", () => {
  const src = new NewsSource({
    organization: "507f1f77bcf86cd799439011",
    name: "Local Feed",
    feedUrl: "https://example.com/rss.xml",
    createdBy: "507f1f77bcf86cd799439012",
    location: { country: "India", state: "Gujarat", stateCode: "GJ", district: "Ahmedabad", districtCode: "AHM", city: "Ahmedabad", label: "Ahmedabad, Gujarat" },
  });
  assert.equal(src.validateSync(), undefined);
  assert.equal(src.location.district, "Ahmedabad");
  assert.equal(src.location.stateCode, "GJ");

  const legacySrc = new NewsSource({
    organization: "507f1f77bcf86cd799439011",
    name: "Legacy Feed",
    feedUrl: "https://example.com/legacy.xml",
    createdBy: "507f1f77bcf86cd799439012",
    location: { country: "India", state: "Gujarat", city: "Ahmedabad", label: "Ahmedabad" },
  });
  assert.equal(legacySrc.validateSync(), undefined);
  assert.equal(legacySrc.location.district, "");

  const news = new CollectedNews({
    organization: "507f1f77bcf86cd799439011",
    headline: "Test headline",
    location: { country: "India", state: "Gujarat", district: "Surat", city: "Surat", stateCode: "GJ" },
  });
  assert.equal(news.validateSync(), undefined);
  assert.equal(news.location.district, "Surat");
});

test("state/district validation and language normalization helpers work for API/service usage", () => {
  const ok = validateStateDistrict({ stateName: "Gujarat", districtName: "Ahmedabad" });
  assert.equal(ok.valid, true);
  const bad = validateStateDistrict({ stateName: "Gujarat", districtName: "Pune" });
  assert.equal(bad.valid, false);
  assert.equal(normalizeLanguageCode("gu-IN"), "gu");
  assert.equal(getLanguageByCode("Gujarati")?.code, "gu");
});

test("meta endpoints return states, districts, and languages", async () => {
  const statesRes = makeRes();
  await getIndiaStates({}, statesRes, () => {});
  assert.equal(statesRes.statusCode, 200);
  assert.equal(statesRes.payload.data.total, 36);
  assert.ok(statesRes.payload.data.states.some((s) => s.code === "GJ" && s.name === "Gujarat"));

  const districtsRes = makeRes();
  await getIndiaStateDistricts({ params: { stateCode: "GJ" } }, districtsRes, () => {});
  assert.equal(districtsRes.statusCode, 200);
  assert.equal(districtsRes.payload.data.state.name, "Gujarat");
  assert.ok(districtsRes.payload.data.districts.some((d) => d.name === "Ahmedabad"));

  const languagesRes = makeRes();
  await getLanguages({}, languagesRes, () => {});
  assert.equal(languagesRes.statusCode, 200);
  assert.ok(languagesRes.payload.data.total >= 27);
  assert.ok(languagesRes.payload.data.languages.some((l) => l.code === "gu" && l.isIndian === true));

  const badRes = makeRes();
  let err;
  await getIndiaStateDistricts({ params: { stateCode: "XX" } }, badRes, (e) => { err = e; });
  assert.equal(err?.statusCode, 404);
});
