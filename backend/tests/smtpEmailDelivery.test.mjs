import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import User, { USER_ROLES } from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership from "../src/models/OrganizationMembership.js";
import OrganizationInvitation from "../src/models/OrganizationInvitation.js";
import EditorialActivity from "../src/models/EditorialActivity.js";
import {
  EMAIL_DELIVERY_STATUSES,
  setEmailRuntimeConfigForTesting,
  setEmailTransportForTesting,
} from "../src/services/emailService.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_smtp_delivery_test";

const CONFIGURED_SMTP_ENV = {
  isProduction: true,
  frontendUrl: "https://pressora.example.test",
  smtp: {
    host: "smtp.example.test",
    port: 587,
    secure: false,
    user: "mailer@example.test",
    password: "super-secret-smtp-password",
    from: "noreply@example.test",
  },
};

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

test.afterEach(() => {
  setEmailTransportForTesting(null);
  setEmailRuntimeConfigForTesting(null);
});

test.after(async () => {
  await clearAll();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
});

test("SMTP Delivery Reliability across Auth & Invitation Flows", async (t) => {
  const strongPassword = "Pressora!2026User";
  const adminEmail = "smtp-admin@pressora.org";
  const unverifiedEmail = "smtp-user@pressora.org";

  const adminClient = createClient(baseUrl);
  await adminClient.initCsrf();
  const adminReg = await adminClient.request("POST", "/api/auth/register", {
    fullName: "SMTP Admin",
    email: adminEmail,
    password: strongPassword,
    confirmPassword: strongPassword,
    acceptTerms: true,
  });
  assert.equal(adminReg.status, 201);
  assert.equal(
    adminReg.body.data.emailDeliveryStatus,
    EMAIL_DELIVERY_STATUSES.SMTP_NOT_CONFIGURED
  );
  assert.equal(adminReg.body.data.verificationEmailSent, false);

  const orgRes = await adminClient.request("POST", "/api/organizations", {
    name: "SMTP Test Newsroom",
  });
  assert.equal(orgRes.status, 201);
  const org = orgRes.body.data.organization;

  await t.test("1. Unconfigured SMTP reports SMTP_NOT_CONFIGURED cleanly and protects account enumeration", async () => {
    setEmailRuntimeConfigForTesting({
      isProduction: false,
      smtp: { host: "", user: "", password: "", from: "" },
    });

    const anon = createClient(baseUrl);
    await anon.initCsrf();

    const forgotUnknown = await anon.request("POST", "/api/auth/forgot-password", {
      email: "missing@pressora.org",
    });
    const forgotKnown = await anon.request("POST", "/api/auth/forgot-password", {
      email: adminEmail,
    });
    assert.equal(forgotUnknown.status, 200);
    assert.equal(forgotKnown.status, 200);
    assert.equal(forgotUnknown.body.message, forgotKnown.body.message);
    assert.equal(
      forgotKnown.body.data.emailDeliveryStatus,
      EMAIL_DELIVERY_STATUSES.SMTP_NOT_CONFIGURED
    );
    assert.doesNotMatch(forgotKnown.body.message, /instructions have been sent/i);

    const resendUnknown = await anon.request("POST", "/api/auth/resend-verification", {
      email: "missing@pressora.org",
    });
    const resendKnown = await anon.request("POST", "/api/auth/resend-verification", {
      email: adminEmail,
    });
    assert.equal(resendUnknown.status, 200);
    assert.equal(resendKnown.status, 200);
    assert.equal(resendUnknown.body.message, resendKnown.body.message);
    assert.equal(
      resendKnown.body.data.emailDeliveryStatus,
      EMAIL_DELIVERY_STATUSES.SMTP_NOT_CONFIGURED
    );

    // Production without SMTP fails cleanly with 503 and identical non-enumerating responses
    setEmailRuntimeConfigForTesting({
      isProduction: true,
      smtp: { host: "", user: "", password: "", from: "" },
    });
    const prodForgotUnknown = await anon.request("POST", "/api/auth/forgot-password", {
      email: "missing@pressora.org",
    });
    const prodForgotKnown = await anon.request("POST", "/api/auth/forgot-password", {
      email: adminEmail,
    });
    assert.equal(prodForgotUnknown.status, 503);
    assert.equal(prodForgotKnown.status, 503);
    assert.equal(prodForgotUnknown.body.message, prodForgotKnown.body.message);

    const prodResend = await anon.request("POST", "/api/auth/resend-verification", {
      email: adminEmail,
    });
    assert.equal(prodResend.status, 503);

    // Invitation without SMTP returns accurate SMTP_NOT_CONFIGURED status + safe recovery info (zero raw token)
    const invRes = await adminClient.request(
      "POST",
      `/api/organizations/${org.id}/invitations`,
      { email: "invite-unconfigured@pressora.org", fullName: "Unconf User", role: USER_ROLES.EDITOR }
    );
    assert.equal(invRes.status, 201);
    assert.equal(invRes.body.data.emailDelivered, false);
    assert.equal(
      invRes.body.data.emailDeliveryStatus,
      EMAIL_DELIVERY_STATUSES.SMTP_NOT_CONFIGURED
    );
    assert.equal(invRes.body.data.deliveryInfo.canResend, true);
    assert.match(invRes.body.data.deliveryInfo.recoveryAction, /Configure SMTP/i);
    assert.equal(invRes.body.data.invitation.tokenHash, undefined);
    assert.equal(invRes.body.data.rawToken, undefined);
  });

  await t.test("2. Successful SMTP delivery returns EMAIL_SENT and preserves enumeration protection", async () => {
    const sentMessages = [];
    setEmailRuntimeConfigForTesting(CONFIGURED_SMTP_ENV);
    setEmailTransportForTesting(async (mail) => {
      sentMessages.push(mail);
      return { messageId: `msg-${sentMessages.length}` };
    });

    const userClient = createClient(baseUrl);
    await userClient.initCsrf();
    const regRes = await userClient.request("POST", "/api/auth/register", {
      fullName: "Verified Flow User",
      email: unverifiedEmail,
      password: strongPassword,
      confirmPassword: strongPassword,
      acceptTerms: true,
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.body.data.verificationEmailSent, true);
    assert.equal(regRes.body.data.emailDeliveryStatus, EMAIL_DELIVERY_STATUSES.EMAIL_SENT);
    assert.equal(sentMessages.length, 1);

    const unknownForgot = await userClient.request("POST", "/api/auth/forgot-password", {
      email: "nobody@pressora.org",
    });
    const knownForgot = await userClient.request("POST", "/api/auth/forgot-password", {
      email: unverifiedEmail,
    });
    assert.equal(unknownForgot.status, 200);
    assert.equal(knownForgot.status, 200);
    assert.equal(unknownForgot.body.message, knownForgot.body.message);
    assert.equal(sentMessages.length, 2);

    const resendUnknown = await userClient.request("POST", "/api/auth/resend-verification", {
      email: "nobody@pressora.org",
    });
    const resendKnown = await userClient.request("POST", "/api/auth/resend-verification", {
      email: unverifiedEmail,
    });
    assert.equal(resendUnknown.status, 200);
    assert.equal(resendKnown.status, 200);
    assert.equal(resendUnknown.body.message, resendKnown.body.message);
    assert.equal(sentMessages.length, 3);

    const invRes = await adminClient.request(
      "POST",
      `/api/organizations/${org.id}/invitations`,
      { email: "invite-sent@pressora.org", fullName: "Sent User", role: USER_ROLES.JOURNALIST }
    );
    assert.equal(invRes.status, 201);
    assert.equal(invRes.body.data.emailDelivered, true);
    assert.equal(invRes.body.data.emailDeliveryStatus, EMAIL_DELIVERY_STATUSES.EMAIL_SENT);
    assert.equal(invRes.body.data.deliveryInfo.canResend, false);
    assert.equal(invRes.body.data.deliveryInfo.recoveryAction, null);
    assert.equal(sentMessages.length, 4);
  });

  await t.test("3. SMTP transport/auth failure returns SMTP_SEND_FAILED cleanly without leaking secrets", async () => {
    setEmailRuntimeConfigForTesting(CONFIGURED_SMTP_ENV);
    setEmailTransportForTesting(async () => {
      const err = new Error(
        "Invalid login: 535 Authentication failed for smtp://mailer:super-secret-smtp-password@smtp.example.test"
      );
      err.code = "EAUTH";
      throw err;
    });

    const failClient = createClient(baseUrl);
    await failClient.initCsrf();
    const failReg = await failClient.request("POST", "/api/auth/register", {
      fullName: "Fail Mail User",
      email: "smtp-fail-user@pressora.org",
      password: strongPassword,
      confirmPassword: strongPassword,
      acceptTerms: true,
    });
    assert.equal(failReg.status, 201);
    assert.equal(failReg.body.data.verificationEmailSent, false);
    assert.equal(
      failReg.body.data.emailDeliveryStatus,
      EMAIL_DELIVERY_STATUSES.SMTP_SEND_FAILED
    );
    assert.doesNotMatch(failReg.body.message, /SMTP is not configured/i);
    assert.doesNotMatch(JSON.stringify(failReg.body), /super-secret-smtp-password/);

    // Forgot password failure returns 503, leaves new user reset token null (no phantom token), and never leaks credentials
    const failForgotNewUser = await failClient.request("POST", "/api/auth/forgot-password", {
      email: "smtp-fail-user@pressora.org",
    });
    assert.equal(failForgotNewUser.status, 503);
    assert.doesNotMatch(failForgotNewUser.body.message, /have been sent/i);
    assert.doesNotMatch(JSON.stringify(failForgotNewUser.body), /super-secret-smtp-password|EAUTH/);

    const failUserAfterForgot = await User.findOne({ email: "smtp-fail-user@pressora.org" }).select(
      "+passwordResetTokenHash +emailVerificationTokenHash"
    );
    assert.equal(failUserAfterForgot.passwordResetTokenHash, null);
    const prevVerificationHash = failUserAfterForgot.emailVerificationTokenHash;

    // Existing valid reset token on unverifiedEmail is preserved on failed retry
    const userBeforeRetry = await User.findOne({ email: unverifiedEmail }).select("+passwordResetTokenHash");
    const failRetryForgot = await failClient.request("POST", "/api/auth/forgot-password", {
      email: unverifiedEmail,
    });
    assert.equal(failRetryForgot.status, 503);
    const userAfterRetry = await User.findOne({ email: unverifiedEmail }).select("+passwordResetTokenHash");
    assert.equal(userAfterRetry.passwordResetTokenHash, userBeforeRetry.passwordResetTokenHash);

    // Resend verification failure returns 503 and preserves prior verification token hash
    const failResend = await failClient.request("POST", "/api/auth/resend-verification", {
      email: "smtp-fail-user@pressora.org",
    });
    assert.equal(failResend.status, 503);
    assert.doesNotMatch(failResend.body.message, /link has been sent/i);
    assert.doesNotMatch(JSON.stringify(failResend.body), /super-secret-smtp-password|EAUTH/);

    const userAfterFailedResend = await User.findOne({ email: "smtp-fail-user@pressora.org" }).select(
      "+emailVerificationTokenHash"
    );
    assert.equal(userAfterFailedResend.emailVerificationTokenHash, prevVerificationHash);

    // Invitation create & resend report SMTP_SEND_FAILED accurately without exposing token or password
    const failInv = await adminClient.request(
      "POST",
      `/api/organizations/${org.id}/invitations`,
      { email: "invite-failed@pressora.org", fullName: "Fail Invite", role: USER_ROLES.EDITOR }
    );
    assert.equal(failInv.status, 201);
    assert.equal(failInv.body.data.emailDelivered, false);
    assert.equal(
      failInv.body.data.emailDeliveryStatus,
      EMAIL_DELIVERY_STATUSES.SMTP_SEND_FAILED
    );
    assert.match(failInv.body.message, /email delivery failed/i);
    assert.doesNotMatch(failInv.body.message, /SMTP is not configured/i);
    assert.equal(failInv.body.data.deliveryInfo.canResend, true);
    assert.match(failInv.body.data.deliveryInfo.recoveryAction, /delivery failed/i);
    assert.equal(failInv.body.data.invitation.tokenHash, undefined);
    assert.doesNotMatch(JSON.stringify(failInv.body), /super-secret-smtp-password/);

    const failResendInv = await adminClient.request(
      "POST",
      `/api/organizations/${org.id}/invitations/${failInv.body.data.invitation.id}/resend`
    );
    assert.equal(failResendInv.status, 200);
    assert.equal(failResendInv.body.data.emailDelivered, false);
    assert.equal(
      failResendInv.body.data.emailDeliveryStatus,
      EMAIL_DELIVERY_STATUSES.SMTP_SEND_FAILED
    );
    assert.match(failResendInv.body.message, /email delivery failed/i);
  });
});
