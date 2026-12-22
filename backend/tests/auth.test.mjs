import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import User, { USER_ROLES } from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../src/models/OrganizationMembership.js";
import EditorialActivity from "../src/models/EditorialActivity.js";
import {
  generateOpaqueToken,
  signAuthJwt,
} from "../src/services/tokenService.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/pressora_auth_test";

const createClient = (baseUrl) => {
  const cookies = new Map();

  const updateCookies = (response) => {
    const setCookies = response.headers.getSetCookie
      ? response.headers.getSetCookie()
      : [];
    for (const raw of setCookies) {
      const [pair] = raw.split(";");
      const eqIdx = pair.indexOf("=");
      if (eqIdx === -1) continue;
      const name = pair.slice(0, eqIdx).trim();
      const value = pair.slice(eqIdx + 1).trim();
      if (!value) {
        cookies.delete(name);
      } else {
        cookies.set(name, decodeURIComponent(value));
      }
    }
  };

  const request = async (method, path, body = null, options = {}) => {
    const headers = { ...(options.headers || {}) };
    if (cookies.size > 0) {
      headers.Cookie = Array.from(cookies.entries())
        .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
        .join("; ");
    }

    if (
      ["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase()) &&
      !options.skipCsrf
    ) {
      const csrf = cookies.get("pressora_csrf");
      if (csrf && !headers["X-CSRF-Token"]) {
        headers["X-CSRF-Token"] = csrf;
      }
    }

    if (body !== null) {
      headers["Content-Type"] = "application/json";
    }

    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
    });

    updateCookies(response);
    const json = await response.json().catch(() => null);
    return { status: response.status, headers: response.headers, body: json };
  };

  return {
    cookies,
    request,
    initCsrf: () => request("GET", "/api/auth/csrf-token"),
  };
};

let server;
let baseUrl;

