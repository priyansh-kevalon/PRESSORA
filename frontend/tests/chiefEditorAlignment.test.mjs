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
  DASHBOARD_NAV_GROUPS,
  LEGACY_WORKSPACE_ROLES,
} from "../src/data/dashboardNavData.js";
import {
  EDITORIAL_REVIEWER_ROLES,
  computeAvailableWorkflowActions,
  filterEligibleReviewers,
} from "../src/utils/articleWorkflowHelpers.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");
const readSrc = (relative) =>
  fs.readFileSync(path.join(frontendRoot, relative), "utf8");

let viteServer;
let MemoryRouter;
let RoleProtectedRoute;
let OrganizationOwnerRoute;
let AuthContext;
let OrganizationContext;
let authHelpers;
let QuickActionsBar;
let ChiefEditorDashboardWorkspace;

const renderWithRole = (
  element,
  { activeRole = "ChiefEditor", isOwner = false, initialEntry = "/dashboard" } = {}
) =>
  renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: [initialEntry] },
      React.createElement(
        AuthContext.Provider,
        {
          value: {
            user: { id: "user-1", fullName: "QA User", role: "Journalist" },
            isAuthenticated: true,
            loading: false,
            getDashboardPathForRole: authHelpers.getDashboardPathForRole,
          },
        },
        React.createElement(
          OrganizationContext.Provider,
          {
            value: {
              activeOrganization: {
                id: "org-1",
                name: "QA Org A",
                slug: "qa-org-a",
                status: "active",
                isOwner,
              },
              activeRole,
              loading: false,
            },
          },
          element
        )
      )
    )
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
  RoleProtectedRoute = (
    await viteServer.ssrLoadModule("/src/components/auth/RoleProtectedRoute.jsx")
  ).default;
  OrganizationOwnerRoute = (
    await viteServer.ssrLoadModule("/src/components/dashboard/OrganizationOwnerRoute.jsx")
  ).default;
  authHelpers = await viteServer.ssrLoadModule("/src/context/authContextValue.js");
  AuthContext = authHelpers.AuthContext;
  OrganizationContext = (
    await viteServer.ssrLoadModule("/src/context/organizationContextValue.js")
  ).OrganizationContext;
  QuickActionsBar = (
    await viteServer.ssrLoadModule("/src/components/dashboard/QuickActionsBar.jsx")
  ).default;
  ChiefEditorDashboardWorkspace = (
    await viteServer.ssrLoadModule(
      "/src/components/dashboard/ChiefEditorDashboardWorkspace.jsx"
    )
  ).default;
});

test.after(async () => {
  if (viteServer) {
    await viteServer.close();
  }
});

