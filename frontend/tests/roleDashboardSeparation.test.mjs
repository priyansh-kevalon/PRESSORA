import assert from "node:assert/strict";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import reactPlugin from "@vitejs/plugin-react";
import { createServer as createViteServer } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_ROOT = path.resolve(__dirname, "..");

let viteServer;
let RouterComponent;
let AdminDashboardWorkspace;
let EditorDashboardWorkspace;
let JournalistDashboardWorkspace;

const renderWithRouter = (element, initialEntry = "/dashboard") =>
  renderToStaticMarkup(
    React.createElement(RouterComponent, { initialEntries: [initialEntry] }, element)
  );

before(async () => {
  viteServer = await createViteServer({
    root: FRONTEND_ROOT,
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
          FRONTEND_ROOT,
          "node_modules/react-router-dom/dist/index.mjs"
        ),
        "react-router": path.join(
          FRONTEND_ROOT,
          "node_modules/react-router/dist/development/index.mjs"
        ),
      },
    },
    ssr: { noExternal: ["react-router-dom", "react-router"] },
  });

  const rr = await viteServer.ssrLoadModule("react-router-dom");
  RouterComponent = rr.MemoryRouter;

  AdminDashboardWorkspace = (
    await viteServer.ssrLoadModule(
      "/src/components/dashboard/AdminDashboardWorkspace.jsx"
    )
  ).default;
  EditorDashboardWorkspace = (
    await viteServer.ssrLoadModule(
      "/src/components/dashboard/EditorDashboardWorkspace.jsx"
    )
  ).default;
  JournalistDashboardWorkspace = (
    await viteServer.ssrLoadModule(
      "/src/components/dashboard/JournalistDashboardWorkspace.jsx"
    )
  ).default;
});

after(async () => {
  await viteServer?.close();
});

const SHARED_STAGES = [
  { stage: "Draft", count: 4 },
  { stage: "Submitted", count: 3 },
  { stage: "Under Review", count: 2 },
  { stage: "Changes Requested", count: 1 },
  { stage: "Approved", count: 5 },
  { stage: "Rejected", count: 1 },
  { stage: "Published", count: 9 },
];

test("1. AdminDashboardWorkspace renders organization governance, invitations, media, and team distribution without Editorial Desk clutter", () => {
  const html = renderWithRouter(
    React.createElement(AdminDashboardWorkspace, {
      hasOrganization: true,
      activeOrganization: {
        id: "org-1",
        name: "Kevalon Newsroom",
        slug: "kevalon-newsroom",
        status: "active",
      },
      overview: {
        memberCount: 6,
        stats: {
          totalArticles: 25,
          draftArticles: 4,
          pendingReview: 5,
          changesRequestedArticles: 1,
          approvedArticles: 5,
          publishedArticles: 9,
        },
        newspaperStats: {
          totalNewspapers: 3,
          activeNewspapers: 2,
          inactiveNewspapers: 1,
        },
        editionStats: {
          totalEditions: 8,
          draftEditions: 2,
          readyForReviewEditions: 1,
          scheduledEditions: 2,
          publishedEditions: 3,
        },
        recentEditions: [
          {
            id: "ed-1",
            name: "Morning Edition",
            editionCode: "KD-101",
            status: "Published",
            articleCount: 6,
            newspaper: { name: "Kevalon Daily" },
          },
        ],
      },
      workflow: { stages: SHARED_STAGES, chartSeries: [] },
      members: [
        { role: "Admin", status: "active", user: { id: "u1", fullName: "Chief Admin" } },
        { role: "Editor", status: "active", user: { id: "u2", fullName: "Desk Editor" } },
        { role: "Journalist", status: "active", user: { id: "u3", fullName: "Beat Reporter" } },
      ],
      invitations: [
        {
          id: "inv-1",
          email: "new.reporter@pressora.local",
          fullName: "New Reporter",
          role: "Journalist",
          status: "pending",
          expiresAt: "2026-12-15T00:00:00Z",
        },
      ],
      mediaSummary: {
        total: 12,
        assets: [
          {
            id: "med-1",
            originalName: "newsroom-banner.webp",
            mimeType: "image/webp",
            size: 48200,
            uploadedBy: { fullName: "Chief Admin" },
          },
        ],
      },
      activities: [
        {
          id: "act-1",
          action: "member_invited",
          summary: "Invited new.reporter@pressora.local",
          actor: { id: "u1", fullName: "Chief Admin" },
          createdAt: "2026-12-08T04:00:00Z",
        },
      ],
    })
  );

  for (const needle of [
    "Total Organization Members",
    "Organization Settings",
    "Organization Management",
    "Invitations &amp; Access",
    "new.reporter@pressora.local",
    "Newspapers &amp; Editions Infrastructure",
    "Media Library Overview",
    "newsroom-banner.webp",
    "Organization Activity",
    "Recent Audit Activities",
  ]) {
    assert.ok(html.includes(needle), `Missing Admin element: ${needle}`);
  }

  assert.doesNotMatch(html, /Recent Editorial Decisions/);
  assert.doesNotMatch(html, /Editor Feedback &amp; Review Comments/);
  assert.doesNotMatch(html, /My Story Pipeline/);
});

