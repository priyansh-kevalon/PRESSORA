import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import reactPlugin from "@vitejs/plugin-react";
import { createServer as createViteServer } from "vite";

import {
  LEGACY_WORKSPACE_ROLES,
  ORG_SETTINGS_ROLES,
} from "../src/data/dashboardNavData.js";
import {
  isDashboardPath,
  isDashboardPathAllowedForRole,
  isPlatformSuperAdminPath,
  resolvePostLoginDashboardTarget,
  resolveStaffLoginRedirect,
  sanitizeSafeFromLocation,
} from "../src/utils/loginRedirect.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");
const readSrc = (relative) =>
  fs.readFileSync(path.join(frontendRoot, relative), "utf8");

let viteServer;
let MemoryRouter;
let Route;
let Routes;
let AuthContext;
let OrganizationContext;
let AudienceContext;
let getDashboardPathForRole;
let RoleProtectedRoute;
let AdminDashboardWorkspace;
let AudienceLayout;
let AudienceDashboardPage;
let DashboardRedirectPage;

const renderRouterHtml = (element, initialEntries = ["/"]) =>
  renderToStaticMarkup(
    React.createElement(MemoryRouter, { initialEntries }, element)
  );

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
    resolve: {
      alias: {
        "react-router-dom": path.join(
          frontendRoot,
          "node_modules/react-router-dom/dist/index.mjs"
        ),
        "react-router": path.join(
          frontendRoot,
          "node_modules/react-router/dist/development/index.mjs"
        ),
      },
    },
    ssr: { noExternal: ["react-router-dom", "react-router"] },
  });

  const rr = await viteServer.ssrLoadModule("react-router-dom");
  MemoryRouter = rr.MemoryRouter;
  Route = rr.Route;
  Routes = rr.Routes;

  const authHelpers = await viteServer.ssrLoadModule("/src/context/authContextValue.js");
  AuthContext = authHelpers.AuthContext;
  getDashboardPathForRole = authHelpers.getDashboardPathForRole;
  OrganizationContext = (
    await viteServer.ssrLoadModule("/src/context/organizationContextValue.js")
  ).OrganizationContext;
  AudienceContext = (
    await viteServer.ssrLoadModule("/src/context/audienceContextValue.js")
  ).AudienceContext;
  RoleProtectedRoute = (
    await viteServer.ssrLoadModule("/src/components/auth/RoleProtectedRoute.jsx")
  ).default;
  AdminDashboardWorkspace = (
    await viteServer.ssrLoadModule(
      "/src/components/dashboard/AdminDashboardWorkspace.jsx"
    )
  ).default;
  AudienceLayout = (
    await viteServer.ssrLoadModule("/src/components/audience/AudienceLayout.jsx")
  ).default;
  AudienceDashboardPage = (
    await viteServer.ssrLoadModule("/src/pages/AudienceDashboardPage.jsx")
  ).default;
  DashboardRedirectPage = (
    await viteServer.ssrLoadModule("/src/pages/DashboardRedirectPage.jsx")
  ).default;
});

test.after(async () => {
  if (viteServer) {
    await viteServer.close();
  }
});

test("BUG-05: AdminDashboardWorkspace removes billing status copy and preserves governance links", () => {
  const html = renderRouterHtml(
    React.createElement(AdminDashboardWorkspace, {
      hasOrganization: true,
      activeOrganization: {
        id: "org-1",
        name: "QA Org A",
        slug: "qa-org-a",
        status: "active",
      },
      overview: { stats: {}, recentEditions: [], memberCount: 5 },
      workflow: { stages: [], chartSeries: [] },
      members: [],
      invitations: [],
      mediaSummary: { total: 0, assets: [] },
      activities: [],
    }),
    ["/dashboard/admin"]
  );

  assert.doesNotMatch(html, /billing status/i);
  assert.match(html, /workspace status/);
  assert.match(html, /\/dashboard\/settings\/organization/);
});