test.before(async () => {
  await mongoose.connect(TEST_MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([
    User.deleteMany({}),
    Organization.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    EditorialActivity.deleteMany({}),
  ]);
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await Promise.all([
    User.deleteMany({}),
    Organization.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    EditorialActivity.deleteMany({}),
  ]);
  await mongoose.disconnect();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Auth & RBAC end-to-end security suite", async (t) => {
  const journalistEmail = "journalist.test@pressora.org";
  const editorEmail = "editor.test@pressora.org";
  const adminEmail = "admin.test@pressora.org";
  const strongPassword = "Pressora!2026User";
  const updatedPassword = "Pressora!2026NewPwd";

  await t.test("Unauthorized requests to protected routes return 401", async () => {
    const anon = createClient(baseUrl);
    const meRes = await anon.request("GET", "/api/auth/me");
    assert.equal(meRes.status, 401);

    const usersRes = await anon.request("GET", "/api/users");
    assert.equal(usersRes.status, 401);
  });

  await t.test("CSRF protection blocks state-changing calls without token", async () => {
    const client = createClient(baseUrl);
    const res = await client.request(
      "POST",
      "/api/auth/register",
      {
        fullName: "Blocked User",
        email: "csrf@pressora.org",
        password: strongPassword,
        confirmPassword: strongPassword,
        acceptTerms: true,
      },
      { skipCsrf: true }
    );
    assert.equal(res.status, 403);
  });

  await t.test("Privilege escalation via public registration role field is rejected", async () => {
    const client = createClient(baseUrl);
    await client.initCsrf();
    const res = await client.request("POST", "/api/auth/register", {
      fullName: "Escalation Attempt",
      email: "escalate@pressora.org",
      password: strongPassword,
      confirmPassword: strongPassword,
      acceptTerms: true,
      role: "Admin",
    });
    assert.equal(res.status, 400);
  });

  await t.test("Successful registration assigns Journalist role and sets HttpOnly cookie", async () => {
    const client = createClient(baseUrl);
    await client.initCsrf();

    const res = await client.request("POST", "/api/auth/register", {
      fullName: "Jane Reporter",
      email: journalistEmail,
      password: strongPassword,
      confirmPassword: strongPassword,
      acceptTerms: true,
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.user.role, USER_ROLES.JOURNALIST);
    assert.equal(res.body.data.user.isEmailVerified, false);
    assert.equal(res.body.data.user.passwordHash, undefined);
    assert.ok(client.cookies.has("pressora_token"));

    const dbUser = await User.findOne({ email: journalistEmail }).select("+passwordHash");
    assert.ok(dbUser);
    assert.notEqual(dbUser.passwordHash, strongPassword);
    assert.ok(dbUser.passwordHash.startsWith("$2b$"));
  });

  await t.test("Duplicate email registration returns 409 Conflict", async () => {
    const client = createClient(baseUrl);
    await client.initCsrf();

    const res = await client.request("POST", "/api/auth/register", {
      fullName: "Duplicate Reporter",
      email: journalistEmail,
      password: strongPassword,
      confirmPassword: strongPassword,
      acceptTerms: true,
    });

    assert.equal(res.status, 409);
    assert.equal(res.body.success, false);
  });

  await t.test("Email verification verifies account via hashed token and clears token", async () => {
    const client = createClient(baseUrl);
    await client.initCsrf();

    const { rawToken, tokenHash } = generateOpaqueToken();
    await User.updateOne(
      { email: journalistEmail },
      {
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpires: new Date(Date.now() + 60_000),
      }
    );

    const res = await client.request("POST", `/api/auth/verify-email/${rawToken}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.user.isEmailVerified, true);

    const reused = await client.request("POST", `/api/auth/verify-email/${rawToken}`);
    assert.equal(reused.status, 400);
  });

  await t.test("Invalid email and invalid password return 401 without revealing existence", async () => {
    const client = createClient(baseUrl);
    await client.initCsrf();

    const badEmail = await client.request("POST", "/api/auth/login", {
      email: "nonexistent@pressora.org",
      password: strongPassword,
    });
    assert.equal(badEmail.status, 401);

    const badPass = await client.request("POST", "/api/auth/login", {
      email: journalistEmail,
      password: "WrongPassword!99",
    });
    assert.equal(badPass.status, 401);
    assert.equal(badEmail.body.message, badPass.body.message);
  });

  await t.test("Successful login, GET /api/auth/me, and Logout", async () => {
    const client = createClient(baseUrl);
    await client.initCsrf();

    const loginRes = await client.request("POST", "/api/auth/login", {
      email: journalistEmail,
      password: strongPassword,
      rememberMe: true,
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.data.user.email, journalistEmail);

    const meRes = await client.request("GET", "/api/auth/me");
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.user.role, "Journalist");

    const logoutRes = await client.request("POST", "/api/auth/logout");
    assert.equal(logoutRes.status, 200);

    const afterLogoutMe = await client.request("GET", "/api/auth/me");
    assert.equal(afterLogoutMe.status, 401);
  });

  await t.test("Logout increments tokenVersion, revokes Bearer JWTs for active user only, and supports anonymous logout with CSRF", async () => {
    const targetUser = await User.findOne({ email: journalistEmail });
    assert.ok(targetUser);
    const bystanderUser = await User.create({
      fullName: "Session Bystander",
      email: "bystander.logout@pressora.org",
      passwordHash: strongPassword,
      role: USER_ROLES.JOURNALIST,
      isEmailVerified: true,
    });

    const targetBearer = signAuthJwt(targetUser, false);
    const bystanderBearer = signAuthJwt(bystanderUser, false);

    // Bearer token authenticates before logout
    const preLogoutRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${targetBearer}` },
    });
    assert.equal(preLogoutRes.status, 200);

    // Missing CSRF on logout is rejected
    const noCsrfLogout = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${targetBearer}` },
    });
    assert.equal(noCsrfLogout.status, 403);

    // Bearer logout with CSRF revokes target user's Bearer JWT
    const logoutClient = createClient(baseUrl);
    await logoutClient.initCsrf();
    const bearerLogoutRes = await logoutClient.request(
      "POST",
      "/api/auth/logout",
      null,
      { headers: { Authorization: `Bearer ${targetBearer}` } }
    );
    assert.equal(bearerLogoutRes.status, 200);

    const postLogoutRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${targetBearer}` },
    });
    assert.equal(postLogoutRes.status, 401);

    // Unrelated user's Bearer JWT remains unaffected
    const bystanderAfter = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${bystanderBearer}` },
    });
    assert.equal(bystanderAfter.status, 200);

    // Anonymous logout with CSRF succeeds cleanly and clears cookie
    const anonLogoutClient = createClient(baseUrl);
    await anonLogoutClient.initCsrf();
    const anonLogoutRes = await anonLogoutClient.request("POST", "/api/auth/logout");
    assert.equal(anonLogoutRes.status, 200);
  });

  await t.test("Forgot password prevents enumeration; expired reset token fails; valid reset updates password and invalidates prior sessions", async () => {
    const activeSessionClient = createClient(baseUrl);
    await activeSessionClient.initCsrf();
    await activeSessionClient.request("POST", "/api/auth/login", {
      email: journalistEmail,
      password: strongPassword,
    });
    assert.equal((await activeSessionClient.request("GET", "/api/auth/me")).status, 200);

    const recoveryClient = createClient(baseUrl);
    await recoveryClient.initCsrf();

    const unknownForgot = await recoveryClient.request("POST", "/api/auth/forgot-password", {
      email: "nobody@pressora.org",
    });
    const knownForgot = await recoveryClient.request("POST", "/api/auth/forgot-password", {
      email: journalistEmail,
    });
    assert.equal(unknownForgot.status, 503);
    assert.equal(knownForgot.status, 503);
    assert.equal(unknownForgot.body.message, knownForgot.body.message);
    assert.match(knownForgot.body.message, /unavailable/i);

    // Expired reset token test
    const expiredPair = generateOpaqueToken();
    await User.updateOne(
      { email: journalistEmail },
      {
        passwordResetTokenHash: expiredPair.tokenHash,
        passwordResetExpires: new Date(Date.now() - 10_000),
      }
    );
    const expiredRes = await recoveryClient.request(
      "POST",
      `/api/auth/reset-password/${expiredPair.rawToken}`,
      { password: updatedPassword, confirmPassword: updatedPassword }
    );
    assert.equal(expiredRes.status, 400);

    // Valid reset token test
    const validPair = generateOpaqueToken();
    await User.updateOne(
      { email: journalistEmail },
      {
        passwordResetTokenHash: validPair.tokenHash,
        passwordResetExpires: new Date(Date.now() + 60_000),
      }
    );
    const resetRes = await recoveryClient.request(
      "POST",
      `/api/auth/reset-password/${validPair.rawToken}`,
      { password: updatedPassword, confirmPassword: updatedPassword }
    );
    assert.equal(resetRes.status, 200);

    // Single-use token invalidated
    const reuseRes = await recoveryClient.request(
      "POST",
      `/api/auth/reset-password/${validPair.rawToken}`,
      { password: updatedPassword, confirmPassword: updatedPassword }
    );
    assert.equal(reuseRes.status, 400);

    // Prior session cookie invalidated via tokenVersion bump
    const staleMe = await activeSessionClient.request("GET", "/api/auth/me");
    assert.equal(staleMe.status, 401);

    // New password works
    const newLogin = await recoveryClient.request("POST", "/api/auth/login", {
      email: journalistEmail,
      password: updatedPassword,
    });
    assert.equal(newLogin.status, 200);
  });

  await t.test("Role-Based Access Control across Journalist, Editor, and Admin", async () => {
    const journalistUser = await User.findOne({ email: journalistEmail });
    assert.ok(journalistUser);

    const editorUser = await User.create({
      fullName: "Desk Editor",
      email: editorEmail,
      passwordHash: strongPassword,
      role: USER_ROLES.EDITOR,
      isEmailVerified: true,
    });
    const adminUser = await User.create({
      fullName: "Chief Admin",
      email: adminEmail,
      passwordHash: strongPassword,
      role: USER_ROLES.ADMIN,
      isEmailVerified: true,
    });

    const rbacOrg = await Organization.create({
      name: "Auth RBAC Test Newsroom",
      slug: "auth-rbac-test-newsroom",
      owner: adminUser._id,
    });
    await OrganizationMembership.create([
      {
        user: adminUser._id,
        organization: rbacOrg._id,
        role: USER_ROLES.ADMIN,
        status: MEMBERSHIP_STATUSES.ACTIVE,
        invitedBy: adminUser._id,
      },
      {
        user: editorUser._id,
        organization: rbacOrg._id,
        role: USER_ROLES.EDITOR,
        status: MEMBERSHIP_STATUSES.ACTIVE,
        invitedBy: adminUser._id,
      },
      {
        user: journalistUser._id,
        organization: rbacOrg._id,
        role: USER_ROLES.JOURNALIST,
        status: MEMBERSHIP_STATUSES.ACTIVE,
        invitedBy: adminUser._id,
      },
    ]);

    const journalistClient = createClient(baseUrl);
    await journalistClient.initCsrf();
    await journalistClient.request("POST", "/api/auth/login", {
      email: journalistEmail,
      password: updatedPassword,
    });
    assert.equal(
      (await journalistClient.request("GET", "/api/users/journalist-workspace")).status,
      200
    );
    assert.equal(
      (await journalistClient.request("GET", "/api/users/editorial-desk")).status,
      403
    );
    assert.equal((await journalistClient.request("GET", "/api/users")).status, 403);

    const editorClient = createClient(baseUrl);
    await editorClient.initCsrf();
    await editorClient.request("POST", "/api/auth/login", {
      email: editorEmail,
      password: strongPassword,
    });
    assert.equal(
      (await editorClient.request("GET", "/api/users/editorial-desk")).status,
      200
    );
    assert.equal((await editorClient.request("GET", "/api/users")).status, 403);

    const adminClient = createClient(baseUrl);
    await adminClient.initCsrf();
    await adminClient.request("POST", "/api/auth/login", {
      email: adminEmail,
      password: strongPassword,
    });
    const listRes = await adminClient.request("GET", "/api/users");
    assert.equal(listRes.status, 200);
    assert.ok(listRes.body.data.count >= 3);

    const targetJournalist = listRes.body.data.users.find(
      (u) => u.email === journalistEmail
    );
    const promoteRes = await adminClient.request(
      "PATCH",
      `/api/users/${targetJournalist.id}/role`,
      { role: USER_ROLES.EDITOR }
    );
    assert.equal(promoteRes.status, 200);
    assert.equal(promoteRes.body.data.user.role, USER_ROLES.EDITOR);
    assert.equal(promoteRes.body.data.user.organizationRole, USER_ROLES.EDITOR);

    // Ensure global User.role was NOT mutated cross-tenant
    const refreshedJournalist = await User.findById(targetJournalist.id);
    assert.equal(refreshedJournalist.role, USER_ROLES.JOURNALIST);

    // Organization-promoted Editor CAN now access /api/users/editorial-desk via active membership role
    const promotedDeskRes = await journalistClient.request(
      "GET",
      "/api/users/editorial-desk"
    );
    assert.equal(promotedDeskRes.status, 200);
    assert.equal(promotedDeskRes.body.data.role, USER_ROLES.EDITOR);
    assert.equal(
      promotedDeskRes.body.data.organizationId,
      rbacOrg._id.toString()
    );

    // Organization-promoted Admin CAN also access both workspace endpoints
    const promoteToAdminRes = await adminClient.request(
      "PATCH",
      `/api/users/${targetJournalist.id}/role`,
      { role: USER_ROLES.ADMIN }
    );
    assert.equal(promoteToAdminRes.status, 200);
    const promotedAdminDesk = await journalistClient.request(
      "GET",
      "/api/users/editorial-desk"
    );
    assert.equal(promotedAdminDesk.status, 200);
    assert.equal(promotedAdminDesk.body.data.role, USER_ROLES.ADMIN);

    // User with global Admin role but NO active organization membership is denied (400 / 403)
    await User.create({
      fullName: "No Org Global Admin",
      email: "noorg.admin@pressora.org",
      passwordHash: strongPassword,
      role: USER_ROLES.ADMIN,
      isEmailVerified: true,
    });
    const noOrgClient = createClient(baseUrl);
    await noOrgClient.initCsrf();
    const noOrgLogin = await noOrgClient.request("POST", "/api/auth/login", {
      email: "noorg.admin@pressora.org",
      password: strongPassword,
    });
    assert.equal(noOrgLogin.status, 200);

    assert.equal(
      (await noOrgClient.request("GET", "/api/users/journalist-workspace")).status,
      400
    );
    assert.equal(
      (await noOrgClient.request("GET", "/api/users/editorial-desk")).status,
      400
    );
    assert.equal(
      (
        await noOrgClient.request("GET", "/api/users/editorial-desk", null, {
          headers: { "X-Organization-Id": rbacOrg._id.toString() },
        })
      ).status,
      403
    );
  });

  await t.test("Login rate limiting triggers 429 after repeated failed attempts", async () => {
    const client = createClient(baseUrl);
    await client.initCsrf();

    let hitRateLimit = false;
    for (let i = 0; i < 7; i += 1) {
      const res = await client.request("POST", "/api/auth/login", {
        email: adminEmail,
        password: "WrongPassword!123",
      });
      if (res.status === 429) {
        hitRateLimit = true;
        break;
      }
    }
    assert.equal(hitRateLimit, true);
  });
});