test("BUG-01 & BUG-03 & BUG-04: ChiefEditor accesses permitted routes while Admin/Owner/Reporter boundaries stay intact", () => {
  const chiefAllowed = (allowedRoles, entry) =>
    renderWithRole(
      React.createElement(
        RoleProtectedRoute,
        { allowedRoles },
        React.createElement("div", null, "ROUTE_OK")
      ),
      { activeRole: "ChiefEditor", initialEntry: entry }
    );

  // Permitted for ChiefEditor
  for (const [allowedRoles, entry] of [
    [["Admin", "Editor", "ChiefEditor"], "/dashboard/review"],
    [["Admin", "Editor", "ChiefEditor"], "/dashboard/editions/create"],
    [
      [...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "VerificationOfficer", "VerificationSupervisor"],
      "/dashboard/verification",
    ],
    [
      [...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "Designer", "PrepressOperator"],
      "/dashboard/editions",
    ],
    [[...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "Designer"], "/dashboard/templates"],
    [
      [...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "Designer"],
      "/dashboard/editions/ed-1/pages",
    ],
    [[...LEGACY_WORKSPACE_ROLES, "ChiefEditor"], "/dashboard/ai-newsroom"],
    [[...LEGACY_WORKSPACE_ROLES, "ChiefEditor"], "/dashboard/profile"],
    [[...LEGACY_WORKSPACE_ROLES, "ChiefEditor"], "/dashboard/settings/organization"],
  ]) {
    const html = chiefAllowed(allowedRoles, entry);
    assert.match(html, /ROUTE_OK/, `ChiefEditor must access ${entry}`);
    assert.doesNotMatch(html, /Access Restricted/);
  }

  // Admin & Editor preserve access to review & verification
  for (const role of ["Admin", "Editor"]) {
    assert.match(
      renderWithRole(
        React.createElement(
          RoleProtectedRoute,
          { allowedRoles: ["Admin", "Editor", "ChiefEditor"] },
          React.createElement("div", null, "ROUTE_OK")
        ),
        { activeRole: role, initialEntry: "/dashboard/review" }
      ),
      /ROUTE_OK/
    );
  }

  // Journalist & Reporter remain denied on review and editions/create; Reporter denied verification/editions/templates/ai-newsroom
  for (const deniedRole of ["Journalist", "Reporter"]) {
    const revHtml = renderWithRole(
      React.createElement(
        RoleProtectedRoute,
        { allowedRoles: ["Admin", "Editor", "ChiefEditor"] },
        React.createElement("div", null, "ROUTE_OK")
      ),
      { activeRole: deniedRole, initialEntry: "/dashboard/review" }
    );
    assert.match(revHtml, /Access Restricted/, `${deniedRole} must be denied /dashboard/review`);
    assert.doesNotMatch(revHtml, /ROUTE_OK/);
  }

  for (const [allowedRoles, entry] of [
    [
      [...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "VerificationOfficer", "VerificationSupervisor"],
      "/dashboard/verification",
    ],
    [[...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "Designer"], "/dashboard/templates"],
    [[...LEGACY_WORKSPACE_ROLES, "ChiefEditor"], "/dashboard/ai-newsroom"],
    [[...LEGACY_WORKSPACE_ROLES, "ChiefEditor"], "/dashboard/settings/organization"],
  ]) {
    const reporterHtml = renderWithRole(
      React.createElement(
        RoleProtectedRoute,
        { allowedRoles },
        React.createElement("div", null, "ROUTE_OK")
      ),
      { activeRole: "Reporter", initialEntry: entry }
    );
    assert.match(reporterHtml, /Access Restricted/, `Reporter must be denied ${entry}`);
    assert.doesNotMatch(reporterHtml, /ROUTE_OK/);
  }

  // Admin-only & Owner-only controls remain strictly restricted from ChiefEditor
  const usersDenied = renderWithRole(
    React.createElement(
      RoleProtectedRoute,
      { allowedRoles: ["Admin"] },
      React.createElement("div", null, "ADMIN_USERS_ONLY")
    ),
    { activeRole: "ChiefEditor", initialEntry: "/dashboard/users" }
  );
  assert.match(usersDenied, /Access Restricted/);
  assert.doesNotMatch(usersDenied, /ADMIN_USERS_ONLY/);

  const ownerDenied = renderWithRole(
    React.createElement(
      OrganizationOwnerRoute,
      null,
      React.createElement("div", null, "OWNER_ONLY")
    ),
    { activeRole: "ChiefEditor", isOwner: false, initialEntry: "/dashboard/organization-owner" }
  );
  assert.doesNotMatch(ownerDenied, /OWNER_ONLY/);
});

test("BUG-02: EDITORIAL_REVIEWER_ROLES includes ChiefEditor without granting publish or weakening author guards", () => {
  assert.equal(EDITORIAL_REVIEWER_ROLES.has("Admin"), true);
  assert.equal(EDITORIAL_REVIEWER_ROLES.has("Editor"), true);
  assert.equal(EDITORIAL_REVIEWER_ROLES.has("ChiefEditor"), true);
  assert.equal(EDITORIAL_REVIEWER_ROLES.has("Journalist"), false);
  assert.equal(EDITORIAL_REVIEWER_ROLES.has("Reporter"), false);

  const members = [
    { status: "active", role: "Admin", user: { _id: "u-admin", fullName: "Admin" } },
    { status: "active", role: "Editor", user: { _id: "u-editor", fullName: "Editor" } },
    { status: "active", role: "ChiefEditor", user: { _id: "u-chief", fullName: "Chief" } },
    { status: "active", role: "Journalist", user: { _id: "u-jour", fullName: "Jour" } },
    { status: "active", role: "Reporter", user: { _id: "u-rep", fullName: "Rep" } },
    { status: "suspended", role: "ChiefEditor", user: { _id: "u-susp", fullName: "Susp" } },
  ];

  const eligibleForJournalistStory = filterEligibleReviewers(members, "u-jour").map(
    (m) => m.user._id
  );
  assert.deepEqual(eligibleForJournalistStory, ["u-admin", "u-editor", "u-chief"]);

  // ChiefEditor cannot self-assign/self-review when author
  const eligibleExcludingSelf = filterEligibleReviewers(members, "u-chief").map(
    (m) => m.user._id
  );
  assert.deepEqual(eligibleExcludingSelf, ["u-admin", "u-editor"]);

  const submittedOtherActions = computeAvailableWorkflowActions({
    article: { status: "Submitted", author: "u-jour" },
    role: "ChiefEditor",
    currentUserId: "u-chief",
  });
  assert.equal(submittedOtherActions.canAssignReviewer, true);
  assert.equal(submittedOtherActions.canStartReview, true);
  assert.equal(submittedOtherActions.canRequestChanges, true);
  assert.equal(submittedOtherActions.canApprove, true);
  assert.equal(submittedOtherActions.canReject, true);
  assert.equal(submittedOtherActions.canEdit, true);
  assert.equal(submittedOtherActions.canPublish, false);

  const approvedActions = computeAvailableWorkflowActions({
    article: { status: "Approved", author: "u-jour" },
    role: "ChiefEditor",
    currentUserId: "u-chief",
  });
  assert.equal(approvedActions.canPublish, false);

  const rejectedOtherActions = computeAvailableWorkflowActions({
    article: { status: "Rejected", author: "u-jour" },
    role: "ChiefEditor",
    currentUserId: "u-chief",
  });
  assert.equal(rejectedOtherActions.canReopenDraft, true);
});

