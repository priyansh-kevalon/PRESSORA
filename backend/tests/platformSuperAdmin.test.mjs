import assert from "node:assert/strict";
import mongoose from "mongoose";
import test from "node:test";
import createApp from "../src/app.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership from "../src/models/OrganizationMembership.js";
import PlatformAuditLog from "../src/models/PlatformAuditLog.js";
import PlatformSuperAdmin from "../src/models/PlatformSuperAdmin.js";
import User from "../src/models/User.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_platform_super_admin_test";

const createClient = (baseUrl) => {
  const cookies = new Map();

  const updateCookies = (response) => {
    const setCookies = response.headers.getSetCookie
      ? response.headers.getSetCookie()
      : [];
    for (const raw of setCookies) {
      const [pair] = raw.split(";");
      const separator = pair.indexOf("=");
      if (separator < 0) continue;
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      if (value) cookies.set(name, decodeURIComponent(value));
      else cookies.delete(name);
    }
  };

  const request = async (method, path, body = null, options = {}) => {
    const headers = { ...(options.headers || {}) };
    if (cookies.size) {
      headers.Cookie = Array.from(cookies.entries())
        .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
        .join("; ");
    }
    if (["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase())) {
      const csrf = cookies.get("pressora_csrf");
      if (csrf) headers["X-CSRF-Token"] = csrf;
    }
    if (body !== null) headers["Content-Type"] = "application/json";
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body === null ? undefined : JSON.stringify(body),
    });
    updateCookies(response);
    return {
      status: response.status,
      body: await response.json().catch(() => null),
    };
  };

  return { request, initCsrf: () => request("GET", "/api/auth/csrf-token") };
};

const clearCollections = async () => {
  await Promise.all([
    PlatformAuditLog.deleteMany({}),
    PlatformSuperAdmin.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    Organization.deleteMany({}),
    User.deleteMany({}),
  ]);
};

let server;
let baseUrl;

