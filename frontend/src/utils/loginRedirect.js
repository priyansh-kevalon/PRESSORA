import { LEGACY_WORKSPACE_ROLES, ORG_SETTINGS_ROLES } from "../data/dashboardNavData.js";

export const PLATFORM_SUPER_ADMIN_BASE = "/platform/super-admin";

const BLOCKED_AUTH_PATHS = new Set([
  "/login",
  "/register",
  "/reader/login",
  "/reader/register",
]);

const EDITORIAL_AND_CHIEF = [...LEGACY_WORKSPACE_ROLES, "ChiefEditor"];
const VERIFICATION_ROLES = [
  ...EDITORIAL_AND_CHIEF,
  "VerificationOfficer",
  "VerificationSupervisor",
];
const PRINT_READ_ROLES = [...EDITORIAL_AND_CHIEF, "Designer", "PrepressOperator"];
const DESIGN_ROLES = [...EDITORIAL_AND_CHIEF, "Designer"];

const EXACT_DASHBOARD_ROUTE_ROLES = new Map([
  ["/dashboard/admin", ["Admin"]],
  ["/dashboard/editor", ["Admin", "Editor"]],
  ["/dashboard/journalist", LEGACY_WORKSPACE_ROLES],
  ["/dashboard/reporter", ["Reporter"]],
  ["/dashboard/chief-editor", ["ChiefEditor"]],
  ["/dashboard/state-manager", ["StateManager"]],
  ["/dashboard/edition-manager", ["EditionManager"]],
  ["/dashboard/designer", ["Designer"]],
  ["/dashboard/prepress", ["PrepressOperator"]],
  ["/dashboard/advertising", ["Admin", "AdvertisingManager"]],
  ["/dashboard/collection-manager", ["CollectionManager"]],
  ["/dashboard/collection-operator", ["CollectionOperator"]],
  ["/dashboard/verification-officer", ["VerificationOfficer"]],
  ["/dashboard/verification-supervisor", ["VerificationSupervisor"]],
  ["/dashboard/auditor", ["Admin", "Auditor"]],
  ["/dashboard/draw-officer", ["DrawOfficer"]],
  ["/dashboard/newsroom", EDITORIAL_AND_CHIEF],
  ["/dashboard/articles", [...EDITORIAL_AND_CHIEF, "Reporter"]],
  ["/dashboard/review", ["Admin", "Editor", "ChiefEditor"]],
  ["/dashboard/verification", VERIFICATION_ROLES],
  ["/dashboard/verification/reports", VERIFICATION_ROLES],
  ["/dashboard/analytics", EDITORIAL_AND_CHIEF],
  ["/dashboard/users", ["Admin"]],
  ["/dashboard/settings/organization", ORG_SETTINGS_ROLES],
  ["/dashboard/ai-newsroom", EDITORIAL_AND_CHIEF],
  ["/dashboard/ai-generator", EDITORIAL_AND_CHIEF],
  ["/dashboard/sources", EDITORIAL_AND_CHIEF],
  ["/dashboard/news-sources", EDITORIAL_AND_CHIEF],
  ["/dashboard/collected-news", EDITORIAL_AND_CHIEF],
  ["/dashboard/news-import", EDITORIAL_AND_CHIEF],
  ["/dashboard/newspapers", PRINT_READ_ROLES],
  ["/dashboard/editions", PRINT_READ_ROLES],
  ["/dashboard/editions/create", ["Admin", "Editor", "ChiefEditor"]],
  ["/dashboard/templates", DESIGN_ROLES],
  ["/dashboard/media", EDITORIAL_AND_CHIEF],
]);

const PARAMETERIZED_DASHBOARD_ROUTES = [
  {
    pattern: /^\/dashboard\/articles\/[^/]+$/,
    roles: [...EDITORIAL_AND_CHIEF, "Reporter"],
  },
  {
    pattern:
      /^\/dashboard\/verification\/reports\/[^/]+(?:\/(?:claims|evidence|disagreements|requests|editorial-review|history))?$/,
    roles: VERIFICATION_ROLES,
  },
  {
    pattern: /^\/dashboard\/news-sources\/[^/]+(?:\/history)?$/,
    roles: EDITORIAL_AND_CHIEF,
  },
  {
    pattern: /^\/dashboard\/newspapers\/[^/]+$/,
    roles: PRINT_READ_ROLES,
  },
  {
    pattern: /^\/dashboard\/editions\/[^/]+\/pages$/,
    roles: DESIGN_ROLES,
  },
  {
    pattern: /^\/dashboard\/editions\/[^/]+\/print$/,
    roles: PRINT_READ_ROLES,
  },
  {
    pattern: /^\/dashboard\/editions\/[^/]+$/,
    roles: EDITORIAL_AND_CHIEF,
  },
];

const normalizePathname = (pathname) => {
  if (pathname.length > 1) {
    return pathname.replace(/\/+$/, "");
  }
  return pathname;
};

