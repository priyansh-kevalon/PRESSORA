import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import reactPlugin from "@vitejs/plugin-react";
import { createServer as createViteServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");
const readSrc = (relative) =>
  fs.readFileSync(path.join(frontendRoot, relative), "utf8");

let viteServer;
let permissionsModule;
let roleRegistry;
let MemoryRouter;
let RoleProtectedRoute;
let AuthContext;
let OrganizationContext;
let authHelpers;
let navDataModule;

test.before(async () => {
  viteServer = await createViteServer({
    root: frontendRoot,
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    plugins: [reactPlugin()],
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
  permissionsModule = await viteServer.ssrLoadModule("/src/utils/permissions.js");
  roleRegistry = await viteServer.ssrLoadModule("/src/config/roles.js");
  const rr = await viteServer.ssrLoadModule("react-router-dom");
  MemoryRouter = rr.MemoryRouter;
  RoleProtectedRoute = (
    await viteServer.ssrLoadModule("/src/components/auth/RoleProtectedRoute.jsx")
  ).default;
  authHelpers = await viteServer.ssrLoadModule("/src/context/authContextValue.js");
  AuthContext = authHelpers.AuthContext;
  OrganizationContext = (
    await viteServer.ssrLoadModule("/src/context/organizationContextValue.js")
  ).OrganizationContext;
  navDataModule = await viteServer.ssrLoadModule("/src/data/dashboardNavData.js");
});

test.after(async () => {
  if (viteServer) await viteServer.close();
});

test("dedicated scoped manager routes are role-protected", () => {
  const router = readSrc("src/routes/AppRouter.jsx");

  assert.match(router, /path="state-manager"/);
  assert.match(router, /allowedRoles=\{\["StateManager"\]\}/);
  assert.match(router, /path="edition-manager"/);
  assert.match(router, /allowedRoles=\{\["EditionManager"\]\}/);
  assert.match(router, /ScopedManagerDashboardPage role="StateManager"/);
  assert.match(router, /ScopedManagerDashboardPage role="EditionManager"/);
});

test("legacy newsroom routes are directly protected while verification panels remain role-scoped", () => {
  const router = readSrc("src/routes/AppRouter.jsx");

  assert.match(
    router,
    /import \{ LEGACY_WORKSPACE_ROLES \} from "\.\.\/data\/dashboardNavData\.js"/
  );

  const legacyPaths = [
    "analytics",
    "profile",
    "settings/organization",
    "ai-newsroom",
    "ai-generator",
    "sources",
    "news-sources",
    "news-sources/:id",
    "news-sources/:id/history",
    "collected-news",
    "news-import",
    "editions/:editionId",
    "media",
  ];

  for (const routePath of legacyPaths) {
    const escaped = routePath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(
      `path="${escaped}"[\\s\\S]{0,320}?allowedRoles=\\{LEGACY_WORKSPACE_ROLES\\}`
    );
    assert.match(router, pattern, `${routePath} must be role-protected`);
  }

  assert.match(
    router,
    /path="newsroom"[\s\S]{0,320}?allowedRoles=\{\[\.\.\.LEGACY_WORKSPACE_ROLES, "ChiefEditor"\]\}/
  );
  assert.match(
    router,
    /path="articles"[\s\S]{0,320}?allowedRoles=\{\[\.\.\.LEGACY_WORKSPACE_ROLES, "ChiefEditor", "Reporter"\]\}/
  );
  assert.match(
    router,
    /path="articles\/:articleId"[\s\S]{0,320}?allowedRoles=\{\[\.\.\.LEGACY_WORKSPACE_ROLES, "ChiefEditor", "Reporter"\]\}/
  );
  const verificationPaths = [
    "verification",
    "verification/reports",
    "verification/reports/:reportId",
    "verification/reports/:reportId/claims",
    "verification/reports/:reportId/evidence",
    "verification/reports/:reportId/disagreements",
    "verification/reports/:reportId/requests",
    "verification/reports/:reportId/editorial-review",
    "verification/reports/:reportId/history",
  ];
  for (const routePath of verificationPaths) {
    const escaped = routePath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(
      `path="${escaped}"[\\s\\S]{0,400}?allowedRoles=\\{\\[\\.\\.\\.LEGACY_WORKSPACE_ROLES, "VerificationOfficer", "VerificationSupervisor"\\]\\}`
    );
    assert.match(router, pattern, `${routePath} must use verification role guards`);
  }

  assert.match(router, /path="newspapers"[\s\S]{0,320}?allowedRoles=\{\[\.\.\.LEGACY_WORKSPACE_ROLES, "Designer", "PrepressOperator"\]\}/);
  assert.match(router, /path="newspapers\/:newspaperId"[\s\S]{0,320}?allowedRoles=\{\[\.\.\.LEGACY_WORKSPACE_ROLES, "Designer", "PrepressOperator"\]\}/);
  assert.match(router, /path="editions"[\s\S]{0,320}?allowedRoles=\{\[\.\.\.LEGACY_WORKSPACE_ROLES, "Designer", "PrepressOperator"\]\}/);
  assert.match(router, /path="editions\/:editionId\/pages"[\s\S]{0,320}?allowedRoles=\{\[\.\.\.LEGACY_WORKSPACE_ROLES, "Designer"\]\}/);
  assert.match(router, /path="templates"[\s\S]{0,320}?allowedRoles=\{\[\.\.\.LEGACY_WORKSPACE_ROLES, "Designer"\]\}/);
  assert.match(router, /path="editions\/:editionId\/print"[\s\S]{0,320}?allowedRoles=\{\[\.\.\.LEGACY_WORKSPACE_ROLES, "Designer", "PrepressOperator"\]\}/);
});

test("sidebar exposes role-specific scoped workspaces and hides legacy modules from scoped roles", () => {
  const nav = readSrc("src/data/dashboardNavData.js");
  const sidebar = readSrc("src/components/dashboard/DashboardSidebar.jsx");

  assert.match(nav, /to: "\/dashboard\/state-manager"/);
  assert.match(nav, /roles: \["StateManager"\]/);
  assert.match(nav, /to: "\/dashboard\/edition-manager"/);
  assert.match(nav, /roles: \["EditionManager"\]/);
  assert.match(nav, /LEGACY_WORKSPACE_ROLES/);
  assert.match(sidebar, /MapPin/);
  assert.match(sidebar, /item\.roles\.includes\(effectiveRole\)/);
});

test("scoped dashboard reads assignments and scoped resource lists only", () => {
  const page = readSrc("src/pages/ScopedManagerDashboardPage.jsx");
  const service = readSrc("src/services/scopedAssignmentService.js");

  assert.match(page, /fetchMyScopedAssignments/);
  assert.match(page, /fetchEditions/);
  assert.match(page, /fetchNewspapers/);
  assert.match(page, /Your Assigned Scopes/);
  assert.match(page, /Edition Status Summary/);
  assert.match(page, /Manage Pages/);
  assert.match(service, /\/scoped-assignments\/me/);
  assert.doesNotMatch(service, /fetch\(/);
});

test("frontend permission maps grant scoped capabilities only to the implemented roles", () => {
  const { PERMISSIONS, hasRolePermission } = permissionsModule;

  assert.equal(
    hasRolePermission("StateManager", PERMISSIONS.STATE_PUBLICATIONS_VIEW),
    true
  );
  assert.equal(
    hasRolePermission("EditionManager", PERMISSIONS.ASSIGNED_EDITIONS_MANAGE),
    true
  );
  assert.equal(
    hasRolePermission("EditionManager", PERMISSIONS.NEWSPAPERS_VIEW),
    false
  );
  // Reporter is an explicit own-content panel role (not a scoped manager).
  assert.equal(hasRolePermission("Reporter", PERMISSIONS.ARTICLES_CREATE), true);
  assert.equal(hasRolePermission("Reporter", PERMISSIONS.EDITIONS_VIEW), false);
  assert.equal(hasRolePermission("Reporter", PERMISSIONS.ARTICLES_APPROVE), false);
});

test("organization role assignment controls expose only backend-assignable membership roles", async () => {
  const backendRoles = await import("../../backend/src/config/roles.js");
  assert.deepEqual(roleRegistry.ORG_ROLES, backendRoles.ASSIGNABLE_ORG_ROLES);

  for (const relativePath of [
    "src/components/dashboard/AddUserModal.jsx",
    "src/pages/OrganizationSettingsPage.jsx",
    "src/pages/UserManagementPage.jsx",
  ]) {
    const source = readSrc(relativePath);
    assert.match(source, /const ROLES = ORG_ROLES;/, relativePath);
    assert.match(source, /getRoleLabel\(r\)/, relativePath);
  }
});

test("RoleProtectedRoute aligns ChiefEditor and Reporter access with sidebar navigation without expanding Reporter scope", () => {
  const { LEGACY_WORKSPACE_ROLES, DASHBOARD_NAV_GROUPS } = navDataModule;
  const newsroomNav = DASHBOARD_NAV_GROUPS[0].items.find((i) => i.id === "newsroom");
  const articlesNav = DASHBOARD_NAV_GROUPS[0].items.find((i) => i.id === "articles");
  const verificationNav = DASHBOARD_NAV_GROUPS[0].items.find((i) => i.id === "verification");

  assert.deepEqual(newsroomNav.roles, [...LEGACY_WORKSPACE_ROLES, "ChiefEditor"]);
  assert.deepEqual(articlesNav.roles, [...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "Reporter"]);
  assert.deepEqual(verificationNav.roles, LEGACY_WORKSPACE_ROLES);

  const renderGuard = (activeRole, allowedRoles, initialEntry) =>
    renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: [initialEntry] },
        React.createElement(
          AuthContext.Provider,
          {
            value: {
              user: { id: "u-1", role: "Journalist" },
              isAuthenticated: true,
              loading: false,
              getDashboardPathForRole: authHelpers.getDashboardPathForRole,
            },
          },
          React.createElement(
            OrganizationContext.Provider,
            { value: { activeRole, loading: false } },
            React.createElement(
              RoleProtectedRoute,
              { allowedRoles },
              React.createElement("div", null, "WORKSPACE_ALLOWED")
            )
          )
        )
      )
    );

  // /dashboard/newsroom allows Admin, Editor, Journalist, ChiefEditor; denies Reporter & Designer
  for (const role of [...LEGACY_WORKSPACE_ROLES, "ChiefEditor"]) {
    const html = renderGuard(role, newsroomNav.roles, "/dashboard/newsroom");
    assert.match(html, /WORKSPACE_ALLOWED/, `${role} should access /dashboard/newsroom`);
  }
  for (const deniedRole of ["Reporter", "Designer", "Auditor"]) {
    const html = renderGuard(deniedRole, newsroomNav.roles, "/dashboard/newsroom");
    assert.match(html, /Access Restricted/, `${deniedRole} must be denied /dashboard/newsroom`);
    assert.doesNotMatch(html, /WORKSPACE_ALLOWED/);
  }
  assert.match(
    renderGuard("Reporter", newsroomNav.roles, "/dashboard/newsroom"),
    /\/dashboard\/reporter/
  );

  // /dashboard/articles & /dashboard/articles/:articleId allow legacy roles + ChiefEditor + Reporter
  for (const role of [...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "Reporter"]) {
    const listHtml = renderGuard(role, articlesNav.roles, "/dashboard/articles");
    const detailHtml = renderGuard(role, articlesNav.roles, "/dashboard/articles/art-1");
    assert.match(listHtml, /WORKSPACE_ALLOWED/, `${role} should access /dashboard/articles`);
    assert.match(detailHtml, /WORKSPACE_ALLOWED/, `${role} should access /dashboard/articles/:articleId`);
  }
  for (const deniedRole of ["Designer", "StateManager", "Auditor"]) {
    const html = renderGuard(deniedRole, articlesNav.roles, "/dashboard/articles");
    assert.match(html, /Access Restricted/, `${deniedRole} must be denied /dashboard/articles`);
    assert.doesNotMatch(html, /WORKSPACE_ALLOWED/);
  }

  // Verification remains restricted from Reporter
  const verificationDenied = renderGuard(
    "Reporter",
    [...LEGACY_WORKSPACE_ROLES, "VerificationOfficer", "VerificationSupervisor"],
    "/dashboard/verification"
  );
  assert.match(verificationDenied, /Access Restricted/);
  assert.doesNotMatch(verificationDenied, /WORKSPACE_ALLOWED/);
});
