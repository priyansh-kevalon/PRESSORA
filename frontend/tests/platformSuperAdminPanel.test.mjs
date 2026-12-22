import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer as createViteServer } from "vite";

const frontendRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
const readSource = (relativePath) =>
  fs.readFileSync(path.join(frontendRoot, relativePath), "utf8");

let viteServer;
let auditHelpers;
let PlatformAuditActivityPage;

test.before(async () => {
  viteServer = await createViteServer({
    root: frontendRoot,
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
  });

  auditHelpers = await viteServer.ssrLoadModule(
    "/src/utils/platformAuditHelpers.js"
  );
  PlatformAuditActivityPage = (
    await viteServer.ssrLoadModule("/src/pages/PlatformAuditActivityPage.jsx")
  ).default;
});

test.after(async () => {
  if (viteServer) {
    await viteServer.close();
  }
});

test("platform super admin routes use a separate authorization gate and layout", () => {
  const router = readSource("src/routes/AppRouter.jsx");
  const guard = readSource("src/components/platform/PlatformSuperAdminRoute.jsx");

  assert.match(router, /path="\/platform\/super-admin"/);
  assert.match(router, /<PlatformSuperAdminRoute>/);
  assert.match(router, /<PlatformSuperAdminLayout \/>/);
  assert.match(guard, /verifyPlatformSuperAdminAccess/);
  assert.match(guard, /statusCode === 403/);
  assert.match(guard, /statusCode === 401/);
  assert.doesNotMatch(guard, /RoleProtectedRoute/);
});

test("unauthenticated platform visits retain their destination through normal login", async () => {
  const guard = readSource("src/components/platform/PlatformSuperAdminRoute.jsx");
  const loginForm = readSource("src/components/auth/LoginForm.jsx");
  const loginPage = readSource("src/pages/LoginPage.jsx");
  const { isPlatformSuperAdminPath, resolveStaffLoginRedirect } =
    await viteServer.ssrLoadModule("/src/utils/loginRedirect.js");

  assert.match(guard, /useLocation/);
  assert.match(guard, /<Navigate to="\/login" state=\{\{ from: location \}\} replace \/>/);
  assert.match(loginForm, /resolveStaffLoginRedirect\(location\.state\?\.from\)/);
  assert.match(loginForm, /navigate\(destination, \{ replace: true \}\)/);
  assert.match(loginPage, /resolveStaffLoginRedirect\(location\.state\?\.from\)/);

  // Exact boundary check for Platform Super Admin paths
  assert.equal(isPlatformSuperAdminPath("/platform/super-admin"), true);
  assert.equal(isPlatformSuperAdminPath("/platform/super-admin/organizations"), true);
  assert.equal(isPlatformSuperAdminPath("/platform/super-admin-fake"), false);
  assert.equal(isPlatformSuperAdminPath("/platform/super-administrator"), false);

  assert.deepEqual(resolveStaffLoginRedirect("/platform/super-admin"), {
    to: "/platform/super-admin",
    state: null,
  });
  assert.deepEqual(
    resolveStaffLoginRedirect({
      pathname: "/platform/super-admin/organizations",
      search: "?status=active",
      hash: "#list",
    }),
    {
      to: "/platform/super-admin/organizations?status=active#list",
      state: null,
    }
  );
  assert.deepEqual(resolveStaffLoginRedirect("/platform/super-admin-fake"), {
    to: "/dashboard",
    state: null,
  });
  assert.deepEqual(resolveStaffLoginRedirect("//evil.com/platform/super-admin"), {
    to: "/dashboard",
    state: null,
  });
});

test("platform navigation is separate and does not link to newsroom content", () => {
  const layout = readSource("src/components/platform/PlatformSuperAdminLayout.jsx");
  const route = readSource("src/routes/AppRouter.jsx");

  assert.match(layout, /Platform control plane/);
  assert.match(layout, /\/platform\/super-admin\/organizations/);
  assert.match(layout, /\/platform\/super-admin\/accounts/);
  assert.match(layout, /\/platform\/super-admin\/activity/);
  assert.doesNotMatch(layout, /\/dashboard\/articles|\/dashboard\/newsroom|\/dashboard\/media/);
  assert.match(route, /path="organizations" element=\{<PlatformOrganizationsPage \/>}/);
  assert.match(route, /path="accounts" element=\{<PlatformAccountsPage \/>}/);
  assert.match(route, /path="activity" element=\{<PlatformAuditActivityPage \/>}/);
});

