import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import reactPlugin from "@vitejs/plugin-react";
import { createServer as createViteServer } from "vite";

import { DASHBOARD_NAV_GROUPS } from "../src/data/dashboardNavData.js";
import { PERMISSIONS, hasRolePermission } from "../src/utils/permissions.js";
import {
  WORKFLOW_STATUSES,
  computeAvailableWorkflowActions,
  filterEligibleReviewers,
  formatConflictRecoveryMessage,
  isWorkflowConflictError,
  resolveNotificationTargetUrl,
  validateRejectReason,
  validateRequestChangesComment,
  validateReviewerSelection,
} from "../src/utils/articleWorkflowHelpers.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let viteServer;
let RouterComponent;
let AuthContext;
let OrganizationContext;
let getDashboardPathForRole;
let RoleProtectedRoute;
let DashboardSidebar;
let ArticleStatusBadge;
let EditorialWorkflowPanel;
let RecentArticlesTable;
let EditorialActionModal;
let NotificationBellMenu;
let authApiClient;
let articleWorkflowService;
let notificationService;
let isStrongInvitationPassword;

const renderWithProviders = (
  element,
  { role = "Admin", userId = "user-admin-1", initialEntry = "/dashboard/review" } = {}
) => {
  const authVal = {
    user: { id: userId, fullName: `Test ${role}`, role, isEmailVerified: true },
    isAuthenticated: true,
    loading: false,
    getDashboardPathForRole,
    logout: async () => {},
  };
  const orgVal = {
    organizations: [{ id: "org-1", name: "Kevalon Newsroom", membershipRole: role }],
    activeOrganization: { id: "org-1", name: "Kevalon Newsroom", membershipRole: role },
    activeRole: role,
    loading: false,
    switchOrganization: () => {},
  };

  return renderToStaticMarkup(
    React.createElement(
      RouterComponent,
      { initialEntries: [initialEntry] },
      React.createElement(
        AuthContext.Provider,
        { value: authVal },
        React.createElement(
          OrganizationContext.Provider,
          { value: orgVal },
          element
        )
      )
    )
  );
};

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
  RouterComponent = rr.MemoryRouter;

  const ac = await viteServer.ssrLoadModule("/src/context/authContextValue.js");
  AuthContext = ac.AuthContext;
  getDashboardPathForRole = ac.getDashboardPathForRole;

  const oc = await viteServer.ssrLoadModule("/src/context/organizationContextValue.js");
  OrganizationContext = oc.OrganizationContext;

  RoleProtectedRoute = (
    await viteServer.ssrLoadModule("/src/components/auth/RoleProtectedRoute.jsx")
  ).default;
  DashboardSidebar = (
    await viteServer.ssrLoadModule("/src/components/dashboard/DashboardSidebar.jsx")
  ).default;
  ArticleStatusBadge = (
    await viteServer.ssrLoadModule("/src/components/dashboard/ArticleStatusBadge.jsx")
  ).default;
  EditorialWorkflowPanel = (
    await viteServer.ssrLoadModule("/src/components/dashboard/EditorialWorkflowPanel.jsx")
  ).default;
  RecentArticlesTable = (
    await viteServer.ssrLoadModule("/src/components/dashboard/RecentArticlesTable.jsx")
  ).default;
  EditorialActionModal = (
    await viteServer.ssrLoadModule("/src/components/dashboard/EditorialActionModal.jsx")
  ).default;
  NotificationBellMenu = (
    await viteServer.ssrLoadModule("/src/components/dashboard/NotificationBellMenu.jsx")
  ).default;

  authApiClient = (await viteServer.ssrLoadModule("/src/services/apiClient.js")).authApiClient;
  articleWorkflowService = await viteServer.ssrLoadModule(
    "/src/services/articleWorkflowService.js"
  );
  notificationService = await viteServer.ssrLoadModule(
    "/src/services/notificationService.js"
  );
  isStrongInvitationPassword = (
    await viteServer.ssrLoadModule("/src/utils/passwordStrength.js")
  ).isStrongInvitationPassword;
});

test.after(async () => {
  if (viteServer) {
    await viteServer.close();
  }
});