test("2. EditorDashboardWorkspace renders editorial review queue, decisions, journalist summary, and editions without Admin-only panels", () => {
  const html = renderWithRouter(
    React.createElement(EditorDashboardWorkspace, {
      hasOrganization: true,
      currentUserId: "u-ed-1",
      overview: {
        stats: {
          totalArticles: 25,
          draftArticles: 4,
          pendingReview: 5,
          changesRequestedArticles: 1,
          approvedArticles: 5,
          publishedArticles: 9,
        },
        editionStats: {
          totalEditions: 8,
          draftEditions: 2,
          readyForReviewEditions: 1,
          scheduledEditions: 2,
          publishedEditions: 3,
        },
        recentEditions: [
          {
            id: "ed-22",
            name: "Weekend Print",
            editionCode: "KD-202",
            status: "Ready for Review",
            articleCount: 4,
            publicationDate: "2026-12-09T00:00:00Z",
            newspaper: { name: "Kevalon Daily" },
          },
        ],
      },
      workflow: { stages: SHARED_STAGES, chartSeries: [] },
      pendingReviewArticles: [
        {
          id: "art-sub-1",
          title: "Solar Microgrid Expansion",
          status: "Submitted",
          author: { id: "u-j-1", fullName: "Beat Reporter" },
          submittedAt: "2026-12-08T03:00:00Z",
        },
      ],
      decisionPool: [
        {
          id: "art-dec-1",
          title: "Harbor Logistics Audit",
          status: "Approved",
          author: { id: "u-j-1", fullName: "Beat Reporter" },
          approvedBy: { id: "u-ed-1", fullName: "Senior Editor" },
          updatedAt: "2026-12-08T02:00:00Z",
        },
      ],
      articles: [],
      members: [
        { role: "Journalist", status: "active", user: { id: "u-j-1", fullName: "Beat Reporter" } },
      ],
      activities: [],
      onCreateArticle: () => {},
      onWorkflowAction: () => {},
    })
  );

  for (const needle of [
    "Articles Awaiting Review",
    "Articles Under Review",
    "Pending Editorial Decisions",
    "Editorial Workflow Pipeline",
    "Solar Microgrid Expansion",
    "Recent Editorial Decisions",
    "Harbor Logistics Audit",
    "Journalist Submission Overview",
    "Beat Reporter",
    "Upcoming Editions",
    "Weekend Print",
    "Editorial Workflow Analytics",
    "Recent Editorial Activities",
  ]) {
    assert.ok(html.includes(needle), `Missing Editor element: ${needle}`);
  }

  assert.doesNotMatch(html, /Invitations &amp; Access/);
  assert.doesNotMatch(html, /Media Library Overview/);
  assert.doesNotMatch(html, /Organization Management/);
  assert.doesNotMatch(html, /Organization Settings/);
});

