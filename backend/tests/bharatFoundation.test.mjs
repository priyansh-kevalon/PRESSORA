import assert from "node:assert/strict";
import test from "node:test";

import {
  INDIA_STATES_AND_UTS,
  INDIA_STATES,
  INDIA_UNION_TERRITORIES,
  INDIA_STATES_BY_CODE,
} from "../src/constants/indiaGeo.js";
import {
  LANGUAGES,
  INDIAN_LANGUAGES,
  LANGUAGES_BY_CODE,
} from "../src/constants/languages.js";
import {
  findIndiaState,
  listDistrictsForState,
  findIndiaDistrict,
  validateStateDistrict,
} from "../src/utils/indiaGeoUtils.js";
import {
  normalizeLanguageCode,
  getLanguageByCode,
  getFontStackForLanguage,
  getLanguageDirection,
  isSupportedLanguage,
} from "../src/utils/languageUtils.js";

test("india geo master contains all 28 states and 8 union territories", () => {
  assert.equal(INDIA_STATES_AND_UTS.length, 36);
  assert.equal(INDIA_STATES.length, 28);
  assert.equal(INDIA_UNION_TERRITORIES.length, 8);

  const names = new Set(INDIA_STATES_AND_UTS.map((s) => s.name));
  const requiredStates = [
    "Andhra Pradesh","Arunachal Pradesh","Assam","Bihar","Chhattisgarh","Goa","Gujarat","Haryana",
    "Himachal Pradesh","Jharkhand","Karnataka","Kerala","Madhya Pradesh","Maharashtra","Manipur",
    "Meghalaya","Mizoram","Nagaland","Odisha","Punjab","Rajasthan","Sikkim","Tamil Nadu","Telangana",
    "Tripura","Uttar Pradesh","Uttarakhand","West Bengal",
  ];
  const requiredUTs = [
    "Andaman and Nicobar Islands","Chandigarh","Dadra and Nagar Haveli and Daman and Diu",
    "Delhi","Jammu and Kashmir","Ladakh","Lakshadweep","Puducherry",
  ];
  for (const n of [...requiredStates, ...requiredUTs]) {
    assert.ok(names.has(n), `missing state/UT: ${n}`);
  }
});

test("state lookup works by code, name, and slug (case-insensitive)", () => {
  const byCode = findIndiaState({ code: "GJ" });
  assert.equal(byCode?.name, "Gujarat");
  assert.equal(byCode?.type, "state");

  const byName = findIndiaState({ name: "tamil nadu" });
  assert.equal(byName?.code, "TN");

  const bySlug = findIndiaState({ slug: "andaman-and-nicobar-islands" });
  assert.equal(bySlug?.type, "union_territory");

  const ut = findIndiaState({ code: "dl" });
  assert.equal(ut?.name, "Delhi");

  assert.equal(findIndiaState({ code: "XX" }), null);
  assert.equal(findIndiaState({ name: "Atlantis" }), null);
});

test("district lookup returns district within the correct state", () => {
  const r = findIndiaDistrict({ stateName: "Gujarat", districtName: "Ahmedabad" });
  assert.equal(r?.state.name, "Gujarat");
  assert.equal(r?.district.name, "Ahmedabad");

  const byCode = findIndiaDistrict({ stateCode: "MH", districtName: "Pune" });
  assert.equal(byCode?.state.name, "Maharashtra");

  const southAndaman = findIndiaDistrict({ stateCode: "AN", districtName: "South Andaman" });
  assert.equal(southAndaman?.state.name, "Andaman and Nicobar Islands");

  assert.ok(listDistrictsForState({ code: "GJ" }).length >= 30);
  assert.deepEqual(listDistrictsForState({ code: "XX" }), []);
});

test("invalid state/district combinations are detected", () => {
  const mismatch = validateStateDistrict({ stateName: "Gujarat", districtName: "Pune" });
  assert.equal(mismatch.valid, false);
  assert.equal(mismatch.reason, "DISTRICT_NOT_IN_STATE");
  assert.equal(mismatch.state?.name, "Gujarat");
  assert.equal(mismatch.district, null);

  const badState = validateStateDistrict({ stateName: "NotAState", districtName: "Pune" });
  assert.equal(badState.valid, false);
  assert.equal(badState.reason, "INVALID_STATE");

  const ok = validateStateDistrict({ stateCode: "TN", districtName: "Chennai" });
  assert.equal(ok.valid, true);
  assert.equal(ok.reason, "OK");
  assert.equal(ok.district?.name, "Chennai");

  const missingDistrict = validateStateDistrict({ stateName: "Gujarat", districtName: "" });
  assert.equal(missingDistrict.valid, true);
  assert.equal(missingDistrict.reason, "DISTRICT_NOT_PROVIDED");
});