test("BUG-04: ChiefEditor sidebar nav, QuickActionsBar, and Print Production Tools omit /dashboard/page-designer and expose valid permitted links", () => {
  const navIdsForChiefEditor = DASHBOARD_NAV_GROUPS.flatMap((g) => g.items)
    .filter((item) => (!item.roles || item.roles.includes("ChiefEditor")) && !item.ownerOnly)
    .map((item) => item.id);

  for (const requiredId of [
    "dashboard",
    "newsroom",
    "articles",
    "review",
    "verification",
    "chief-editor",
    "ai-newsroom",
    "sources",
    "collected-news",
    "newspapers",
    "editions",
    "templates",
    "media",
    "analytics",
    "org-settings",
  ]) {
    assert.ok(navIdsForChiefEditor.includes(requiredId), `Missing ChiefEditor nav: ${requiredId}`);
  }
  assert.equal(navIdsForChiefEditor.includes("users"), false);
  assert.equal(navIdsForChiefEditor.includes("advertising"), false);
  assert.equal(navIdsForChiefEditor.includes("owner-controls"), false);

  const quickWithEdition = renderWithRole(
    React.createElement(QuickActionsBar, {
      hasOrganization: true,
      recentEditionId: "ed-77",
      role: "Chief Editor",
      onCreateArticle: () => {},
    })
  );
  assert.match(quickWithEdition, /\/dashboard\/review/);
  assert.match(quickWithEdition, /\/dashboard\/editions\/ed-77\/pages/);
  assert.doesNotMatch(quickWithEdition, /News Sources/);

  const workspaceWithEdition = renderWithRole(
    React.createElement(ChiefEditorDashboardWorkspace, {
      hasOrganization: true,
      overview: { stats: {}, recentEditions: [{ id: "ed-77", name: "Daily", status: "Draft" }] },
      workflow: { stages: [] },
      recentArticles: [],
      activities: [],
      members: [],
      editions: [],
      newspapers: [],
      onCreateArticle: () => {},
    })
  );
  assert.doesNotMatch(workspaceWithEdition, /\/dashboard\/page-designer/);
  assert.match(workspaceWithEdition, /\/dashboard\/editions\/ed-77\/pages/);
  assert.match(workspaceWithEdition, /\/dashboard\/templates/);
  assert.match(workspaceWithEdition, /\/dashboard\/review/);

  const workspaceNoEdition = renderWithRole(
    React.createElement(ChiefEditorDashboardWorkspace, {
      hasOrganization: true,
      overview: { stats: {}, recentEditions: [] },
      workflow: { stages: [] },
      recentArticles: [],
      activities: [],
      members: [],
      editions: [],
      newspapers: [],
      onCreateArticle: () => {},
    })
  );
  assert.doesNotMatch(workspaceNoEdition, /\/dashboard\/page-designer/);
  assert.match(workspaceNoEdition, /href="\/dashboard\/editions"/);

  const newsroomSrc = readSrc("src/pages/DashboardNewsroomPage.jsx");
  const orgSettingsSrc = readSrc("src/pages/OrganizationSettingsPage.jsx");
  assert.match(newsroomSrc, /PERMISSIONS\.ORG_MEMBERS_VIEW/);
  assert.match(orgSettingsSrc, /PERMISSIONS\.ORG_MEMBERS_VIEW/);
});
