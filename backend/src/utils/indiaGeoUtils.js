import {
  INDIA_STATES_AND_UTS,
  INDIA_STATES_BY_CODE,
  INDIA_STATES_BY_NAME,
  INDIA_STATES_BY_SLUG,
} from "../constants/indiaGeo.js";

const norm = (value) => String(value ?? "").trim().toLowerCase();
const normSlug = (value) =>
  norm(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/**
 * Find a state/UT by code, exact name, or slug (case-insensitive).
 * Returns the state object or null.
 */
export const findIndiaState = ({ code, name, slug } = {}) => {
  if (code) {
    const hit = INDIA_STATES_BY_CODE[norm(code)];
    if (hit) return hit;
  }
  if (name) {
    const hit = INDIA_STATES_BY_NAME[norm(name)];
    if (hit) return hit;
  }
  if (slug) {
    const hit = INDIA_STATES_BY_SLUG[normSlug(slug)];
    if (hit) return hit;
  }
  // Fallback: try any single identifier against common fields
  const single = code || name || slug;
  if (single) {
    const n = norm(single);
    const ns = normSlug(single);
    return (
      INDIA_STATES_BY_CODE[n] ||
      INDIA_STATES_BY_NAME[n] ||
      INDIA_STATES_BY_SLUG[ns] ||
      null
    );
  }
  return null;
};

/**
 * List all states/UTs. Optionally filter by type ('state' | 'union_territory').
 */
export const listIndiaStates = ({ type } = {}) => {
  if (!type) return INDIA_STATES_AND_UTS;
  const t = norm(type);
  return INDIA_STATES_AND_UTS.filter((s) => s.type === t);
};

/**
 * Find a district within a state/UT.
 * state selector: { stateCode } or { stateName } or { state } (code/name/slug).
 * district selector: { districtName } or { districtSlug } or { district }.
 * Returns { state, district } or null.
 */
export const findIndiaDistrict = ({
  stateCode,
  stateName,
  stateSlug,
  state,
  districtName,
  districtSlug,
  district,
} = {}) => {
  const stateObj = findIndiaState({
    code: stateCode,
    name: stateName || state,
    slug: stateSlug || state,
  });
  if (!stateObj) return null;

  const dName = districtName || district;
  const dSlug = districtSlug || district;
  const nName = dName ? norm(dName) : "";
  const nSlug = dSlug ? normSlug(dSlug) : "";

  const found = stateObj.districts.find((d) => {
    if (nName && norm(d.name) === nName) return true;
    if (nSlug && d.slug === nSlug) return true;
    return false;
  });

  return found ? { state: stateObj, district: found } : null;
};

/**
 * List districts for a state/UT. Returns [] for unknown state.
 */
export const listDistrictsForState = (stateSelector = {}) => {
  const stateObj = findIndiaState(
    typeof stateSelector === "string" ? { name: stateSelector } : stateSelector
  );
  return stateObj ? stateObj.districts : [];
};

/**
 * Validate that a district belongs to the given state/UT.
 * Returns { valid, state, district, reason }.
 */
export const validateStateDistrict = ({
  stateCode,
  stateName,
  state,
  districtName,
  district,
} = {}) => {
  const stateObj = findIndiaState({ code: stateCode, name: stateName || state, slug: state });
  if (!stateObj) {
    return { valid: false, state: null, district: null, reason: "INVALID_STATE" };
  }
  const dName = districtName || district;
  if (!dName || !String(dName).trim()) {
    return { valid: true, state: stateObj, district: null, reason: "DISTRICT_NOT_PROVIDED" };
  }
  const match = findIndiaDistrict({
    stateCode: stateObj.code,
    districtName: dName,
  });
  if (!match) {
    return {
      valid: false,
      state: stateObj,
      district: null,
      reason: "DISTRICT_NOT_IN_STATE",
    };
  }
  return { valid: true, state: match.state, district: match.district, reason: "OK" };
};

/**
 * Normalize a state name/code to the canonical state object (or null).
 */
export const normalizeIndiaState = (input) => findIndiaState({ name: input, code: input, slug: input });