test("language registry contains required Indian and existing international languages", () => {
  const requiredIndian = [
    "hi","gu","mr","bn","ta","te","kn","ml","pa","or","as","ur","sa","ks","kok","mni","ne","brx","doi","mai","sat"
  ];
  for (const code of requiredIndian) {
    const lang = LANGUAGES_BY_CODE[code];
    assert.ok(lang, `missing indian language code: ${code}`);
    assert.equal(lang.isIndian, true);
    assert.ok(lang.name);
    assert.ok(lang.nativeName);
    assert.ok(lang.script);
    assert.ok(lang.direction === "ltr" || lang.direction === "rtl");
    assert.ok(lang.fontStack.includes(","));
  }
  assert.equal(INDIAN_LANGUAGES.length >= 21, true);

  for (const code of ["en","es","fr","de","ar","pt"]) {
    const lang = LANGUAGES_BY_CODE[code];
    assert.ok(lang, `missing existing language: ${code}`);
    assert.equal(lang.isIndian, false);
  }

  // total sanity
  assert.equal(LANGUAGES.length, INDIAN_LANGUAGES.length + 6);
});

test("language lookup works by code and name", () => {
  const gu = getLanguageByCode("gu");
  assert.equal(gu?.name, "Gujarati");
  assert.equal(gu?.script, "Gujarati");

  const byName = getLanguageByCode("Hindi");
  assert.equal(byName?.code, "hi");

  const urdu = getLanguageByCode("ur");
  assert.equal(urdu?.direction, "rtl");

  const unknown = getLanguageByCode("xx-not-real");
  assert.equal(unknown, null);

  assert.equal(isSupportedLanguage("en"), true);
  assert.equal(isSupportedLanguage("klingon"), false);
});

test("language code normalization handles codes, names, and BCP-47 variants", () => {
  assert.equal(normalizeLanguageCode("en"), "en");
  assert.equal(normalizeLanguageCode("EN-in"), "en");
  assert.equal(normalizeLanguageCode("gu_IN"), "gu");
  assert.equal(normalizeLanguageCode("hi-IN"), "hi");
  assert.equal(normalizeLanguageCode("Gujarati"), "gu");
  assert.equal(normalizeLanguageCode("  Marathi  "), "mr");
  assert.equal(normalizeLanguageCode("bangla"), "bn"); // alias
  assert.equal(normalizeLanguageCode("Oriya"), "or"); // alias
  assert.equal(normalizeLanguageCode(""), "");
  assert.equal(normalizeLanguageCode(null), "");
  assert.equal(normalizeLanguageCode("unknown-lang"), "");
});

test("font-stack selection returns script-appropriate stack with safe fallback", () => {
  const gu = getFontStackForLanguage("gu");
  assert.match(gu, /Noto Sans Gujarati/);
  assert.match(gu, /Shruti/);

  const hi = getFontStackForLanguage("hi");
  assert.match(hi, /Noto Sans Devanagari/);

  const ur = getFontStackForLanguage("ur");
  assert.match(ur, /Noto Nastaliq Urdu|Noto Sans Arabic/);

  const en = getFontStackForLanguage("English");
  assert.match(en, /Inter|Arial/);

  const unknown = getFontStackForLanguage("xx-unknown");
  assert.match(unknown, /Inter|Arial|sans-serif/);

  assert.equal(getLanguageDirection("ur"), "rtl");
  assert.equal(getLanguageDirection("ar"), "rtl");
  assert.equal(getLanguageDirection("gu"), "ltr");
  assert.equal(getLanguageDirection("unknown"), "ltr");
});

test("every state has at least one district and unique codes/names", () => {
  const codes = new Set();
  const names = new Set();
  for (const s of INDIA_STATES_AND_UTS) {
    assert.ok(s.code, `missing code for ${s.name}`);
    assert.ok(s.name);
    assert.ok(s.type === "state" || s.type === "union_territory");
    assert.ok(Array.isArray(s.districts) && s.districts.length > 0, `no districts for ${s.name}`);
    assert.ok(!codes.has(s.code), `duplicate code ${s.code}`);
    assert.ok(!names.has(s.name.toLowerCase()), `duplicate name ${s.name}`);
    codes.add(s.code);
    names.add(s.name.toLowerCase());

    const dNames = new Set();
    for (const d of s.districts) {
      assert.ok(d.name && d.slug, `bad district entry in ${s.name}`);
      const key = d.name.toLowerCase();
      assert.ok(!dNames.has(key), `duplicate district ${d.name} in ${s.name}`);
      dNames.add(key);
    }
  }
  // sanity check a known mapping
  assert.equal(INDIA_STATES_BY_CODE["gj"].name, "Gujarat");
});