test.before(async () => {
  await mongoose.connect(TEST_MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await clearCollections();
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await clearCollections();
  await mongoose.disconnect();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test("platform control plane is independent from organization roles and audits actions", async () => {
  const organizationAdmin = createClient(baseUrl);
  const secondOrganizationAdmin = createClient(baseUrl);
  const targetAccount = createClient(baseUrl);
  const password = "Pressora!2026Platform";
  const register = async (client, email, fullName) => {
    await client.initCsrf();
    const response = await client.request("POST", "/api/auth/register", {
      fullName,
      email,
      password,
      confirmPassword: password,
      acceptTerms: true,
    });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    return User.findOne({ email });
  };

  const firstUser = await register(
    organizationAdmin,
    "platform-org-one@pressora.test",
    "Organization One Admin"
  );
  const secondUser = await register(
    secondOrganizationAdmin,
    "platform-org-two@pressora.test",
    "Organization Two Admin"
  );
  const grantTarget = await register(
    targetAccount,
    "platform-grant-target@pressora.test",
    "Platform Grant Target"
  );
  const createOrganization = async (client, name, slug) => {
    const response = await client.request("POST", "/api/organizations", {
      name,
      slug,
    });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    return response.body.data.organization;
  };
  const firstOrganization = await createOrganization(
    organizationAdmin,
    "Platform Test Organization One",
    "platform-test-organization-one"
  );
  const secondOrganization = await createOrganization(
    secondOrganizationAdmin,
    "Platform Test Organization Two",
    "platform-test-organization-two"
  );

  await User.updateOne(
    { _id: grantTarget._id },
    { $set: { isEmailVerified: true } }
  );
  await PlatformSuperAdmin.create({ user: firstUser._id, isActive: true });

  const anonymous = createClient(baseUrl);
  const unauthenticated = await anonymous.request(
    "GET",
    "/api/platform/super-admin/dashboard"
  );
  assert.equal(unauthenticated.status, 401);

  for (const client of [secondOrganizationAdmin, targetAccount]) {
    const forbidden = await client.request(
      "GET",
      "/api/platform/super-admin/dashboard"
    );
    assert.equal(forbidden.status, 403);
  }

  const platformAccess = await organizationAdmin.request(
    "GET",
    "/api/platform/super-admin/access"
  );
  assert.equal(platformAccess.status, 200);
  assert.equal(platformAccess.body.data.access, "platform_super_admin");
  assert.equal(
    User.schema.path("role").enumValues.includes("PlatformSuperAdmin"),
    false
  );

  const dashboard = await organizationAdmin.request(
    "GET",
    "/api/platform/super-admin/dashboard"
  );
  assert.equal(dashboard.status, 200, JSON.stringify(dashboard.body));
  assert.equal(dashboard.body.data.organizations.total, 2);
  assert.equal(dashboard.body.data.accounts.total, 3);
  assert.equal(dashboard.body.data.activePlatformAdmins, 1);
  assert.equal(dashboard.body.data.articles, undefined);
  assert.equal(
    JSON.stringify(dashboard.body).includes("private newsroom content"),
    false
  );

  const organizations = await organizationAdmin.request(
    "GET",
    "/api/platform/super-admin/organizations?search=organization%20two"
  );
  assert.equal(organizations.status, 200);
  assert.equal(organizations.body.data.organizations.length, 1);
  assert.equal(
    organizations.body.data.organizations[0].id,
    secondOrganization.id
  );
  assert.deepEqual(
    Object.keys(organizations.body.data.organizations[0]).sort(),
    ["createdAt", "id", "name", "owner", "slug", "status", "updatedAt"].sort()
  );

  const otherTenantAttempt = await secondOrganizationAdmin.request(
    "PATCH",
    `/api/platform/super-admin/organizations/${firstOrganization.id}/status`,
    { status: "suspended" }
  );
  assert.equal(otherTenantAttempt.status, 403);
  assert.equal(
    (await Organization.findById(firstOrganization.id)).status,
    "active"
  );

  const unauthorizedNewsroomRead = await organizationAdmin.request(
    "GET",
    "/api/dashboard/overview",
    null,
    { headers: { "X-Organization-Id": secondOrganization.id } }
  );
  assert.equal(unauthorizedNewsroomRead.status, 403);

  const suspended = await organizationAdmin.request(
    "PATCH",
    `/api/platform/super-admin/organizations/${firstOrganization.id}/status`,
    { status: "suspended" }
  );
  assert.equal(suspended.status, 200, JSON.stringify(suspended.body));
  assert.equal(suspended.body.data.organization.status, "suspended");
  const invalidArchivedAction = await organizationAdmin.request(
    "PATCH",
    `/api/platform/super-admin/organizations/${firstOrganization.id}/status`,
    { status: "archived" }
  );
  assert.equal(invalidArchivedAction.status, 400);

  const granted = await organizationAdmin.request(
    "POST",
    "/api/platform/super-admin/admins",
    { email: "platform-grant-target@pressora.test" }
  );
  assert.equal(granted.status, 201, JSON.stringify(granted.body));
  assert.equal(granted.body.data.platformAdmin.isPlatformSuperAdmin, true);
  assert.equal((await PlatformSuperAdmin.findOne({ user: grantTarget._id })).isActive, true);

  await User.updateOne({ _id: grantTarget._id }, { $set: { isActive: false } });
  const deactivatedAccountDashboard = await organizationAdmin.request(
    "GET",
    "/api/platform/super-admin/dashboard"
  );
  assert.equal(deactivatedAccountDashboard.body.data.activePlatformAdmins, 1);
  const onlyEffectiveAdminGuard = await organizationAdmin.request(
    "DELETE",
    `/api/platform/super-admin/admins/${grantTarget._id}`
  );
  assert.equal(onlyEffectiveAdminGuard.status, 409);
  await User.updateOne({ _id: grantTarget._id }, { $set: { isActive: true } });

  const accountList = await organizationAdmin.request(
    "GET",
    "/api/platform/super-admin/accounts?search=grant-target"
  );
  assert.equal(accountList.status, 200);
  assert.equal(accountList.body.data.accounts.length, 1);
  assert.equal(accountList.body.data.accounts[0].isPlatformSuperAdmin, true);
  assert.equal(accountList.body.data.accounts[0].legacyAccountRole, "Journalist");

  const revoked = await organizationAdmin.request(
    "DELETE",
    `/api/platform/super-admin/admins/${grantTarget._id}`
  );
  assert.equal(revoked.status, 200, JSON.stringify(revoked.body));
  assert.equal((await PlatformSuperAdmin.findOne({ user: grantTarget._id })).isActive, false);

  const selfRevocation = await organizationAdmin.request(
    "DELETE",
    `/api/platform/super-admin/admins/${firstUser._id}`
  );
  assert.equal(selfRevocation.status, 409);

  const auditLogs = await PlatformAuditLog.find({}).sort({ createdAt: 1 });
  assert.deepEqual(
    auditLogs.map((entry) => entry.action),
    [
      "organization.status.updated",
      "platform_admin.granted",
      "platform_admin.revoked",
    ]
  );
  assert.ok(auditLogs.every((entry) => entry.status === "completed"));

  const organizationMemberships = await OrganizationMembership.find({
    organization: { $in: [firstOrganization.id, secondOrganization.id] },
  });
  assert.equal(organizationMemberships.length, 2);
  assert.ok(organizationMemberships.every((membership) => membership.role === "Admin"));
  assert.ok(
    organizationMemberships.some(
      (membership) =>
        membership.user.toString() === secondUser._id.toString() &&
        membership.organization.toString() === secondOrganization.id
    )
  );
});

test("platform audit history supports advanced filtering, pagination, sorting, immutability, and safe CSV export", async () => {
  await clearCollections();

  const superAdminClient = createClient(baseUrl);
  const secondSuperAdminClient = createClient(baseUrl);
  const orgAdminClient = createClient(baseUrl);
  const password = "Pressora!2026Audit";

  const registerUser = async (client, email, fullName) => {
    await client.initCsrf();
    const res = await client.request("POST", "/api/auth/register", {
      fullName,
      email,
      password,
      confirmPassword: password,
      acceptTerms: true,
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return User.findOne({ email });
  };

  const adminOne = await registerUser(
    superAdminClient,
    "audit-admin-one@pressora.test",
    "Audit Super One"
  );
  const adminTwo = await registerUser(
    secondSuperAdminClient,
    "audit-admin-two@pressora.test",
    "Audit Super Two"
  );
  const orgOnlyUser = await registerUser(
    orgAdminClient,
    "audit-org-only@pressora.test",
    "Org Only Admin"
  );

  await User.updateMany(
    { _id: { $in: [adminOne._id, adminTwo._id, orgOnlyUser._id] } },
    { $set: { isEmailVerified: true } }
  );

  await PlatformSuperAdmin.create([
    { user: adminOne._id, isActive: true },
    { user: adminTwo._id, isActive: true },
  ]);

  const orgRes = await orgAdminClient.request("POST", "/api/organizations", {
    name: "=EVIL_ORG_FORMULA() Daily",
    slug: "evil-org-daily",
  });
  assert.equal(orgRes.status, 201, JSON.stringify(orgRes.body));
  const orgOne = orgRes.body.data.organization;

  const orgTwoRes = await superAdminClient.request("POST", "/api/organizations", {
    name: "Metro Ledger Press",
    slug: "metro-ledger-press",
  });
  assert.equal(orgTwoRes.status, 201, JSON.stringify(orgTwoRes.body));
  const orgTwo = orgTwoRes.body.data.organization;

  // Empty audit results (JSON + CSV)
  const emptyJson = await superAdminClient.request(
    "GET",
    "/api/platform/super-admin/audit-logs"
  );
  assert.equal(emptyJson.status, 200);
  assert.deepEqual(emptyJson.body.data.records, []);
  assert.equal(emptyJson.body.data.pagination.total, 0);

  const emptyCsvRes = await fetch(
    `${baseUrl}/api/platform/super-admin/audit-logs/export`,
    {
      headers: {
        Cookie: await (async () => {
          const check = await superAdminClient.request(
            "GET",
            "/api/platform/super-admin/access"
          );
          assert.equal(check.status, 200);
          return "";
        })(),
      },
    }
  );
  assert.equal(emptyCsvRes.status, 401);

  const fetchRawWithClient = async (cookieHeader, path) => {
    const res = await fetch(`${baseUrl}${path}`, {
      headers: cookieHeader ? { Cookie: cookieHeader } : {},
    });
    return {
      status: res.status,
      headers: res.headers,
      text: await res.text(),
    };
  };

  // Obtain authenticated cookie for raw CSV export assertions
  await superAdminClient.initCsrf();
  const loginAdminOne = await superAdminClient.request("POST", "/api/auth/login", {
    email: "audit-admin-one@pressora.test",
    password,
  });
  assert.equal(loginAdminOne.status, 200);

  const buildCookieFor = async (email) => {
    const csrfRes = await fetch(`${baseUrl}/api/auth/csrf-token`);
    const setCookies = csrfRes.headers.getSetCookie();
    const cookieJar = new Map();
    for (const raw of setCookies) {
      const [pair] = raw.split(";");
      const idx = pair.indexOf("=");
      cookieJar.set(pair.slice(0, idx), pair.slice(idx + 1));
    }
    const csrf = decodeURIComponent(cookieJar.get("pressora_csrf") || "");
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": csrf,
        Cookie: Array.from(cookieJar.entries())
          .map(([k, v]) => `${k}=${v}`)
          .join("; "),
      },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(loginRes.status, 200);
    for (const raw of loginRes.headers.getSetCookie()) {
      const [pair] = raw.split(";");
      const idx = pair.indexOf("=");
      cookieJar.set(pair.slice(0, idx), pair.slice(idx + 1));
    }
    return Array.from(cookieJar.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  };

  const superAdminCookie = await buildCookieFor("audit-admin-one@pressora.test");
  const orgAdminCookie = await buildCookieFor("audit-org-only@pressora.test");

  // Empty CSV export returns HTTP 200 with header row and safe headers
  const emptyCsv = await fetchRawWithClient(
    superAdminCookie,
    "/api/platform/super-admin/audit-logs/export"
  );
  assert.equal(emptyCsv.status, 200);
  assert.match(emptyCsv.headers.get("content-type") || "", /text\/csv/i);
  assert.match(
    emptyCsv.headers.get("content-disposition") || "",
    /attachment; filename="platform-audit-history-\d{4}-\d{2}-\d{2}\.csv"/
  );
  assert.equal(emptyCsv.text.split("\r\n").length, 1);

  // Seed deterministic audit logs across dates, actors, actions, statuses, and formula triggers
  const dayOne = new Date("2026-06-01T10:00:00.000Z");
  const dayTwo = new Date("2026-06-05T14:30:00.000Z");
  const dayThree = new Date("2026-06-10T18:45:00.000Z");

  const logBootstrap = await PlatformAuditLog.create({
    source: "bootstrap",
    action: "platform_admin.granted",
    targetType: "platform_admin",
    targetId: adminOne._id,
    details: { email: "+bootstrap@pressora.test" },
    status: "completed",
    createdAt: dayOne,
    updatedAt: dayOne,
  });

  const logOrgSusp = await PlatformAuditLog.create({
    actor: adminOne._id,
    source: "platform_admin",
    action: "organization.status.updated",
    targetType: "organization",
    targetId: orgOne.id,
    details: {
      organizationName: orgOne.name,
      fromStatus: "active",
      toStatus: "suspended",
    },
    status: "completed",
    createdAt: dayTwo,
    updatedAt: dayTwo,
  });

  const logFailedGrant = await PlatformAuditLog.create({
    actor: adminTwo._id,
    source: "platform_admin",
    action: "platform_admin.granted",
    targetType: "platform_admin",
    targetId: orgOnlyUser._id,
    details: { email: "@attacker-sum@pressora.test" },
    status: "failed",
    failureReason: "-1+1|cmd Bearer secret_token_12345 password=mysecret",
    createdAt: dayTwo,
    updatedAt: dayTwo,
  });

  const logRevoked = await PlatformAuditLog.create({
    actor: adminOne._id,
    source: "platform_admin",
    action: "platform_admin.revoked",
    targetType: "platform_admin",
    targetId: adminTwo._id,
    details: { email: adminTwo.email },
    status: "completed",
    createdAt: dayThree,
    updatedAt: dayThree,
  });

  const logOrgTwo = await PlatformAuditLog.create({
    actor: adminTwo._id,
    source: "platform_admin",
    action: "organization.status.updated",
    targetType: "organization",
    targetId: orgTwo.id,
    details: {
      organizationName: orgTwo.name,
      fromStatus: "active",
      toStatus: "suspended",
    },
    status: "completed",
    createdAt: dayThree,
    updatedAt: dayThree,
  });

  // Authorization checks: anonymous (401) & organization admin without platform role (403)
  assert.equal(
    (await fetchRawWithClient("", "/api/platform/super-admin/audit-logs")).status,
    401
  );
  assert.equal(
    (await fetchRawWithClient("", "/api/platform/super-admin/audit-logs/export"))
      .status,
    401
  );
  assert.equal(
    (await orgAdminClient.request("GET", "/api/platform/super-admin/audit-logs"))
      .status,
    403
  );
  assert.equal(
    (
      await fetchRawWithClient(
        orgAdminCookie,
        "/api/platform/super-admin/audit-logs/export"
      )
    ).status,
    403
  );

  // Individual filter tests
  const byActorOne = await superAdminClient.request(
    "GET",
    `/api/platform/super-admin/audit-logs?actorId=${adminOne._id}`
  );
  assert.equal(byActorOne.status, 200);
  assert.equal(byActorOne.body.data.pagination.total, 2);

  const byBootstrap = await superAdminClient.request(
    "GET",
    "/api/platform/super-admin/audit-logs?actorId=bootstrap"
  );
  assert.equal(byBootstrap.status, 200);
  assert.equal(byBootstrap.body.data.records.length, 1);
  assert.equal(byBootstrap.body.data.records[0].id, logBootstrap._id.toString());

  const byAction = await superAdminClient.request(
    "GET",
    "/api/platform/super-admin/audit-logs?action=organization.status.updated"
  );
  assert.equal(byAction.status, 200);
  assert.equal(byAction.body.data.pagination.total, 2);

  const byOrg = await superAdminClient.request(
    "GET",
    `/api/platform/super-admin/audit-logs?organizationId=${orgOne.id}`
  );
  assert.equal(byOrg.status, 200);
  assert.equal(byOrg.body.data.records.length, 1);
  assert.equal(byOrg.body.data.records[0].id, logOrgSusp._id.toString());

  const byDateRange = await superAdminClient.request(
    "GET",
    "/api/platform/super-admin/audit-logs?dateFrom=2026-06-05&dateTo=2026-06-05"
  );
  assert.equal(byDateRange.status, 200);
  assert.equal(byDateRange.body.data.pagination.total, 2);

  const bySearch = await superAdminClient.request(
    "GET",
    "/api/platform/super-admin/audit-logs?search=metro-ledger-press"
  );
  assert.equal(bySearch.status, 200);
  assert.equal(bySearch.body.data.records.length, 1);
  assert.equal(bySearch.body.data.records[0].id, logOrgTwo._id.toString());

  // Combined multi-filter
  const combined = await superAdminClient.request(
    "GET",
    `/api/platform/super-admin/audit-logs?dateFrom=2026-06-01&dateTo=2026-06-06&actorId=${adminOne._id}&action=organization.status.updated&organizationId=${orgOne.id}&search=suspended`
  );
  assert.equal(combined.status, 200);
  assert.equal(combined.body.data.records.length, 1);
  assert.equal(combined.body.data.records[0].id, logOrgSusp._id.toString());

  // Query parameter validation
  for (const badQuery of [
    "dateFrom=2026-02-31",
    "dateFrom=2026-06-10&dateTo=2026-06-01",
    "actorId=not-an-object-id",
    "action=user.deleted",
    "organizationId=bad-org-id",
    "sortBy=passwordHash",
    "sortOrder=sideways",
    "page=0",
    "limit=500",
  ]) {
    const badRes = await superAdminClient.request(
      "GET",
      `/api/platform/super-admin/audit-logs?${badQuery}`
    );
    assert.equal(badRes.status, 400, `Expected 400 for ${badQuery}`);
  }

  // Pagination & stable sorting
  const pageOneAsc = await superAdminClient.request(
    "GET",
    "/api/platform/super-admin/audit-logs?sortBy=createdAt&sortOrder=asc&page=1&limit=2"
  );
  const pageTwoAsc = await superAdminClient.request(
    "GET",
    "/api/platform/super-admin/audit-logs?sortBy=createdAt&sortOrder=asc&page=2&limit=2"
  );
  assert.equal(pageOneAsc.status, 200);
  assert.equal(pageOneAsc.body.data.pagination.total, 5);
  assert.equal(pageOneAsc.body.data.pagination.pages, 3);
  assert.equal(pageOneAsc.body.data.records.length, 2);
  assert.equal(pageTwoAsc.body.data.records.length, 2);
  assert.equal(
    pageOneAsc.body.data.records[0].id,
    logBootstrap._id.toString()
  );
  assert.notEqual(
    pageOneAsc.body.data.records[0].id,
    pageTwoAsc.body.data.records[0].id
  );

  // Filtered CSV export + CSV formula injection protection + secret exclusion
  const exportedCsv = await fetchRawWithClient(
    superAdminCookie,
    `/api/platform/super-admin/audit-logs/export?dateFrom=2026-06-01&dateTo=2026-06-10&sortBy=createdAt&sortOrder=asc`
  );
  assert.equal(exportedCsv.status, 200);
  const csvLines = exportedCsv.text.split("\r\n");
  assert.equal(csvLines.length, 6); // 1 header + 5 records
  assert.match(exportedCsv.text, /"'=EVIL_ORG_FORMULA\(\) Daily"/);
  assert.match(exportedCsv.text, /"'\+bootstrap@pressora\.test"/);
  assert.match(exportedCsv.text, /"'@attacker-sum@pressora\.test"/);
  assert.match(exportedCsv.text, /"'-1\+1\|cmd/);
  assert.equal(exportedCsv.text.includes("secret_token_12345"), false);
  assert.equal(exportedCsv.text.includes("mysecret"), false);
  assert.equal(exportedCsv.text.includes(password), false);
  assert.equal(exportedCsv.text.includes("passwordHash"), false);

  // Audit immutability: HTTP modification/deletion endpoints do not exist
  assert.equal(
    (
      await superAdminClient.request(
        "DELETE",
        `/api/platform/super-admin/audit-logs/${logRevoked._id}`
      )
    ).status,
    404
  );
  assert.equal(
    (
      await superAdminClient.request(
        "PATCH",
        `/api/platform/super-admin/audit-logs/${logRevoked._id}`,
        { status: "started" }
      )
    ).status,
    404
  );

  // Audit immutability: Mongoose schema & query hooks reject updates/deletes on finalized records
  logRevoked.status = "failed";
  await assert.rejects(() => logRevoked.save(), /immutable/i);
  await assert.rejects(
    () =>
      PlatformAuditLog.updateOne(
        { _id: logFailedGrant._id },
        { $set: { status: "completed" } }
      ),
    /immutable/i
  );
  await assert.rejects(
    () => PlatformAuditLog.deleteOne({ _id: logRevoked._id }),
    /immutable/i
  );
});