const hasControlChars = (value) => {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) {
      return true;
    }
  }
  return false;
};

const isSafePathSegmentString = (value) => {
  if (typeof value !== "string" || !value) return false;
  if (hasControlChars(value)) return false;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return false;
  }
  if (value.split("/").some((segment) => segment === "..")) {
    return false;
  }
  return !/\s/.test(value);
};

/**
 * Validates and normalizes an internal redirect target from React Router `state.from`
 * or a path string, rejecting external, protocol-relative, control-char, and auth routes.
 */
export const sanitizeSafeFromLocation = (from) => {
  let rawPathname = "";
  let rawSearch = "";
  let rawHash = "";

  if (typeof from === "string") {
    const hashIdx = from.indexOf("#");
    const withoutHash = hashIdx >= 0 ? from.slice(0, hashIdx) : from;
    rawHash = hashIdx >= 0 ? from.slice(hashIdx) : "";
    const qIdx = withoutHash.indexOf("?");
    rawPathname = qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash;
    rawSearch = qIdx >= 0 ? withoutHash.slice(qIdx) : "";
  } else if (from && typeof from === "object" && typeof from.pathname === "string") {
    rawPathname = from.pathname;
    rawSearch = typeof from.search === "string" ? from.search : "";
    rawHash = typeof from.hash === "string" ? from.hash : "";
  } else {
    return null;
  }

  if (!isSafePathSegmentString(rawPathname)) return null;
  const pathname = normalizePathname(rawPathname);
  if (BLOCKED_AUTH_PATHS.has(pathname)) return null;

  if (rawSearch && (!rawSearch.startsWith("?") || hasControlChars(rawSearch))) {
    return null;
  }
  if (rawHash && (!rawHash.startsWith("#") || hasControlChars(rawHash))) {
    return null;
  }

  return {
    pathname,
    fullPath: `${pathname}${rawSearch}${rawHash}`,
  };
};

/**
 * Matches only the exact `/platform/super-admin` root or nested `/platform/super-admin/*` routes.
 */
export const isPlatformSuperAdminPath = (pathname) =>
  typeof pathname === "string" &&
  (pathname === PLATFORM_SUPER_ADMIN_BASE ||
    pathname.startsWith(`${PLATFORM_SUPER_ADMIN_BASE}/`));

/**
 * Matches only `/dashboard` or nested `/dashboard/*` paths.
 */
export const isDashboardPath = (pathname) =>
  typeof pathname === "string" &&
  (pathname === "/dashboard" || pathname.startsWith("/dashboard/"));

/**
 * Resolves the safe post-login navigation `{ to, state }` target shared by LoginForm and LoginPage.
 */
export const resolveStaffLoginRedirect = (from) => {
  const safeFrom = sanitizeSafeFromLocation(from);
  if (!safeFrom) {
    return { to: "/dashboard", state: null };
  }

  if (isPlatformSuperAdminPath(safeFrom.pathname)) {
    return { to: safeFrom.fullPath, state: null };
  }

  if (isDashboardPath(safeFrom.pathname)) {
    return {
      to: "/dashboard",
      state: { intendedFrom: safeFrom.fullPath },
    };
  }

  return { to: "/dashboard", state: null };
};

/**
 * Checks whether a normalized staff `/dashboard/*` path is permitted for `activeRole`/`isOwner`.
 */
export const isDashboardPathAllowedForRole = (
  target,
  { activeRole = "", isOwner = false } = {}
) => {
  const parsed = sanitizeSafeFromLocation(target);
  if (!parsed) return false;
  const { pathname } = parsed;

  if (pathname === "/dashboard/profile") {
    return true;
  }
  if (pathname === "/dashboard/organization-owner") {
    return isOwner === true;
  }

  const exactRoles = EXACT_DASHBOARD_ROUTE_ROLES.get(pathname);
  if (exactRoles) {
    return Boolean(activeRole && exactRoles.includes(activeRole));
  }

  for (const entry of PARAMETERIZED_DASHBOARD_ROUTES) {
    if (entry.pattern.test(pathname)) {
      return Boolean(activeRole && entry.roles.includes(activeRole));
    }
  }

  return false;
};

/**
 * Resolves the post-login staff dashboard target after OrganizationContext finishes loading.
 */
export const resolvePostLoginDashboardTarget = ({
  intendedFrom = "",
  activeRole = "",
  isOwner = false,
  fallbackPath = "/dashboard/journalist",
} = {}) => {
  const parsed = sanitizeSafeFromLocation(intendedFrom);
  if (!parsed || parsed.pathname === "/dashboard") {
    return fallbackPath;
  }

  if (isDashboardPathAllowedForRole(parsed.fullPath, { activeRole, isOwner })) {
    return parsed.fullPath;
  }

  return fallbackPath;
};
