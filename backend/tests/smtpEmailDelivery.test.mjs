import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import User, { USER_ROLES } from "../src/models/User.js";
import { ORG_ROLE_KEYS } from "../src/config/roles.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership from "../src/models/OrganizationMembership.js";
import OrganizationInvitation from "../src/models/OrganizationInvitation.js";
import EditorialActivity from "../src/models/EditorialActivity.js";
import PlatformSuperAdmin from "../src/models/PlatformSuperAdmin.js";
import { grantPlatformSuperAdmin } from "../src/services/platformSuperAdminService.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_no_smtp_regression_test";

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

    if (["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase())) {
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
    return { status: response.status, body: json };
  };

  return {
    cookies,
    request,
    initCsrf: () => request("GET", "/api/auth/csrf-token"),
  };
};

const clearAll = async () => {
  await Promise.all([
    User.deleteMany({}),
    Organization.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    OrganizationInvitation.deleteMany({}),
    EditorialActivity.deleteMany({}),
    PlatformSuperAdmin.deleteMany({}),
  ]);
};

let server;
let baseUrl;

test.before(async () => {
  await mongoose.connect(TEST_MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await clearAll();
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
  await clearAll();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
});

test("SMTP-free authentication, dashboard access, unavailable email flows, and Super Admin guard", async (t) => {
  const strongPassword = "Pressora!2026User";
  const adminEmail = "nosmtp-admin@pressora.org";
  const directUserEmail = "nosmtp-member@pressora.org";

  const adminClient = createClient(baseUrl);
  await adminClient.initCsrf();

  const regRes = await adminClient.request("POST", "/api/auth/register", {
    fullName: "No SMTP Admin",
    email: adminEmail,
    password: strongPassword,
    confirmPassword: strongPassword,
    acceptTerms: true,
  });
  assert.equal(regRes.status, 201);
  assert.equal(regRes.body.data.user.isEmailVerified, false);
  assert.equal(regRes.body.data.emailDeliveryStatus, undefined);
  assert.doesNotMatch(regRes.body.message, /verification email/i);
  assert.ok(adminClient.cookies.has("pressora_token"));

  const orgRes = await adminClient.request("POST", "/api/organizations", {
    name: "SMTP Free Newsroom",
  });
  assert.equal(orgRes.status, 201);
  const org = orgRes.body.data.organization;

  await t.test("1. Direct password login and dashboard access work without email verification", async () => {
    const freshClient = createClient(baseUrl);
    await freshClient.initCsrf();
    const loginRes = await freshClient.request("POST", "/api/auth/login", {
      email: adminEmail,
      password: strongPassword,
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.data.user.isEmailVerified, false);

    const dashRes = await freshClient.request(
      "GET",
      `/api/dashboard/overview?organizationId=${org.id}`
    );
    assert.equal(dashRes.status, 200);
    assert.equal(dashRes.body.data.hasOrganization, true);
  });

  await t.test("2. Email-dependent auth endpoints explicitly return 503 unavailable without leaking existence or creating tokens", async () => {
    const anon = createClient(baseUrl);
    await anon.initCsrf();

    const forgotUnknown = await anon.request("POST", "/api/auth/forgot-password", {
      email: "missing@pressora.org",
    });
    const forgotKnown = await anon.request("POST", "/api/auth/forgot-password", {
      email: adminEmail,
    });
    assert.equal(forgotUnknown.status, 503);
    assert.equal(forgotKnown.status, 503);
    assert.equal(forgotUnknown.body.message, forgotKnown.body.message);
    assert.match(forgotKnown.body.message, /unavailable/i);

    const dbUserAfterForgot = await User.findOne({ email: adminEmail }).select(
      "+passwordResetTokenHash +emailVerificationTokenHash"
    );
    assert.equal(dbUserAfterForgot.passwordResetTokenHash, null);
    assert.equal(dbUserAfterForgot.emailVerificationTokenHash, null);
    assert.equal(dbUserAfterForgot.isEmailVerified, false);

    const resendUnknown = await anon.request("POST", "/api/auth/resend-verification", {
      email: "missing@pressora.org",
    });
    const resendKnown = await anon.request("POST", "/api/auth/resend-verification", {
      email: adminEmail,
    });
    assert.equal(resendUnknown.status, 503);
    assert.equal(resendKnown.status, 503);
    assert.equal(resendUnknown.body.message, resendKnown.body.message);
    assert.match(resendKnown.body.message, /unavailable/i);

    const dbUserAfterResend = await User.findOne({ email: adminEmail });
    assert.equal(dbUserAfterResend.isEmailVerified, false);
  });

  await t.test("3. Invitations report email delivery unavailable and Add Existing User works cleanly", async () => {
    const invRes = await adminClient.request(
      "POST",
      `/api/organizations/${org.id}/invitations`,
      {
        email: "invite-disabled@pressora.org",
        fullName: "Pending User",
        role: USER_ROLES.EDITOR,
      }
    );
    assert.equal(invRes.status, 201);
    assert.equal(invRes.body.data.emailDelivered, false);
    assert.equal(invRes.body.data.emailDeliveryStatus, "EMAIL_DELIVERY_UNAVAILABLE");
    assert.equal(invRes.body.data.deliveryInfo.canResend, false);
    assert.match(invRes.body.data.deliveryInfo.recoveryAction, /Add Existing User/i);
    assert.equal(invRes.body.data.invitation.tokenHash, undefined);
    assert.equal(invRes.body.data.rawToken, undefined);

    const resendInvRes = await adminClient.request(
      "POST",
      `/api/organizations/${org.id}/invitations/${invRes.body.data.invitation.id}/resend`
    );
    assert.equal(resendInvRes.status, 200);
    assert.equal(resendInvRes.body.data.emailDelivered, false);
    assert.equal(
      resendInvRes.body.data.emailDeliveryStatus,
      "EMAIL_DELIVERY_UNAVAILABLE"
    );
    assert.equal(resendInvRes.body.data.deliveryInfo.canResend, false);

    // Registered user can be added directly without any invitation email
    const memberClient = createClient(baseUrl);
    await memberClient.initCsrf();
    const memberReg = await memberClient.request("POST", "/api/auth/register", {
      fullName: "Direct Member",
      email: directUserEmail,
      password: strongPassword,
      confirmPassword: strongPassword,
      acceptTerms: true,
    });
    assert.equal(memberReg.status, 201);

    const addMemberRes = await adminClient.request(
      "POST",
      `/api/organizations/${org.id}/members`,
      { email: directUserEmail, role: ORG_ROLE_KEYS.REPORTER }
    );
    assert.equal(addMemberRes.status, 201);
    assert.equal(addMemberRes.body.data.member.role, ORG_ROLE_KEYS.REPORTER);
  });

  await t.test("4. Contact endpoint accepts enquiry cleanly without SMTP", async () => {
    const contactRes = await adminClient.request("POST", "/api/v1/contact", {
      enquiryType: "general",
      fullName: "Contact Checker",
      email: "contact-check@pressora.org",
      subject: "No SMTP enquiry",
      message: "Confirming contact endpoint operates cleanly without SMTP.",
    });
    assert.equal(contactRes.status, 200);
    assert.equal(contactRes.body.data.accepted, true);
    assert.equal(
      contactRes.body.data.emailDeliveryStatus,
      "EMAIL_DELIVERY_UNAVAILABLE"
    );
  });

  await t.test("5. Platform Super Admin elevation still strictly requires verified email", async () => {
    await assert.rejects(
      () =>
        grantPlatformSuperAdmin({
          email: adminEmail,
          actorId: new mongoose.Types.ObjectId(),
        }),
      (err) => err?.statusCode === 404
    );
  });
});
