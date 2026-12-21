/**
 * Scoped RBAC assignment foundation.
 *
 * Scope types are explicit and validated server-side. Unsupported target
 * resolvers fail closed.
 */
export const SCOPE_TYPES = Object.freeze({
  STATE: "state",
  PUBLICATION: "publication",
  EDITION: "edition",
  COLLECTION_CENTER: "collection_center",
});

export const SCOPE_TYPE_VALUES = Object.freeze(Object.values(SCOPE_TYPES));

// Entity-backed scopes require a DB object reference in the same organization.
// Attribute-backed scopes require a normalized scopeKey.
export const SCOPE_TYPE_DEFS = Object.freeze({
  [SCOPE_TYPES.STATE]: Object.freeze({
    type: SCOPE_TYPES.STATE,
    mode: "key",
    refModel: null,
    label: "State",
  }),
  [SCOPE_TYPES.PUBLICATION]: Object.freeze({
    type: SCOPE_TYPES.PUBLICATION,
    mode: "ref",
    refModel: "Newspaper",
    label: "Publication",
  }),
  [SCOPE_TYPES.EDITION]: Object.freeze({
    type: SCOPE_TYPES.EDITION,
    mode: "ref",
    refModel: "Edition",
    label: "Edition",
  }),
  [SCOPE_TYPES.COLLECTION_CENTER]: Object.freeze({
    type: SCOPE_TYPES.COLLECTION_CENTER,
    mode: "ref",
    refModel: "CollectionCenter",
    label: "Collection Center",
  }),
});

export const isValidScopeType = (value) => SCOPE_TYPE_VALUES.includes(value);

export const getScopeTypeDef = (value) => SCOPE_TYPE_DEFS[value] || null;

export const normalizeScopeKey = (value) => {
  if (typeof value !== "string") return "";
  return value.trim().replace(/\s+/g, " ").toUpperCase();
};