test("1 & 2. Role-based review route access & Journalist access restriction", () => {
  assert.equal(hasRolePermission("Admin", PERMISSIONS.ARTICLES_ASSIGN), true);
  assert.equal(hasRolePermission("Editor", PERMISSIONS.ARTICLES_ASSIGN), true);
  assert.equal(hasRolePermission("Journalist", PERMISSIONS.ARTICLES_ASSIGN), false);

  const coreGroup = DASHBOARD_NAV_GROUPS.find((g) => g.group === "Core Workspace");
  const reviewItem = coreGroup?.items.find((i) => i.id === "review");
  assert.ok(reviewItem);
  assert.deepEqual(reviewItem.roles, ["Admin", "Editor", "ChiefEditor"]);

  const routerSrc = fs.readFileSync(
    path.join(frontendRoot, "src/routes/AppRouter.jsx"),
    "utf8"
  );
  assert.match(routerSrc, /path="review"/);
  assert.match(
    routerSrc,
    /path="review"[\s\S]*?<RoleProtectedRoute allowedRoles=\{\["Admin", "Editor", "ChiefEditor"\]\}>[\s\S]*?<DashboardReviewPage \/>/
  );
  assert.match(routerSrc, /path="articles\/:articleId"/);

  const adminReviewHtml = renderWithProviders(
    React.createElement(
      RoleProtectedRoute,
      { allowedRoles: reviewItem.roles },
      React.createElement("div", null, "Review Desk Content")
    ),
    { role: "Admin" }
  );
  assert.match(adminReviewHtml, /Review Desk Content/);

  const editorReviewHtml = renderWithProviders(
    React.createElement(
      RoleProtectedRoute,
      { allowedRoles: reviewItem.roles },
      React.createElement("div", null, "Review Desk Content")
    ),
    { role: "Editor" }
  );
  assert.match(editorReviewHtml, /Review Desk Content/);

  const chiefEditorReviewHtml = renderWithProviders(
    React.createElement(
      RoleProtectedRoute,
      { allowedRoles: reviewItem.roles },
      React.createElement("div", null, "Review Desk Content")
    ),
    { role: "ChiefEditor" }
  );
  assert.match(chiefEditorReviewHtml, /Review Desk Content/);

  const journalistReviewHtml = renderWithProviders(
    React.createElement(
      RoleProtectedRoute,
      { allowedRoles: reviewItem.roles },
      React.createElement("div", null, "Review Desk Content")
    ),
    { role: "Journalist" }
  );
  assert.match(journalistReviewHtml, /Access Restricted/);
  assert.doesNotMatch(journalistReviewHtml, /Review Desk Content/);

  const journalistSidebarHtml = renderWithProviders(
    React.createElement(DashboardSidebar, { mobileOpen: false }),
    { role: "Journalist" }
  );
  assert.doesNotMatch(journalistSidebarHtml, /Editorial Review/);
  assert.doesNotMatch(journalistSidebarHtml, /User Management/);

  const editorSidebarHtml = renderWithProviders(
    React.createElement(DashboardSidebar, { mobileOpen: false }),
    { role: "Editor" }
  );
  assert.match(editorSidebarHtml, /Editorial Review/);
  assert.doesNotMatch(editorSidebarHtml, /User Management/);
});

test("3. Seven workflow statuses display across badges and pipeline without unrestricted status dropdown", () => {
  assert.deepEqual(WORKFLOW_STATUSES, [
    "Draft",
    "Submitted",
    "Under Review",
    "Changes Requested",
    "Approved",
    "Rejected",
    "Published",
  ]);

  for (const status of WORKFLOW_STATUSES) {
    const badgeHtml = renderToStaticMarkup(
      React.createElement(ArticleStatusBadge, { status })
    );
    assert.match(badgeHtml, new RegExp(status));
  }

  const pipelineHtml = renderWithProviders(
    React.createElement(EditorialWorkflowPanel, {
      stages: WORKFLOW_STATUSES.map((stage, idx) => ({ stage, count: idx + 1 })),
    })
  );
  assert.match(pipelineHtml, /seven editorial stages/i);
  for (const status of WORKFLOW_STATUSES) {
    assert.match(pipelineHtml, new RegExp(status));
  }

  const tableHtml = renderWithProviders(
    React.createElement(RecentArticlesTable, {
      articles: [
        {
          id: "art-1",
          title: "Municipal Budget Audit",
          section: "Governance",
          status: "Changes Requested",
          revisionNumber: 2,
          workflowVersion: 3,
          author: { id: "user-j-1", fullName: "Staff Reporter" },
          updatedAt: "2026-12-04T09:00:00Z",
          latestEditorialFeedback: {
            decision: "Changes Requested",
            comment: "Add municipal ledger table citation.",
          },
        },
      ],
      role: "Editor",
      currentUserId: "user-editor-1",
      hasOrganization: true,
      onWorkflowAction: () => {},
    })
  );
  assert.doesNotMatch(tableHtml, /<select/);
  assert.match(tableHtml, /Changes Requested/);
  assert.match(tableHtml, /Add municipal ledger table citation\./);
});