test("BUG-06: Reporter accesses /dashboard/profile while Organization Settings stays gated and hidden in Topbar", () => {
  const topbarSrc = readSrc("src/components/dashboard/DashboardTopbar.jsx");
  const routerSrc = readSrc("src/routes/AppRouter.jsx");

  // AppRouter renders UserProfilePage inside ProtectedRoute + DashboardLayout without RoleProtectedRoute
  assert.match(
    routerSrc,
    /path="profile"\s+element=\{<UserProfilePage \/>\}/
  );
  assert.match(
    routerSrc,
    /path="settings\/organization"[\s\S]{0,320}?allowedRoles=\{ORG_SETTINGS_ROLES\}/
  );

  // ORG_SETTINGS_ROLES includes Admin, Editor, Journalist, ChiefEditor; excludes Reporter and scoped roles
  for (const allowedRole of [...LEGACY_WORKSPACE_ROLES, "ChiefEditor"]) {
    assert.equal(ORG_SETTINGS_ROLES.includes(allowedRole), true);
  }
  for (const excludedRole of ["Reporter", "Designer", "PrepressOperator", "Auditor"]) {
    assert.equal(ORG_SETTINGS_ROLES.includes(excludedRole), false);
  }

  // DashboardTopbar gates Organization Settings behind canAccessOrgSettings while keeping My Profile and Logout
  assert.match(topbarSrc, /const canAccessOrgSettings = ORG_SETTINGS_ROLES\.includes\(effectiveRole\)/);
  assert.match(topbarSrc, /to="\/dashboard\/profile"/);
  assert.match(topbarSrc, /\{canAccessOrgSettings && \(\s*<Link\s+to="\/dashboard\/settings\/organization"/);
  assert.match(topbarSrc, /Logout/);

  // Reporter is still denied Organization Settings by RoleProtectedRoute
  const orgSettingsDenied = renderRouterHtml(
    React.createElement(
      AuthContext.Provider,
      {
        value: {
          user: { id: "u-rep", role: "Journalist" },
          isAuthenticated: true,
          loading: false,
          getDashboardPathForRole,
        },
      },
      React.createElement(
        OrganizationContext.Provider,
        { value: { activeRole: "Reporter", loading: false } },
        React.createElement(
          RoleProtectedRoute,
          { allowedRoles: ORG_SETTINGS_ROLES },
          React.createElement("div", null, "ORG_SETTINGS_ALLOWED")
        )
      )
    ),
    ["/dashboard/settings/organization"]
  );
  assert.match(orgSettingsDenied, /Access Restricted/);
  assert.doesNotMatch(orgSettingsDenied, /ORG_SETTINGS_ALLOWED/);
});

test("BUG-07: Participant and Reader logos and profile headings route directly without cross-redirect", () => {
  const renderAudience = ({ accountType, initialEntry }) =>
    renderRouterHtml(
      React.createElement(
        AudienceContext.Provider,
        {
          value: {
            account: {
              id: "aud-1",
              fullName: `QA ${accountType}`,
              email: `${accountType.toLowerCase()}@pressora.test`,
              accountType,
              preferences: { language: "", region: "", categories: [] },
            },
            loading: false,
            error: "",
            logout: async () => {},
          },
        },
        React.createElement(
          Routes,
          null,
          React.createElement(
            Route,
            { path: "/dashboard", element: React.createElement(AudienceLayout) },
            React.createElement(Route, {
              path: "participant/profile",
              element: React.createElement(AudienceDashboardPage),
            }),
            React.createElement(Route, {
              path: "reader/profile",
              element: React.createElement(AudienceDashboardPage),
            })
          )
        )
      ),
      [initialEntry]
    );

  const participantHtml = renderAudience({
    accountType: "Participant",
    initialEntry: "/dashboard/participant/profile",
  });
  assert.match(
    participantHtml,
    /<a[^>]+href="\/dashboard\/participant"[^>]*>[\s\S]*?PRESSORA Reader<\/a>/
  );
  assert.doesNotMatch(participantHtml, /href="\/dashboard\/reader"/);
  assert.match(participantHtml, /Participant preferences/);
  assert.doesNotMatch(participantHtml, /Reader preferences/);
  assert.match(
    participantHtml,
    /Participant accounts currently include reader tools only; no separate participation program is configured\./
  );

  const readerHtml = renderAudience({
    accountType: "Reader",
    initialEntry: "/dashboard/reader/profile",
  });
  assert.match(
    readerHtml,
    /<a[^>]+href="\/dashboard\/reader"[^>]*>[\s\S]*?PRESSORA Reader<\/a>/
  );
  assert.match(readerHtml, /Reader preferences/);
  assert.doesNotMatch(readerHtml, /Participant preferences/);
});

test("BUG-08: sanitizeSafeFromLocation and resolvePostLoginDashboardTarget enforce role-compatible safe redirects", () => {
  // Reject unsafe targets
  for (const unsafe of [
    "//evil.com",
    "//evil.com/dashboard/admin",
    "/\\evil.com",
    "https://evil.com/dashboard",
    "javascript:alert(1)",
    "/login",
    "/register",
    "/reader/login",
    "/reader/register",
    "/dashboard/admin\nSet-Cookie:x=1",
    null,
    undefined,
    123,
    "",
  ]) {
    assert.equal(
      sanitizeSafeFromLocation(unsafe),
      null,
      `Unsafe redirect must be rejected: ${String(unsafe)}`
    );
  }

  // Direct dot-segment traversal is also rejected
  assert.equal(sanitizeSafeFromLocation("/platform/super-admin/../dashboard"), null);

  // Exact platform super-admin and dashboard boundary enforcement
  for (const accepted of [
    "/platform/super-admin",
    "/platform/super-admin/",
    "/platform/super-admin/organizations",
    "/platform/super-admin/accounts",
    "/platform/super-admin/activity",
  ]) {
    const parsed = sanitizeSafeFromLocation(accepted);
    assert.ok(parsed, `Expected valid platform path: ${accepted}`);
    assert.equal(isPlatformSuperAdminPath(parsed.pathname), true);
  }
  for (const rejected of [
    "/platform/super-admin-fake",
    "/platform/super-administrator",
    "/platform/super-admin2/organizations",
    "/dashboard-fake",
  ]) {
    assert.equal(isPlatformSuperAdminPath(rejected), false);
    assert.equal(isDashboardPath(rejected), false);
  }
  assert.deepEqual(
    resolveStaffLoginRedirect({
      pathname: "/platform/super-admin/activity",
      search: "?action=login",
      hash: "#row-1",
    }),
    { to: "/platform/super-admin/activity?action=login#row-1", state: null }
  );
  assert.deepEqual(resolveStaffLoginRedirect("/platform/super-admin-fake"), {
    to: "/dashboard",
    state: null,
  });

  // Compatible deep links are preserved
  assert.equal(
    resolvePostLoginDashboardTarget({
      intendedFrom: "/dashboard/review?status=Submitted",
      activeRole: "ChiefEditor",
      fallbackPath: "/dashboard/chief-editor",
    }),
    "/dashboard/review?status=Submitted"
  );
  assert.equal(
    resolvePostLoginDashboardTarget({
      intendedFrom: "/dashboard/articles/art-99",
      activeRole: "Journalist",
      fallbackPath: "/dashboard/journalist",
    }),
    "/dashboard/articles/art-99"
  );
  assert.equal(
    resolvePostLoginDashboardTarget({
      intendedFrom: "/dashboard/articles/art-99",
      activeRole: "Reporter",
      fallbackPath: "/dashboard/reporter",
    }),
    "/dashboard/articles/art-99"
  );
  assert.equal(
    resolvePostLoginDashboardTarget({
      intendedFrom: "/dashboard/profile",
      activeRole: "Reporter",
      fallbackPath: "/dashboard/reporter",
    }),
    "/dashboard/profile"
  );

  // Incompatible stale destinations redirect safely to the newly signed-in user's dashboard
  assert.equal(
    resolvePostLoginDashboardTarget({
      intendedFrom: "/dashboard/admin",
      activeRole: "Reporter",
      fallbackPath: "/dashboard/reporter",
    }),
    "/dashboard/reporter"
  );
  assert.equal(
    resolvePostLoginDashboardTarget({
      intendedFrom: "/dashboard/review",
      activeRole: "Journalist",
      fallbackPath: "/dashboard/journalist",
    }),
    "/dashboard/journalist"
  );
  assert.equal(
    resolvePostLoginDashboardTarget({
      intendedFrom: "/dashboard/users",
      activeRole: "ChiefEditor",
      fallbackPath: "/dashboard/chief-editor",
    }),
    "/dashboard/chief-editor"
  );
  assert.equal(
    resolvePostLoginDashboardTarget({
      intendedFrom: "//evil.com",
      activeRole: "Admin",
      fallbackPath: "/dashboard/admin",
    }),
    "/dashboard/admin"
  );

  // /dashboard/organization-owner strictly requires actual organization ownership
  assert.equal(
    isDashboardPathAllowedForRole("/dashboard/organization-owner", {
      activeRole: "Admin",
      isOwner: false,
    }),
    false
  );
  assert.equal(
    resolvePostLoginDashboardTarget({
      intendedFrom: "/dashboard/organization-owner",
      activeRole: "Admin",
      isOwner: false,
      fallbackPath: "/dashboard/admin",
    }),
    "/dashboard/admin"
  );
  assert.equal(
    resolvePostLoginDashboardTarget({
      intendedFrom: "/dashboard/organization-owner",
      activeRole: "Admin",
      isOwner: true,
      fallbackPath: "/dashboard/admin",
    }),
    "/dashboard/organization-owner"
  );
});

test("BUG-08: DashboardRedirectPage waits for OrganizationContext loading and resolves role-safe targets", async () => {
  const navSpyPlugin = {
    name: "redirect-spy-router",
    enforce: "pre",
    resolveId(id) {
      if (id === "react-router-dom") return "/__mock-redirect-router.js";
      return null;
    },
    load(id) {
      if (id === "/__mock-redirect-router.js") {
        return `
          import React from "react";
          let currentState = null;
          export const __setMockState = (next) => { currentState = next; };
          export const useLocation = () => ({ pathname: "/dashboard", search: "", state: currentState });
          export const Navigate = ({ to, replace }) =>
            React.createElement("div", null, \`REDIRECT:\${to}|REPLACE:\${String(Boolean(replace))}\`);
        `;
      }
      return null;
    },
  };

  const spyServer = await createViteServer({
    root: frontendRoot,
    configFile: false,
    cacheDir: null,
    plugins: [navSpyPlugin, reactPlugin()],
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    ssr: { noExternal: ["react-router-dom"] },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
  });

  try {
    const mockRr = await spyServer.ssrLoadModule("react-router-dom");
    const spyAuth = await spyServer.ssrLoadModule("/src/context/authContextValue.js");
    const spyOrg = await spyServer.ssrLoadModule(
      "/src/context/organizationContextValue.js"
    );
    const SpyRedirectPage = (
      await spyServer.ssrLoadModule("/src/pages/DashboardRedirectPage.jsx")
    ).default;

    const renderRedirect = ({ orgLoading, activeRole, isOwner = false, intendedFrom }) => {
      mockRr.__setMockState(intendedFrom ? { intendedFrom } : null);
      return renderToStaticMarkup(
        React.createElement(
          spyAuth.AuthContext.Provider,
          {
            value: {
              user: { id: "u-1", role: "Journalist" },
              isAuthenticated: true,
              loading: false,
              getDashboardPathForRole: spyAuth.getDashboardPathForRole,
            },
          },
          React.createElement(
            spyOrg.OrganizationContext.Provider,
            {
              value: {
                activeOrganization: { id: "org-1", isOwner },
                activeRole,
                loading: orgLoading,
              },
            },
            React.createElement(SpyRedirectPage)
          )
        )
      );
    };

    // Waits while OrganizationContext is loading before evaluating intendedFrom
    const waitingHtml = renderRedirect({
      orgLoading: true,
      activeRole: "Journalist",
      intendedFrom: "/dashboard/admin",
    });
    assert.match(waitingHtml, /Routing to your newsroom workspace/);
    assert.doesNotMatch(waitingHtml, /REDIRECT:/);

    // Incompatible intendedFrom redirects Reporter to /dashboard/reporter
    assert.match(
      renderRedirect({
        orgLoading: false,
        activeRole: "Reporter",
        intendedFrom: "/dashboard/admin",
      }),
      /REDIRECT:\/dashboard\/reporter\|REPLACE:true/
    );

    // Compatible intendedFrom preserves ChiefEditor /dashboard/review
    assert.match(
      renderRedirect({
        orgLoading: false,
        activeRole: "ChiefEditor",
        intendedFrom: "/dashboard/review",
      }),
      /REDIRECT:\/dashboard\/review\|REPLACE:true/
    );

    // Non-owner Admin cannot resume /dashboard/organization-owner
    assert.match(
      renderRedirect({
        orgLoading: false,
        activeRole: "Admin",
        isOwner: false,
        intendedFrom: "/dashboard/organization-owner",
      }),
      /REDIRECT:\/dashboard\/admin\|REPLACE:true/
    );

    // Actual owner Admin resumes /dashboard/organization-owner
    assert.match(
      renderRedirect({
        orgLoading: false,
        activeRole: "Admin",
        isOwner: true,
        intendedFrom: "/dashboard/organization-owner",
      }),
      /REDIRECT:\/dashboard\/organization-owner\|REPLACE:true/
    );
  } finally {
    await spyServer.close();
  }
});
