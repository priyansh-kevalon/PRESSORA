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
let OverviewStatCards;
let QuickActionsBar;
let EditorialWorkflowPanel;
let EditorPendingReviewsPanel;
let DashboardOverviewSkeleton;

const renderWithRouter = (element, initialEntry = "/dashboard/editor") =>
  renderToStaticMarkup(
    React.createElement(RouterComponent, { initialEntries: [initialEntry] }, element)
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
  RouterComponent = rr.MemoryRouter;

  OverviewStatCards = (
    await viteServer.ssrLoadModule("/src/components/dashboard/OverviewStatCards.jsx")
  ).default;
  QuickActionsBar = (
    await viteServer.ssrLoadModule("/src/components/dashboard/QuickActionsBar.jsx")
  ).default;
  EditorialWorkflowPanel = (
    await viteServer.ssrLoadModule("/src/components/dashboard/EditorialWorkflowPanel.jsx")
  ).default;
  EditorPendingReviewsPanel = (
    await viteServer.ssrLoadModule("/src/components/dashboard/EditorPendingReviewsPanel.jsx")
  ).default;
  DashboardOverviewSkeleton = (
    await viteServer.ssrLoadModule("/src/components/dashboard/DashboardOverviewSkeleton.jsx")
  ).default;
});

test.after(async () => {
  if (viteServer) {
    await viteServer.close();
  }
});

test("1. OverviewStatCards renders all 6 real Editor KPI cards from stats & workflowStages", () => {
  const editorHtml = renderToStaticMarkup(
    React.createElement(OverviewStatCards, {
      role: "Editor",
      stats: {
        totalArticles: 31,
        draftArticles: 5,
        pendingReview: 9,
        approvedArticles: 6,
        publishedArticles: 8,
        changesRequestedArticles: 3,
      },
      workflowStages: [
        { stage: "Draft", count: 5 },
        { stage: "Submitted", count: 6 },
        { stage: "Under Review", count: 3 },
        { stage: "Changes Requested", count: 3 },
        { stage: "Approved", count: 6 },
        { stage: "Rejected", count: 0 },
        { stage: "Published", count: 8 },
      ],
    })
  );

  for (const needle of [
    "Articles Awaiting Review",
    ">6<",
    "Articles Under Review",
    ">3<",
    "Changes Requested",
    "Approved Articles",
    "Published Articles",
    ">8<",
    "Pending Editorial Decisions",
    ">9<",
  ]) {
    assert.ok(editorHtml.includes(needle), `Missing Editor KPI output: ${needle}`);
  }
  assert.doesNotMatch(editorHtml, /Total Organization Members/);
});

test("2. QuickActionsBar renders all 6 Editor shortcuts & enforces Editor permission boundaries", () => {
  const withEditionHtml = renderWithRouter(
    React.createElement(QuickActionsBar, {
      role: "Editor",
      hasOrganization: true,
      recentEditionId: "ed-901",
      onCreateArticle: () => {},
    })
  );

  for (const [label, href] of [
    ["Review Articles", "/dashboard/review"],
    ["Manage Articles", "/dashboard/articles"],
    ["Manage Editions", "/dashboard/editions"],
    ["Newspaper Page Designer", "/dashboard/editions/ed-901/pages"],
    ["AI Newsroom", "/dashboard/ai-newsroom"],
    ["Media Library", "/dashboard/media"],
  ]) {
    assert.ok(withEditionHtml.includes(label), `Missing Editor shortcut: ${label}`);
    assert.ok(withEditionHtml.includes(href), `Missing Editor href: ${href}`);
  }
  assert.match(withEditionHtml, /Create Article/);
  assert.doesNotMatch(withEditionHtml, /Manage Users/);
  assert.doesNotMatch(withEditionHtml, /Organization Settings/);

  const fallbackHtml = renderWithRouter(
    React.createElement(QuickActionsBar, {
      role: "Editor",
      hasOrganization: true,
      recentEditionId: "",
      onCreateArticle: () => {},
    })
  );
  assert.match(fallbackHtml, /Select an edition layout/);
});

test("3. EditorialWorkflowPanel displays 7 stages, highlights pending actions, and links to filtered queues", () => {
  const html = renderWithRouter(
    React.createElement(EditorialWorkflowPanel, {
      role: "Editor",
      stages: [
        { stage: "Draft", count: 2 },
        { stage: "Submitted", count: 4 },
        { stage: "Under Review", count: 1 },
        { stage: "Changes Requested", count: 2 },
        { stage: "Approved", count: 3 },
        { stage: "Rejected", count: 1 },
        { stage: "Published", count: 5 },
      ],
    })
  );

  assert.match(html, /5 pending desk action/);
  assert.match(html, /\/dashboard\/review\?status=Submitted/);
  assert.match(html, /\/dashboard\/review\?status=Under%20Review/);
  assert.match(html, /\/dashboard\/articles\?status=Draft/);
});

test("4. EditorPendingReviewsPanel renders empty state & populated submission metadata", () => {
  const emptyHtml = renderWithRouter(
    React.createElement(EditorPendingReviewsPanel, {
      articles: [],
      totalPending: 0,
    })
  );
  assert.match(emptyHtml, /No articles awaiting editorial review/);

  const populatedHtml = renderWithRouter(
    React.createElement(EditorPendingReviewsPanel, {
      totalPending: 2,
      articles: [
        {
          id: "art-11",
          title: "Grid Interconnection Briefing",
          status: "Submitted",
          author: { id: "u-1", fullName: "Staff Journalist" },
          submittedAt: "2026-12-08T02:30:00Z",
          assignedReviewer: { id: "u-2", fullName: "Desk Editor" },
        },
      ],
    })
  );

  assert.match(populatedHtml, /2 awaiting decision/);
  assert.match(populatedHtml, /Grid Interconnection Briefing/);
  assert.match(populatedHtml, /Staff Journalist/);
  assert.match(populatedHtml, /Desk Editor/);
  assert.match(populatedHtml, /Submitted/);
  assert.match(populatedHtml, /\/dashboard\/articles\/art-11/);
});

test("5. DashboardOverviewSkeleton renders role-matched skeleton grids", () => {
  const editorHtml = renderToStaticMarkup(
    React.createElement(DashboardOverviewSkeleton, { role: "Editor" })
  );
  assert.match(editorHtml, /xl:grid-cols-6/);

  const journalistHtml = renderToStaticMarkup(
    React.createElement(DashboardOverviewSkeleton, { role: "Journalist" })
  );
  assert.match(journalistHtml, /xl:grid-cols-7/);
});