test("platform screens expose loading, empty, and error states and only defined platform actions", () => {
  const dashboard = readSource("src/pages/PlatformSuperAdminDashboardPage.jsx");
  const organizations = readSource("src/pages/PlatformOrganizationsPage.jsx");
  const accounts = readSource("src/pages/PlatformAccountsPage.jsx");
  const activity = readSource("src/pages/PlatformAuditActivityPage.jsx");
  const service = readSource("src/services/platformSuperAdminService.js");

  assert.match(dashboard, /Loading platform overview/);
  assert.match(dashboard, /No platform-level actions/);
  assert.match(dashboard, /role="alert"/);
  assert.match(organizations, /No organizations match your search/);
  assert.match(organizations, /updatePlatformOrganizationStatus/);
  assert.match(organizations, /"suspended" : "active"/);
  assert.match(accounts, /No accounts match your search/);
  assert.match(accounts, /grantPlatformAdminAccess/);
  assert.match(accounts, /revokePlatformAdminAccess/);
  assert.match(activity, /fetchPlatformAuditLogs/);
  assert.match(activity, /exportPlatformAuditLogsCsv/);
  assert.match(activity, /Audit history CSV exported successfully\./);
  assert.match(activity, /No audit records match the selected filters\./);
  assert.match(activity, /Loading audit activity\.\.\./);
  assert.match(activity, /role="alert"/);
  assert.doesNotMatch(service, /\/articles|\/members|\/media/);
});

test("platform audit helpers build combined filters, validate dates, clear state, and summarize pagination", () => {
  const combinedParams = auditHelpers.buildPlatformAuditQueryParams({
    filters: {
      dateFrom: "2026-06-01",
      dateTo: "2026-06-15",
      actorId: "64b1f0f0f0f0f0f0f0f0f0f1",
      action: "organization.status.updated",
      organizationId: "64b1f0f0f0f0f0f0f0f0f0f2",
      search: "  suspended  ",
    },
    sort: { sortBy: "action", sortOrder: "asc" },
    page: 2,
    limit: 50,
  });

  assert.deepEqual(combinedParams, {
    dateFrom: "2026-06-01",
    dateTo: "2026-06-15",
    actorId: "64b1f0f0f0f0f0f0f0f0f0f1",
    action: "organization.status.updated",
    organizationId: "64b1f0f0f0f0f0f0f0f0f0f2",
    search: "suspended",
    sortBy: "action",
    sortOrder: "asc",
    page: 2,
    limit: 50,
  });

  const exportParams = auditHelpers.buildPlatformAuditQueryParams({
    filters: auditHelpers.DEFAULT_PLATFORM_AUDIT_FILTERS,
    sort: auditHelpers.DEFAULT_PLATFORM_AUDIT_SORT,
    includePagination: false,
  });
  assert.deepEqual(exportParams, {
    sortBy: "createdAt",
    sortOrder: "desc",
  });
  assert.equal("page" in exportParams, false);

  assert.equal(
    auditHelpers.validatePlatformAuditFilterDates({
      dateFrom: "2026-06-15",
      dateTo: "2026-06-01",
    }),
    "Date From must be on or before Date To."
  );
  assert.equal(
    auditHelpers.validatePlatformAuditFilterDates({
      dateFrom: "2026-06-01",
      dateTo: "2026-06-15",
    }),
    ""
  );

  assert.equal(
    auditHelpers.hasActivePlatformAuditFilters({
      ...auditHelpers.DEFAULT_PLATFORM_AUDIT_FILTERS,
      action: "platform_admin.granted",
    }),
    true
  );
  assert.equal(
    auditHelpers.hasActivePlatformAuditFilters(
      auditHelpers.DEFAULT_PLATFORM_AUDIT_FILTERS
    ),
    false
  );

  assert.equal(
    auditHelpers.buildAuditPaginationSummary({
      page: 2,
      limit: 20,
      total: 35,
      countOnPage: 15,
    }),
    "Showing 21-35 of 35 audit records"
  );
  assert.equal(
    auditHelpers.buildAuditPaginationSummary({ page: 1, limit: 20, total: 0, countOnPage: 0 }),
    "0 audit records"
  );
});

test("PlatformAuditActivityPage renders filter controls, sorting, export button, and pagination UI", () => {
  const html = renderToStaticMarkup(React.createElement(PlatformAuditActivityPage));

  assert.match(html, /Audit activity/);
  assert.match(html, /id="audit-date-from"/);
  assert.match(html, /id="audit-date-to"/);
  assert.match(html, /id="audit-actor"/);
  assert.match(html, /id="audit-action"/);
  assert.match(html, /id="audit-organization"/);
  assert.match(html, /id="audit-search"/);
  assert.match(html, /id="audit-sort-by"/);
  assert.match(html, /id="audit-sort-order"/);
  assert.match(html, /id="audit-page-size"/);
  assert.match(html, /Apply Filters/);
  assert.match(html, /Clear Filters/);
  assert.match(html, /Export CSV/);
  assert.match(html, /Loading audit activity\.\.\./);
});
