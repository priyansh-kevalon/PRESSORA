/**
 * Central role registry for PRESSORA.
 *
 * P0 RBAC foundation:
 * - Preserves legacy Admin/Editor/Journalist behavior.
 * - Adds compatible organization-membership role keys for planned panels.
 * - Does NOT add platform super-admin, reader/participant, or agency integration
 *   identities as organization membership roles.
 * - New roles are accepted by schema/validation but receive no permissions by
 *   default (deny-by-default) until explicitly mapped in permissions.js.
 */

export const USER_ROLES = Object.freeze({
  ADMIN: "Admin",
  EDITOR: "Editor",
  JOURNALIST: "Journalist",
});

export const LEGACY_ORG_ROLES = Object.freeze([
  USER_ROLES.ADMIN,
  USER_ROLES.EDITOR,
  USER_ROLES.JOURNALIST,
]);

// Additive organization-membership roles; panel capabilities are mapped explicitly.
export const ORG_ROLE_KEYS = Object.freeze({
  ADMIN: "Admin",
  EDITOR: "Editor",
  JOURNALIST: "Journalist",
  STATE_MANAGER: "StateManager",
  EDITION_MANAGER: "EditionManager",
  CHIEF_EDITOR: "ChiefEditor",
  REPORTER: "Reporter",
  DESIGNER: "Designer",
  PREPRESS_OPERATOR: "PrepressOperator",
  VERIFICATION_OFFICER: "VerificationOfficer",
  VERIFICATION_SUPERVISOR: "VerificationSupervisor",
  ADVERTISING_MANAGER: "AdvertisingManager",
  COLLECTION_MANAGER: "CollectionManager",
  COLLECTION_OPERATOR: "CollectionOperator",
  DRAW_OFFICER: "DrawOfficer",
  AUDITOR: "Auditor",
});

export const ORG_MEMBERSHIP_ROLES = Object.freeze(Object.values(ORG_ROLE_KEYS));

export const ROLE_META = Object.freeze({
  [ORG_ROLE_KEYS.ADMIN]: {
    key: ORG_ROLE_KEYS.ADMIN,
    label: "Admin",
    legacy: true,
    scope: "organization",
    dashboardPath: "/dashboard/admin",
  },
  [ORG_ROLE_KEYS.EDITOR]: {
    key: ORG_ROLE_KEYS.EDITOR,
    label: "Editor",
    legacy: true,
    scope: "organization",
    dashboardPath: "/dashboard/editor",
  },
  [ORG_ROLE_KEYS.JOURNALIST]: {
    key: ORG_ROLE_KEYS.JOURNALIST,
    label: "Journalist",
    legacy: true,
    scope: "organization",
    dashboardPath: "/dashboard/journalist",
  },
  [ORG_ROLE_KEYS.STATE_MANAGER]: {
    key: ORG_ROLE_KEYS.STATE_MANAGER,
    label: "State Manager",
    legacy: false,
    scope: "assigned_state_or_publication",
    dashboardPath: "/dashboard/state-manager",
  },
  [ORG_ROLE_KEYS.EDITION_MANAGER]: {
    key: ORG_ROLE_KEYS.EDITION_MANAGER,
    label: "Edition Manager",
    legacy: false,
    scope: "assigned_edition",
    dashboardPath: "/dashboard/edition-manager",
  },
  [ORG_ROLE_KEYS.CHIEF_EDITOR]: {
    key: ORG_ROLE_KEYS.CHIEF_EDITOR,
    label: "Chief Editor",
    legacy: false,
    scope: "organization",
    dashboardPath: "/dashboard/chief-editor",
  },
  [ORG_ROLE_KEYS.REPORTER]: {
    key: ORG_ROLE_KEYS.REPORTER,
    label: "Reporter",
    legacy: false,
    scope: "organization",
    dashboardPath: "/dashboard/reporter",
  },
  [ORG_ROLE_KEYS.DESIGNER]: {
    key: ORG_ROLE_KEYS.DESIGNER,
    label: "Designer",
    legacy: false,
    scope: "organization",
    dashboardPath: "/dashboard/designer",
  },
  [ORG_ROLE_KEYS.PREPRESS_OPERATOR]: {
    key: ORG_ROLE_KEYS.PREPRESS_OPERATOR,
    label: "Prepress Operator",
    legacy: false,
    scope: "organization",
    dashboardPath: "/dashboard/prepress",
  },
  [ORG_ROLE_KEYS.VERIFICATION_OFFICER]: {
    key: ORG_ROLE_KEYS.VERIFICATION_OFFICER,
    label: "Verification Officer",
    legacy: false,
    scope: "assigned_verification_reports",
    dashboardPath: "/dashboard/verification-officer",
  },
  [ORG_ROLE_KEYS.VERIFICATION_SUPERVISOR]: {
    key: ORG_ROLE_KEYS.VERIFICATION_SUPERVISOR,
    label: "Verification Supervisor",
    legacy: false,
    scope: "organization",
    dashboardPath: "/dashboard/verification-supervisor",
  },
  [ORG_ROLE_KEYS.ADVERTISING_MANAGER]: {
    key: ORG_ROLE_KEYS.ADVERTISING_MANAGER,
    label: "Advertising Manager",
    legacy: false,
    scope: "organization",
    dashboardPath: "/dashboard/advertising",
  },
  [ORG_ROLE_KEYS.COLLECTION_MANAGER]: {
    key: ORG_ROLE_KEYS.COLLECTION_MANAGER,
    label: "Collection Manager",
    legacy: false,
    scope: "assigned_collection_center",
    dashboardPath: "/dashboard/collection-manager",
  },
  [ORG_ROLE_KEYS.COLLECTION_OPERATOR]: {
    key: ORG_ROLE_KEYS.COLLECTION_OPERATOR,
    label: "Collection Operator",
    legacy: false,
    scope: "assigned_collection_center",
    dashboardPath: "/dashboard/collection-operator",
  },
  [ORG_ROLE_KEYS.DRAW_OFFICER]: {
    key: ORG_ROLE_KEYS.DRAW_OFFICER,
    label: "Draw Officer",
    legacy: false,
    scope: "no_draw_domain",
    dashboardPath: "/dashboard/draw-officer",
  },
  [ORG_ROLE_KEYS.AUDITOR]: {
    key: ORG_ROLE_KEYS.AUDITOR,
    label: "Auditor",
    legacy: false,
    scope: "organization",
    dashboardPath: "/dashboard/auditor",
  },
});

export const ORG_ROLE_VALUES = ORG_MEMBERSHIP_ROLES;

export const isLegacyOrgRole = (role) => LEGACY_ORG_ROLES.includes(role);

export const isValidOrgRole = (role) => ORG_MEMBERSHIP_ROLES.includes(role);

export const normalizeOrgRole = (role) => (isValidOrgRole(role) ? role : null);

export const getRoleMeta = (role) => ROLE_META[role] || null;

export const getRoleLabel = (role) => ROLE_META[role]?.label || role || "";

export const getDashboardPathForRole = (role) =>
  ROLE_META[role]?.dashboardPath || "/dashboard/journalist";

// Roles that may be assigned through existing membership/invitation admin flows.
// Platform/audience/integration identities are intentionally excluded.
export const ASSIGNABLE_ORG_ROLES = ORG_MEMBERSHIP_ROLES;

// Global user.role remains legacy-only for auth/session compatibility.
export const isValidLegacyUserRole = (role) => LEGACY_ORG_ROLES.includes(role);
