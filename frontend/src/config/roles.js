// Central frontend role registry (P0 foundation).
// Keeps legacy role behavior and provides safe fallbacks for new org roles.

export const LEGACY_ROLES = Object.freeze(["Admin", "Editor", "Journalist"]);

export const ORG_ROLES = Object.freeze([
  "Admin",
  "Editor",
  "Journalist",
  "StateManager",
  "EditionManager",
  "ChiefEditor",
  "Reporter",
  "Designer",
  "PrepressOperator",
  "VerificationOfficer",
  "VerificationSupervisor",
  "AdvertisingManager",
  "CollectionManager",
  "CollectionOperator",
  "DrawOfficer",
  "Auditor",
]);

export const ROLE_LABELS = Object.freeze({
  Admin: "Admin",
  Editor: "Editor",
  Journalist: "Journalist",
  StateManager: "State Manager",
  EditionManager: "Edition Manager",
  ChiefEditor: "Chief Editor",
  Reporter: "Reporter",
  Designer: "Designer",
  PrepressOperator: "Prepress Operator",
  VerificationOfficer: "Verification Officer",
  VerificationSupervisor: "Verification Supervisor",
  AdvertisingManager: "Advertising Manager",
  CollectionManager: "Collection Manager",
  CollectionOperator: "Collection Operator",
  DrawOfficer: "Draw Officer",
  Auditor: "Auditor",
});

export const isKnownOrgRole = (role) => ORG_ROLES.includes(role);

export const getRoleLabel = (role) => ROLE_LABELS[role] || role || "Unknown";

export const hasAnyRole = (role, allowedRoles = []) =>
  !allowedRoles || allowedRoles.length === 0 || allowedRoles.includes(role);

export const DASHBOARD_PATH_BY_ROLE = Object.freeze({
  Admin: "/dashboard/admin",
  Editor: "/dashboard/editor",
  Journalist: "/dashboard/journalist",
  StateManager: "/dashboard/state-manager",
  EditionManager: "/dashboard/edition-manager",
  ChiefEditor: "/dashboard/chief-editor",
  Reporter: "/dashboard/reporter",
  Designer: "/dashboard/designer",
  PrepressOperator: "/dashboard/prepress",
  VerificationOfficer: "/dashboard/verification-officer",
  VerificationSupervisor: "/dashboard/verification-supervisor",
  AdvertisingManager: "/dashboard/advertising",
  CollectionManager: "/dashboard/collection-manager",
  CollectionOperator: "/dashboard/collection-operator",
  DrawOfficer: "/dashboard/draw-officer",
  Auditor: "/dashboard/auditor",
});