test("4. Valid & invalid workflow actions enforce role, ownership (no self-review), and reviewer assignment", () => {
  const submittedByJ = {
    id: "art-10",
    status: "Submitted",
    author: { id: "user-j-1", fullName: "Reporter" },
    assignedReviewer: null,
  };

  // Author Journalist cannot approve, reject, assign, start review, or publish
  const jActions = computeAvailableWorkflowActions({
    article: submittedByJ,
    role: "Journalist",
    currentUserId: "user-j-1",
  });
  assert.equal(jActions.canWithdraw, true);
  assert.equal(jActions.canStartReview, false);
  assert.equal(jActions.canAssignReviewer, false);
  assert.equal(jActions.canRequestChanges, false);
  assert.equal(jActions.canApprove, false);
  assert.equal(jActions.canReject, false);
  assert.equal(jActions.canPublish, false);

  // Changes Requested lets author edit & resubmit, not approve
  const changesActions = computeAvailableWorkflowActions({
    article: { ...submittedByJ, status: "Changes Requested" },
    role: "Journalist",
    currentUserId: "user-j-1",
  });
  assert.equal(changesActions.canEdit, true);
  assert.equal(changesActions.canSubmit, true);
  assert.equal(changesActions.canApprove, false);

  // Self-authored article by Editor must forbid review/approve/reject/publish
  const selfEditorActions = computeAvailableWorkflowActions({
    article: {
      id: "art-self",
      status: "Submitted",
      author: { id: "user-editor-1" },
    },
    role: "Editor",
    currentUserId: "user-editor-1",
  });
  assert.equal(selfEditorActions.isSelfAuthored, true);
  assert.equal(selfEditorActions.canStartReview, false);
  assert.equal(selfEditorActions.canApprove, false);
  assert.equal(selfEditorActions.canReject, false);

  // Article assigned to Editor A blocks Editor B review controls
  const assignedToOtherActions = computeAvailableWorkflowActions({
    article: {
      id: "art-assigned",
      status: "Under Review",
      author: { id: "user-j-1" },
      assignedReviewer: { id: "user-editor-A", fullName: "Editor A" },
    },
    role: "Editor",
    currentUserId: "user-editor-B",
  });
  assert.equal(assignedToOtherActions.assignedToOtherEditor, true);
  assert.equal(assignedToOtherActions.canRequestChanges, false);
  assert.equal(assignedToOtherActions.canApprove, false);
  assert.equal(assignedToOtherActions.canReject, false);

  // Admin can still act and assign even if assigned to another Editor (still not self-authored)
  const adminActions = computeAvailableWorkflowActions({
    article: {
      id: "art-assigned",
      status: "Approved",
      author: { id: "user-j-1" },
      assignedReviewer: { id: "user-editor-A" },
    },
    role: "Admin",
    currentUserId: "user-admin-1",
  });
  assert.equal(adminActions.canPublish, true);
  assert.equal(adminActions.canApprove, false);

  // Editors and Admins with ARTICLES_REVIEW see Withdraw on Submitted stories; non-author Journalists do not
  const editorSubmittedActions = computeAvailableWorkflowActions({
    article: submittedByJ,
    role: "Editor",
    currentUserId: "user-editor-1",
  });
  assert.equal(editorSubmittedActions.canWithdraw, true);

  const adminSubmittedActions = computeAvailableWorkflowActions({
    article: submittedByJ,
    role: "Admin",
    currentUserId: "user-admin-1",
  });
  assert.equal(adminSubmittedActions.canWithdraw, true);

  const peerJournalistSubmitted = computeAvailableWorkflowActions({
    article: submittedByJ,
    role: "Journalist",
    currentUserId: "user-j-other",
  });
  assert.equal(peerJournalistSubmitted.canWithdraw, false);
});

test("4b. AcceptInvitationPage password validator rejects 4-of-5 criteria and accepts 5-of-5 criteria", () => {
  assert.equal(isStrongInvitationPassword("Passw0rd"), false);
  assert.equal(isStrongInvitationPassword("passw0rd!"), false);
  assert.equal(isStrongInvitationPassword("PASSW0RD!"), false);
  assert.equal(isStrongInvitationPassword("Password!"), false);
  assert.equal(isStrongInvitationPassword("Passw0rd!"), true);
});

