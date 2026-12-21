import { createContext } from "react";

export const AuthContext = createContext(null);

// P0 RBAC foundation: central role->dashboard mapping with safe legacy fallback.
// New org roles default to least-privilege workspace until dedicated panels exist.
const ROLE_DASHBOARD_PATHS = Object.freeze({
  Admin: "/dashboard/admin",
  Editor: "/dashboard/editor",
  Journalist: "/dashboard/journalist",
  ChiefEditor: "/dashboard/chief-editor",
  Reporter: "/dashboard/reporter",
  StateManager: "/dashboard/state-manager",
  EditionManager: "/dashboard/edition-manager",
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

export const getDashboardPathForRole = (role) =>
  ROLE_DASHBOARD_PATHS[role] || "/dashboard/journalist";
