import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let viteServer;
let getDashboardPathForRole;
let hasRolePermission;
let hasAudiencePermission;
let PERMISSIONS;

test.before(async () => {
  viteServer = await createViteServer({
    root: frontendRoot,
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, watch: null },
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

  ({ getDashboardPathForRole } = await viteServer.ssrLoadModule(
    "/src/context/authContextValue.js"
  ));
  ({ hasRolePermission, hasAudiencePermission, PERMISSIONS } =
    await viteServer.ssrLoadModule("/src/utils/permissions.js"));
});

test.after(async () => {
  if (viteServer) {
    await viteServer.close();
  }
});

test("legacy dashboard routing remains unchanged", () => {
  assert.equal(getDashboardPathForRole("Admin"), "/dashboard/admin");
  assert.equal(getDashboardPathForRole("Editor"), "/dashboard/editor");
  assert.equal(getDashboardPathForRole("Journalist"), "/dashboard/journalist");
});

test("new org roles fall back safely without privilege escalation", () => {
  assert.equal(getDashboardPathForRole("ChiefEditor"), "/dashboard/chief-editor");
  assert.equal(getDashboardPathForRole("Reporter"), "/dashboard/reporter");
  assert.equal(getDashboardPathForRole("StateManager"), "/dashboard/state-manager");
  assert.equal(getDashboardPathForRole("EditionManager"), "/dashboard/edition-manager");
  assert.equal(getDashboardPathForRole("Designer"), "/dashboard/designer");
  assert.equal(getDashboardPathForRole("PrepressOperator"), "/dashboard/prepress");
  assert.equal(getDashboardPathForRole("AdvertisingManager"), "/dashboard/advertising");
  assert.equal(getDashboardPathForRole("CollectionManager"), "/dashboard/collection-manager");
  assert.equal(getDashboardPathForRole("CollectionOperator"), "/dashboard/collection-operator");
  assert.equal(getDashboardPathForRole("VerificationOfficer"), "/dashboard/verification-officer");
  assert.equal(getDashboardPathForRole("VerificationSupervisor"), "/dashboard/verification-supervisor");
  assert.equal(getDashboardPathForRole("DrawOfficer"), "/dashboard/draw-officer");
  assert.equal(getDashboardPathForRole("Auditor"), "/dashboard/auditor");
  assert.equal(getDashboardPathForRole("UnknownRole"), "/dashboard/journalist");
  assert.equal(getDashboardPathForRole(undefined), "/dashboard/journalist");
});

test("audience capabilities stay separate from newsroom roles and reader routes", () => {
  for (const audienceRole of ["Reader", "Participant"]) {
    assert.equal(hasAudiencePermission(audienceRole, PERMISSIONS.AUDIENCE_ARTICLES_VIEW), true);
    assert.equal(hasAudiencePermission(audienceRole, PERMISSIONS.AUDIENCE_BOOKMARKS_MANAGE), true);
    assert.equal(hasRolePermission(audienceRole, PERMISSIONS.ARTICLES_APPROVE), false);
    assert.equal(hasRolePermission(audienceRole, PERMISSIONS.ARTICLES_PUBLISH), false);
  }
  assert.equal(hasAudiencePermission("AdvertisingManager", PERMISSIONS.AUDIENCE_ARTICLES_VIEW), false);

  const routerSource = fs.readFileSync(
    path.join(frontendRoot, "src/routes/AppRouter.jsx"),
    "utf8"
  );
  const rolesSource = fs.readFileSync(
    path.join(frontendRoot, "src/config/roles.js"),
    "utf8"
  );
  assert.match(routerSource, /path="reader"[\s\S]*?AudienceProtectedRoute accountType="Reader"/);
  assert.match(routerSource, /path="participant"[\s\S]*?AudienceProtectedRoute accountType="Participant"/);
  assert.doesNotMatch(rolesSource, /Reader:|Participant:/);
});

test("frontend and backend permission catalogs stay in exact parity", async () => {
  const backend = await import("../../backend/src/config/permissions.js");
  assert.deepEqual(
    Object.keys(PERMISSIONS).sort(),
    Object.keys(backend.PERMISSIONS).sort()
  );
  const permissionValues = Object.values(PERMISSIONS);
  for (const role of Object.keys(backend.ROLE_PERMISSIONS)) {
    for (const permission of permissionValues) {
      assert.equal(
        hasRolePermission(role, permission),
        backend.roleHasPermission(role, permission),
        `${role} permission mismatch for ${permission}`
      );
    }
  }
  for (const role of ["Reader", "Participant"]) {
    for (const permission of permissionValues) {
      assert.equal(
        hasAudiencePermission(role, permission),
        backend.audienceRoleHasPermission(role, permission),
        `${role} audience permission mismatch for ${permission}`
      );
    }
  }
});

test("route guards and nav still preserve legacy role boundaries", () => {
  const routerSource = fs.readFileSync(
    path.join(frontendRoot, "src/routes/AppRouter.jsx"),
    "utf8"
  );
  const navSource = fs.readFileSync(
    path.join(frontendRoot, "src/data/dashboardNavData.js"),
    "utf8"
  );
  const roleGuardSource = fs.readFileSync(
    path.join(frontendRoot, "src/components/auth/RoleProtectedRoute.jsx"),
    "utf8"
  );

  assert.match(routerSource, /allowedRoles=\{\["Admin"\]\}/);
  assert.match(routerSource, /allowedRoles=\{\["Admin", "Editor", "ChiefEditor"\]\}/);
  assert.match(navSource, /roles: \["Admin", "Editor", "ChiefEditor"\]/);
  assert.match(roleGuardSource, /allowedRoles\.includes\(effectiveRole\)/);
});

test("Designer and Prepress routes expose only their assigned workspaces", () => {
  const routerSource = fs.readFileSync(
    path.join(frontendRoot, "src/routes/AppRouter.jsx"),
    "utf8"
  );
  const permissionsSource = fs.readFileSync(
    path.join(frontendRoot, "src/utils/permissions.js"),
    "utf8"
  );
  const designerPermissions = permissionsSource.match(/Designer: \[([^\]]*)\]/)?.[1] || "";
  const prepressPermissions = permissionsSource.match(/PrepressOperator: \[([^\]]*)\]/)?.[1] || "";

  assert.match(routerSource, /path="designer"[\s\S]*?allowedRoles=\{\["Designer"\]\}/);
  assert.match(routerSource, /path="prepress"[\s\S]*?allowedRoles=\{\["PrepressOperator"\]\}/);
  assert.match(routerSource, /path="editions\/:editionId\/pages"[\s\S]*?LEGACY_WORKSPACE_ROLES, "ChiefEditor", "Designer"/);
  assert.match(routerSource, /path="editions\/:editionId\/print"[\s\S]*?"Designer", "PrepressOperator"/);
  assert.match(designerPermissions, /ASSIGNED_PAGES_MANAGE/);
  assert.match(designerPermissions, /PRODUCTION_REPORTS_VIEW/);
  assert.match(prepressPermissions, /PRODUCTION_CHECK_RUN/);
  assert.match(prepressPermissions, /PRODUCTION_ISSUES_REPORT/);
  assert.doesNotMatch(designerPermissions, /ARTICLES_APPROVE|ARTICLES_PUBLISH|EDITIONS_PUBLISH|ORG_SETTINGS_MANAGE/);
  assert.doesNotMatch(prepressPermissions, /ASSIGNED_PAGES_MANAGE|ARTICLES_APPROVE|ARTICLES_PUBLISH|EDITIONS_PUBLISH|ORG_SETTINGS_MANAGE/);
});

