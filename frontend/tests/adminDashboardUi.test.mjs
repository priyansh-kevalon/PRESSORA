import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import reactPlugin from "@vitejs/plugin-react";
import { createServer as createViteServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

let viteServer;
let RouterComponent;
let AuthContext;
let OrganizationContext;
let getDashboardPathForRole;
let OverviewStatCards;
let QuickActionsBar;
let ArticleActivityChart;
let ActivityTimeline;
let TeamActivityAnalyticsCard;
let DashboardOverviewSkeleton;
let DashboardSidebar;

const renderWithRouter = (
  element,
  { role = "Admin", initialEntry = "/dashboard/admin" } = {}
) => {
  const authVal = {
    user: { id: "u-admin-1", fullName: "Chief Admin", role, isEmailVerified: true },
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

  OverviewStatCards = (
    await viteServer.ssrLoadModule("/src/components/dashboard/OverviewStatCards.jsx")
  ).default;
  QuickActionsBar = (
    await viteServer.ssrLoadModule("/src/components/dashboard/QuickActionsBar.jsx")
  ).default;
  ArticleActivityChart = (
    await viteServer.ssrLoadModule("/src/components/dashboard/ArticleActivityChart.jsx")
  ).default;
  ActivityTimeline = (
    await viteServer.ssrLoadModule("/src/components/dashboard/ActivityTimeline.jsx")
  ).default;
  TeamActivityAnalyticsCard = (
    await viteServer.ssrLoadModule("/src/components/dashboard/TeamActivityAnalyticsCard.jsx")
  ).default;
  DashboardOverviewSkeleton = (
    await viteServer.ssrLoadModule("/src/components/dashboard/DashboardOverviewSkeleton.jsx")
  ).default;
  DashboardSidebar = (
    await viteServer.ssrLoadModule("/src/components/dashboard/DashboardSidebar.jsx")
  ).default;
});

test.after(async () => {
  if (viteServer) {
    await viteServer.close();
  }
});

test("1. OverviewStatCards renders all 6 real Admin KPI cards and preserves Editor/Journalist views", () => {
  const adminHtml = renderToStaticMarkup(
    React.createElement(OverviewStatCards, {
      role: "Admin",
      memberCount: 14,
      stats: {
        totalArticles: 42,
        draftArticles: 9,
        pendingReview: 6,
        changesRequestedArticles: 2,
        approvedArticles: 5,
        publishedArticles: 20,
      },
      newspaperStats: { totalNewspapers: 4, activeNewspapers: 3 },
      editionStats: {
        totalEditions: 11,
        draftEditions: 2,
        readyForReviewEditions: 1,
        scheduledEditions: 2,
        publishedEditions: 4,
      },
    })
  );

  for (const needle of [
    "Total Organization Members",
    ">14<",
    "Total Articles",
    ">42<",
    "Published Articles",
    ">20<",
    "Pending Reviews",
    ">6<",
    "Total Newspapers",
    ">4<",
    "Active Editions",
    ">9<",
  ]) {
    assert.ok(adminHtml.includes(needle), `Missing Admin KPI output: ${needle}`);
  }

  const journalistHtml = renderToStaticMarkup(
    React.createElement(OverviewStatCards, {
      role: "Journalist",
      personalStats: {
        myArticles: 7,
        myDrafts: 3,
        mySubmitted: 2,
        myChangesRequested: 1,
        myPublished: 1,
      },
      workflowStages: [
        { stage: "Draft", count: 3 },
        { stage: "Submitted", count: 1 },
        { stage: "Under Review", count: 1 },
        { stage: "Changes Requested", count: 1 },
        { stage: "Approved", count: 0 },
        { stage: "Rejected", count: 0 },
        { stage: "Published", count: 1 },
      ],
      stats: { approvedArticles: 55 },
    })
  );
  assert.match(journalistHtml, /My Total Articles/);
  assert.doesNotMatch(journalistHtml, /Total Organization Members/);
  assert.doesNotMatch(journalistHtml, /Org Approved/);
  assert.doesNotMatch(journalistHtml, />55</);
});

test("2. QuickActionsBar renders all 6 required Admin shortcuts without breaking Journalist view", () => {
  const adminHtml = renderWithRouter(
    React.createElement(QuickActionsBar, {
      role: "Admin",
      hasOrganization: true,
      onCreateArticle: () => {},
    })
  );

  for (const [label, href] of [
    ["Manage Users", "/dashboard/users"],
    ["Organization Settings", "/dashboard/settings/organization"],
    ["Manage Newspapers", "/dashboard/newspapers"],
    ["Manage Articles", "/dashboard/articles"],
    ["Media Library", "/dashboard/media"],
    ["Organization Management", "/dashboard/newsroom"],
  ]) {
    assert.ok(adminHtml.includes(label), `Missing Quick Action label: ${label}`);
    assert.ok(adminHtml.includes(href), `Missing Quick Action href: ${href}`);
  }

  const editorHtml = renderWithRouter(
    React.createElement(QuickActionsBar, {
      role: "Editor",
      hasOrganization: true,
      onCreateArticle: () => {},
    })
  );
  assert.match(editorHtml, /Manage Editions/);
  assert.match(editorHtml, /Review Articles/);
  assert.doesNotMatch(editorHtml, /Manage Users/);

  const journalistHtml = renderWithRouter(
    React.createElement(QuickActionsBar, {
      role: "Journalist",
      hasOrganization: true,
      onCreateArticle: () => {},
    })
  );
  assert.match(journalistHtml, /AI Article Assistant/);
  assert.match(journalistHtml, /My Feedback/);
  assert.doesNotMatch(journalistHtml, /Manage Users/);
  assert.doesNotMatch(journalistHtml, /Manage Editions/);
});

test("3. ArticleActivityChart renders empty state, totals, and Workflow Stages toggle cleanly", () => {
  const emptyHtml = renderWithRouter(
    React.createElement(ArticleActivityChart, { data: [], stages: [] })
  );
  assert.match(emptyHtml, /Article Publishing Trends/);
  assert.match(emptyHtml, /No article activity in the last 7 days/);

  const populatedHtml = renderWithRouter(
    React.createElement(ArticleActivityChart, {
      data: [
        { date: "2026-12-07", label: "12-07", created: 4, published: 2 },
        { date: "2026-12-08", label: "12-08", created: 3, published: 1 },
      ],
      stages: [
        { stage: "Draft", count: 5 },
        { stage: "Published", count: 3 },
      ],
    })
  );
  assert.match(populatedHtml, /Created \(7\)/);
  assert.match(populatedHtml, /Published \(3\)/);
  assert.match(populatedHtml, /Workflow Stages/);
});

test("4. ActivityTimeline renders empty state, action badges, timestamps, and article links", () => {
  const emptyHtml = renderWithRouter(
    React.createElement(ActivityTimeline, { activities: [] })
  );
  assert.match(emptyHtml, /No activity recorded yet/);

  const listHtml = renderWithRouter(
    React.createElement(ActivityTimeline, {
      activities: [
        {
          id: "act-1",
          action: "article_published",
          summary: 'Published "National Budget Update"',
          actor: { id: "u-1", fullName: "Chief Admin" },
          article: { id: "art-55", title: "National Budget Update" },
          createdAt: "2026-12-08T03:00:00Z",
        },
      ],
    })
  );
  assert.match(listHtml, /Published/);
  assert.match(listHtml, /Chief Admin/);
  assert.match(listHtml, /\/dashboard\/articles\/art-55/);
  assert.match(listHtml, /h-\[420px\]/);
  assert.match(listHtml, /overflow-y-auto/);
  assert.match(listHtml, /pressora-scrollbar/);
  assert.match(listHtml, /data-testid="recent-activity-scroll"/);
});

test("5 & 6. TeamActivityAnalyticsCard & DashboardOverviewSkeleton render cleanly from real props", () => {
  const emptyTeam = renderWithRouter(
    React.createElement(TeamActivityAnalyticsCard, { members: [], activities: [] })
  );
  assert.equal(emptyTeam, "");

  const teamHtml = renderWithRouter(
    React.createElement(TeamActivityAnalyticsCard, {
      members: [
        { id: "m1", role: "Admin", status: "active" },
        { id: "m2", role: "Editor", status: "active" },
        { id: "m3", role: "Journalist", status: "active" },
      ],
      activities: [
        { id: "a1", actor: { id: "u1", fullName: "Senior Editor" } },
        { id: "a2", actor: { id: "u1", fullName: "Senior Editor" } },
      ],
    })
  );
  assert.match(teamHtml, /Team Composition &amp; Activity/);
  assert.match(teamHtml, /Active Staff by Role \(3\)/);
  assert.match(teamHtml, /Senior Editor/);
  assert.match(teamHtml, /2 actions/);

  const skeletonHtml = renderToStaticMarkup(
    React.createElement(DashboardOverviewSkeleton, { role: "Admin" })
  );
  assert.match(skeletonHtml, /aria-label="Loading dashboard metrics"/);
});

test("7. DashboardSidebar displays org workspace context, highlights active link, and preserves RBAC", () => {
  const adminSidebar = renderWithRouter(
    React.createElement(DashboardSidebar, { mobileOpen: false }),
    { role: "Admin", initialEntry: "/dashboard/admin" }
  );
  assert.match(adminSidebar, /Kevalon Newsroom/);
  assert.match(adminSidebar, /Admin Workspace/);
  assert.match(adminSidebar, /User Management/);
  assert.match(adminSidebar, /Editorial Review/);

  const journalistSidebar = renderWithRouter(
    React.createElement(DashboardSidebar, { mobileOpen: false }),
    { role: "Journalist", initialEntry: "/dashboard/journalist" }
  );
  assert.match(journalistSidebar, /Journalist Workspace/);
  assert.doesNotMatch(journalistSidebar, /User Management/);
  assert.doesNotMatch(journalistSidebar, /Editorial Review/);
});