test("5 & 6. Request Changes and Reject Reason validation block empty/short feedback & reset on modal close", () => {
  assert.equal(validateRequestChangesComment("").valid, false);
  assert.equal(validateRequestChangesComment("  ").valid, false);
  assert.equal(validateRequestChangesComment("no").valid, false);
  assert.equal(
    validateRequestChangesComment("Cite primary budget source.").valid,
    true
  );

  assert.equal(validateRejectReason("").valid, false);
  assert.equal(validateRejectReason("x ").valid, false);
  assert.equal(
    validateRejectReason("Unsupported claim without corroboration.").valid,
    true
  );

  const reqModalHtml = renderToStaticMarkup(
    React.createElement(EditorialActionModal, {
      open: true,
      mode: "request-changes",
      article: {
        id: "art-1",
        title: "Energy Grid Overhaul",
        status: "Under Review",
        revisionNumber: 1,
        workflowVersion: 2,
        author: { id: "user-j-1" },
      },
      onConfirm: () => {},
      onClose: () => {},
    })
  );
  assert.match(reqModalHtml, /Request Editorial Changes/);
  assert.match(reqModalHtml, /Required Revision Feedback/);
  assert.match(reqModalHtml, /Send Change Request/);

  const rejectModalHtml = renderToStaticMarkup(
    React.createElement(EditorialActionModal, {
      open: true,
      mode: "reject",
      article: {
        id: "art-1",
        title: "Energy Grid Overhaul",
        status: "Under Review",
        revisionNumber: 1,
        workflowVersion: 2,
        author: { id: "user-j-1" },
      },
      onConfirm: () => {},
      onClose: () => {},
    })
  );
  assert.match(rejectModalHtml, /Reject Article/);
  assert.match(rejectModalHtml, /Mandatory Rejection Reason/);

  const modalSrc = fs.readFileSync(
    path.join(frontendRoot, "src/components/dashboard/EditorialActionModal.jsx"),
    "utf8"
  );
  assert.match(modalSrc, /setTextValue\(""\);\s*setValidationError\(""\);/);
});

test("7. Reviewer assignment excludes Journalists & article author and sends expectedVersion", async () => {
  const members = [
    { user: { id: "user-j-1", fullName: "Author Journalist" }, role: "Journalist", status: "active" },
    { user: { id: "user-ed-author", fullName: "Editor Author" }, role: "Editor", status: "active" },
    { user: { id: "user-ed-2", fullName: "Senior Editor" }, role: "Editor", status: "active" },
    { user: { id: "user-admin-1", fullName: "Chief Admin" }, role: "Admin", status: "active" },
    { user: { id: "user-ed-susp", fullName: "Suspended Editor" }, role: "Editor", status: "suspended" },
  ];

  const eligible = filterEligibleReviewers(members, "user-ed-author");
  assert.deepEqual(
    eligible.map((m) => m.user.id),
    ["user-ed-2", "user-admin-1"]
  );
  assert.equal(validateReviewerSelection("").valid, false);
  assert.equal(validateReviewerSelection("user-ed-2").valid, true);

  const assignModalHtml = renderToStaticMarkup(
    React.createElement(EditorialActionModal, {
      open: true,
      mode: "assign",
      members,
      article: {
        id: "art-2",
        title: "Port Expansion Review",
        status: "Submitted",
        revisionNumber: 1,
        workflowVersion: 4,
        author: { id: "user-ed-author" },
      },
      onConfirm: () => {},
      onClose: () => {},
    })
  );
  assert.match(assignModalHtml, /Senior Editor \(Editor\)/);
  assert.match(assignModalHtml, /Chief Admin \(Admin\)/);
  assert.doesNotMatch(assignModalHtml, /Author Journalist/);
  assert.doesNotMatch(assignModalHtml, /Editor Author/);
  assert.doesNotMatch(assignModalHtml, /Suspended Editor/);
});