test("Participant discovery and Draw Officer operations stay within their supported scope", () => {
  const audiencePageSource = fs.readFileSync(
    path.join(frontendRoot, "src/pages/AudienceDashboardPage.jsx"),
    "utf8"
  );
  const drawWorkspaceSource = fs.readFileSync(
    path.join(frontendRoot, "src/components/dashboard/DrawOfficerWorkspace.jsx"),
    "utf8"
  );

  assert.match(audiencePageSource, /fetchPublishedArticles/);
  assert.match(audiencePageSource, /fetchAudienceBookmarks/);
  assert.match(audiencePageSource, /fetchAudienceHistory/);
  assert.match(audiencePageSource, /\["category", "Category"\]/);
  assert.match(audiencePageSource, /\["language", "Language"\]/);
  assert.match(audiencePageSource, /\["region", "Region"\]/);
  assert.match(audiencePageSource, /No published articles match these filters/);
  assert.match(audiencePageSource, /Participant accounts currently include reader tools only/);

  assert.match(drawWorkspaceSource, /fetchDrawAssignments/);
  assert.match(drawWorkspaceSource, /No operational assignments are currently available/);
  assert.match(drawWorkspaceSource, /Retry/);
  assert.match(drawWorkspaceSource, /No draw-specific business domain/);
});

test("owner controls are gated by Organization.owner and do not add a membership role", () => {
  const routerSource = fs.readFileSync(
    path.join(frontendRoot, "src/routes/AppRouter.jsx"),
    "utf8"
  );
  const navSource = fs.readFileSync(
    path.join(frontendRoot, "src/data/dashboardNavData.js"),
    "utf8"
  );
  const ownerRouteSource = fs.readFileSync(
    path.join(frontendRoot, "src/components/dashboard/OrganizationOwnerRoute.jsx"),
    "utf8"
  );
  const rolesSource = fs.readFileSync(
    path.join(frontendRoot, "src/config/roles.js"),
    "utf8"
  );

  assert.match(routerSource, /path="organization-owner"/);
  assert.match(ownerRouteSource, /activeOrganization\?\.isOwner/);
  assert.match(navSource, /ownerOnly: true/);
  assert.doesNotMatch(rolesSource, /PublisherOwner/);
});