test("3. JournalistDashboardWorkspace enforces personal author-only metrics, feedback, and actions without Admin/Editor leaks", () => {
  const html = renderWithRouter(
    React.createElement(JournalistDashboardWorkspace, {
      hasOrganization: true,
      currentUserId: "u-j-1",
      overview: {
        // Intentional high org stats that must NEVER leak into Journalist KPIs
        stats: { totalArticles: 99, approvedArticles: 77, publishedArticles: 55 },
        personalStats: {
          myArticles: 4,
          myDrafts: 1,
          mySubmitted: 1,
          myChangesRequested: 1,
          myPublished: 1,
        },
        memberCount: 15,
      },
      workflow: {
        stages: [
          { stage: "Draft", count: 1 },
          { stage: "Submitted", count: 0 },
          { stage: "Under Review", count: 1 },
          { stage: "Changes Requested", count: 1 },
          { stage: "Approved", count: 0 },
          { stage: "Rejected", count: 0 },
          { stage: "Published", count: 1 },
        ],
        chartSeries: [],
      },
      personalArticlesPool: [
        {
          id: "art-j-1",
          title: "Regional Water Grid Update",
          section: "Civic",
          status: "Changes Requested",
          revisionNumber: 2,
          author: { id: "u-j-1", fullName: "Beat Reporter" },
          latestEditorialFeedback: {
            decision: "Changes Requested",
            comment: "Add reservoir storage table from municipal report.",
            actor: { id: "u-ed-1", fullName: "Senior Editor" },
            createdAt: "2026-12-08T01:00:00Z",
          },
          updatedAt: "2026-12-08T01:00:00Z",
        },
      ],
      articles: [],
      activities: [],
      onCreateArticle: () => {},
      onWorkflowAction: () => {},
    })
  );

  for (const needle of [
    "My Total Articles",
    "My Draft Articles",
    "My Submitted Articles",
    "My Articles Under Review",
    "My Changes Requested",
    "My Approved Articles",
    "My Published Articles",
    "AI Article Assistant",
    "News Sources",
    "Collected News",
    "My Feedback",
    "Editor Feedback &amp; Review Comments",
    "Regional Water Grid Update",
    "Add reservoir storage table from municipal report.",
    "Revise Story",
    "My Story Pipeline",
    "Personal Publishing Activity",
    "My Recent Articles",
  ]) {
    assert.ok(html.includes(needle), `Missing Journalist element: ${needle}`);
  }

  // Must NEVER expose org-wide counts (77, 99) or Admin/Editor controls
  assert.doesNotMatch(html, />77</);
  assert.doesNotMatch(html, />99</);
  assert.doesNotMatch(html, /Manage Users/);
  assert.doesNotMatch(html, /Organization Settings/);
  assert.doesNotMatch(html, /Journalist Submission Overview/);
  assert.doesNotMatch(html, /Invitations &amp; Access/);
});

test("4. JournalistDashboardWorkspace renders refined empty states for Feedback, Pipeline, Chart, Activity, and Articles", () => {
  const emptyHtml = renderWithRouter(
    React.createElement(JournalistDashboardWorkspace, {
      hasOrganization: true,
      currentUserId: "u-j-empty",
      overview: {
        personalStats: {
          myArticles: 0,
          myDrafts: 0,
          mySubmitted: 0,
          myChangesRequested: 0,
          myPublished: 0,
        },
      },
      workflow: {
        stages: [
          { stage: "Draft", count: 0 },
          { stage: "Submitted", count: 0 },
          { stage: "Under Review", count: 0 },
          { stage: "Changes Requested", count: 0 },
          { stage: "Approved", count: 0 },
          { stage: "Rejected", count: 0 },
          { stage: "Published", count: 0 },
        ],
        chartSeries: [],
      },
      personalArticlesPool: [],
      articles: [],
      activities: [],
      onCreateArticle: () => {},
      onWorkflowAction: () => {},
    })
  );

  for (const needle of [
    "No editorial feedback yet",
    "Browse My Drafts",
    "0 tracked",
    "Live archived stories authored by you",
    "No article activity in the last 7 days",
    "No activity recorded yet",
    "You have not authored any articles yet",
    "Open AI Assistant",
  ]) {
    assert.ok(emptyHtml.includes(needle), `Missing empty state content: ${needle}`);
  }
});