test("8. HTTP 409 conflict detection, recovery banner & expectedVersion payload transmission", async () => {
  assert.equal(isWorkflowConflictError({ statusCode: 409 }), true);
  assert.equal(isWorkflowConflictError({ statusCode: 403 }), false);
  assert.match(formatConflictRecoveryMessage({}), /updated concurrently|refreshed/i);

  const origPost = authApiClient.post;
  const origPatch = authApiClient.patch;
  const recorded = [];
  authApiClient.post = async (url, body) => {
    recorded.push({ method: "POST", url, body });
    return { data: {} };
  };
  authApiClient.patch = async (url, body) => {
    recorded.push({ method: "PATCH", url, body });
    return { data: {} };
  };

  try {
    await articleWorkflowService.submitWorkflowArticle("art-9", {
      expectedVersion: 5,
      note: "Ready",
    });
    await articleWorkflowService.assignArticleReviewer("art-9", {
      reviewerId: "user-ed-2",
      expectedVersion: 6,
      note: "Verify numbers",
    });
    await articleWorkflowService.startArticleReview("art-9", { expectedVersion: 7 });
    await articleWorkflowService.requestArticleChanges("art-9", {
      comment: "Cite data source",
      expectedVersion: 8,
    });
    await articleWorkflowService.approveWorkflowArticle("art-9", {
      comment: "Looks solid",
      expectedVersion: 9,
    });
    await articleWorkflowService.rejectWorkflowArticle("art-9", {
      reason: "Invalid source",
      expectedVersion: 10,
    });
    await articleWorkflowService.publishWorkflowArticle("art-9", {
      note: "Morning print",
      expectedVersion: 11,
    });
  } finally {
    authApiClient.post = origPost;
    authApiClient.patch = origPatch;
  }

  assert.deepEqual(recorded, [
    { method: "POST", url: "/articles/art-9/submit", body: { expectedVersion: 5, note: "Ready" } },
    {
      method: "PATCH",
      url: "/articles/art-9/assign",
      body: { reviewerId: "user-ed-2", expectedVersion: 6, note: "Verify numbers" },
    },
    { method: "POST", url: "/articles/art-9/start-review", body: { expectedVersion: 7 } },
    {
      method: "POST",
      url: "/articles/art-9/request-changes",
      body: { comment: "Cite data source", expectedVersion: 8 },
    },
    {
      method: "POST",
      url: "/articles/art-9/approve",
      body: { comment: "Looks solid", expectedVersion: 9 },
    },
    {
      method: "POST",
      url: "/articles/art-9/reject",
      body: { reason: "Invalid source", expectedVersion: 10 },
    },
    {
      method: "POST",
      url: "/articles/art-9/publish",
      body: { note: "Morning print", expectedVersion: 11 },
    },
  ]);
});

test("9, 10, 11 & 12. Notification service endpoints, target resolution, UI isolation & topbar integration", async () => {
  const origGet = authApiClient.get;
  const origPatch = authApiClient.patch;
  const origPost = authApiClient.post;
  const calls = [];

  authApiClient.get = async (url, config) => {
    calls.push({ method: "GET", url, config });
    return {
      data: {
        notifications: [
          {
            id: "notif-1",
            recipient: "user-j-1",
            title: "Changes Requested",
            message: "Please clarify municipal revenue numbers.",
            actionUrl: "/dashboard/articles/art-77",
            isRead: false,
            createdAt: "2026-12-04T10:00:00Z",
          },
        ],
        unreadCount: 1,
      },
    };
  };
  authApiClient.patch = async (url, body) => {
    calls.push({ method: "PATCH", url, body });
    return { data: { notification: { id: "notif-1", isRead: true } } };
  };
  authApiClient.post = async (url, body) => {
    calls.push({ method: "POST", url, body });
    return { data: { modifiedCount: 1 } };
  };

  try {
    const listRes = await notificationService.fetchNotifications({ limit: 15 });
    assert.equal(listRes.data.unreadCount, 1);
    assert.equal(listRes.data.notifications.length, 1);
    assert.equal(listRes.data.notifications[0].recipient, "user-j-1");

    await notificationService.markNotificationRead("notif-1");
    await notificationService.markAllNotificationsRead();
  } finally {
    authApiClient.get = origGet;
    authApiClient.patch = origPatch;
    authApiClient.post = origPost;
  }

  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url}`),
    [
      "GET /notifications",
      "PATCH /notifications/notif-1/read",
      "POST /notifications/read-all",
    ]
  );
  // Ensure notification client never passes another user's recipientId override
  assert.equal(calls[0].config?.params?.recipient, undefined);
  assert.equal(calls[0].config?.params?.userId, undefined);

  assert.equal(
    resolveNotificationTargetUrl({ actionUrl: "/dashboard/articles/art-77" }),
    "/dashboard/articles/art-77"
  );
  assert.equal(
    resolveNotificationTargetUrl({
      actionUrl: "https://evil.example/phish",
      article: { id: "art-77" },
    }),
    "/dashboard/articles/art-77"
  );

  // Topbar integrates NotificationBellMenu cleanly (no legacy dashboard/activity bell)
  const topbarSrc = fs.readFileSync(
    path.join(frontendRoot, "src/components/dashboard/DashboardTopbar.jsx"),
    "utf8"
  );
  assert.match(topbarSrc, /NotificationBellMenu/);
  assert.doesNotMatch(topbarSrc, /fetchDashboardActivity/);

  const bellEmptyHtml = renderWithProviders(
    React.createElement(NotificationBellMenu, {
      organizationId: "org-1",
      forceOpen: true,
    })
  );
  assert.match(bellEmptyHtml, /Editorial Notifications/);
  assert.match(bellEmptyHtml, /No notifications for this organization yet\./);
});
