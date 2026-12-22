import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import User, { USER_ROLES } from "../src/models/User.js";
import { ORG_ROLE_KEYS } from "../src/config/roles.js";
import AudienceAccount from "../src/models/AudienceAccount.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../src/models/OrganizationMembership.js";
import { signAuthJwt } from "../src/services/tokenService.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_change_password_test";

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

const clearCollections = async () => {
  await Promise.all([
    User.deleteMany({}),
    AudienceAccount.deleteMany({}),
    Organization.deleteMany({}),
    OrganizationMembership.deleteMany({}),
  ]);
};

test.before(async () => {
  await mongoose.connect(TEST_MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await clearCollections();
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
  if (mongoose.connection.readyState === 1) {
    await clearCollections();
  }
  await mongoose.disconnect();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Authenticated change-password endpoints for Staff and Audience accounts", async (t) => {
  const initialPassword = "OldPassword!2026";
  const newPassword = "Pressora@12345";
  const chiefEmail = "chief.changepwd@pressora.test";
  const bystanderEmail = "bystander.changepwd@pressora.test";
  const readerEmail = "reader.changepwd@pressora.test";
  const participantEmail = "participant.changepwd@pressora.test";

  const chiefUser = await User.create({
    fullName: "Chief Editor Test",
    email: chiefEmail,
    passwordHash: initialPassword,
    role: USER_ROLES.EDITOR,
    isEmailVerified: true,
    isActive: true,
  });

  const bystanderUser = await User.create({
    fullName: "Bystander Staff Test",
    email: bystanderEmail,
    passwordHash: initialPassword,
    role: USER_ROLES.JOURNALIST,
    isEmailVerified: false,
    isActive: true,
  });

  const org = await Organization.create({
    name: "Change Password Org",
    slug: "change-password-org",
    owner: chiefUser._id,
  });

  await OrganizationMembership.create({
    user: chiefUser._id,
    organization: org._id,
    role: ORG_ROLE_KEYS.CHIEF_EDITOR,
    status: MEMBERSHIP_STATUSES.ACTIVE,
    invitedBy: chiefUser._id,
  });

  await AudienceAccount.create([
    {
      fullName: "Reader ChangePwd",
      email: readerEmail,
      passwordHash: initialPassword,
      accountType: "Reader",
      preferences: { language: "English", region: "Gujarat", categories: ["Tech"] },
    },
    {
      fullName: "Participant ChangePwd",
      email: participantEmail,
      passwordHash: initialPassword,
      accountType: "Participant",
      preferences: { language: "Hindi", region: "Delhi", categories: ["Local"] },
    },
  ]);

  await t.test("Staff change-password enforces CSRF, auth, validation, and current password", async () => {
    const anon = createClient(baseUrl);
    const noCsrf = await anon.request(
      "POST",
      "/api/auth/change-password",
      {
        currentPassword: initialPassword,
        newPassword,
        confirmPassword: newPassword,
      },
      { skipCsrf: true }
    );
    assert.equal(noCsrf.status, 403);

    await anon.initCsrf();
    const unauth = await anon.request("POST", "/api/auth/change-password", {
      currentPassword: initialPassword,
      newPassword,
      confirmPassword: newPassword,
    });
    assert.equal(unauth.status, 401);

    const staff = createClient(baseUrl);
    await staff.initCsrf();
    const login = await staff.request("POST", "/api/auth/login", {
      email: chiefEmail,
      password: initialPassword,
    });
    assert.equal(login.status, 200);

    const weakPwd = await staff.request("POST", "/api/auth/change-password", {
      currentPassword: initialPassword,
      newPassword: "weak",
      confirmPassword: "weak",
    });
    assert.equal(weakPwd.status, 400);

    const mismatch = await staff.request("POST", "/api/auth/change-password", {
      currentPassword: initialPassword,
      newPassword,
      confirmPassword: "Different!Password1",
    });
    assert.equal(mismatch.status, 400);

    const reused = await staff.request("POST", "/api/auth/change-password", {
      currentPassword: initialPassword,
      newPassword: initialPassword,
      confirmPassword: initialPassword,
    });
    assert.equal(reused.status, 400);

    const wrongCurrent = await staff.request("POST", "/api/auth/change-password", {
      currentPassword: "WrongCurrent!99",
      newPassword,
      confirmPassword: newPassword,
    });
    assert.equal(wrongCurrent.status, 401);

    const audienceDeniedOnStaff = await staff.request("POST", "/api/audience/change-password", {
      currentPassword: initialPassword,
      newPassword,
      confirmPassword: newPassword,
    });
    assert.equal(audienceDeniedOnStaff.status, 401);
  });

  await t.test("Staff change-password hashes with bcrypt 12 rounds, bumps tokenVersion, revokes sessions, and preserves memberships", async () => {
    const sessionOne = createClient(baseUrl);
    const sessionTwo = createClient(baseUrl);
    await sessionOne.initCsrf();
    await sessionTwo.initCsrf();

    assert.equal(
      (
        await sessionOne.request("POST", "/api/auth/login", {
          email: chiefEmail,
          password: initialPassword,
        })
      ).status,
      200
    );
    assert.equal(
      (
        await sessionTwo.request("POST", "/api/auth/login", {
          email: chiefEmail,
          password: initialPassword,
        })
      ).status,
      200
    );

    const refreshedChief = await User.findById(chiefUser._id);
    const initialTokenVersion = refreshedChief.tokenVersion;
    const staleBearer = signAuthJwt(refreshedChief, false);
    const bystanderBearer = signAuthJwt(bystanderUser, false);

    const res = await sessionOne.request("POST", "/api/auth/change-password", {
      currentPassword: initialPassword,
      newPassword,
      confirmPassword: newPassword,
    });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(sessionOne.cookies.has("pressora_token"), false);

    const updatedDbUser = await User.findById(chiefUser._id).select("+passwordHash");
    assert.ok(updatedDbUser.passwordHash.startsWith("$2b$12$"));
    assert.equal(await updatedDbUser.comparePassword(newPassword), true);
    assert.equal(await updatedDbUser.comparePassword(initialPassword), false);
    assert.equal(updatedDbUser.tokenVersion, initialTokenVersion + 1);
    assert.ok(updatedDbUser.passwordChangedAt instanceof Date);
    assert.equal(updatedDbUser.role, USER_ROLES.EDITOR);
    assert.equal(updatedDbUser.isEmailVerified, true);
    assert.equal(updatedDbUser.isActive, true);

    const membership = await OrganizationMembership.findOne({
      user: chiefUser._id,
      organization: org._id,
    });
    assert.equal(membership.role, ORG_ROLE_KEYS.CHIEF_EDITOR);
    assert.equal(membership.status, MEMBERSHIP_STATUSES.ACTIVE);

    // Both old session cookie and Bearer token are revoked
    assert.equal((await sessionOne.request("GET", "/api/auth/me")).status, 401);
    assert.equal((await sessionTwo.request("GET", "/api/auth/me")).status, 401);
    const staleBearerRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${staleBearer}` },
    });
    assert.equal(staleBearerRes.status, 401);

    // Bystander account and session remain unaffected
    const bystanderRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${bystanderBearer}` },
    });
    assert.equal(bystanderRes.status, 200);
    const bystanderDb = await User.findById(bystanderUser._id).select("+passwordHash");
    assert.equal(await bystanderDb.comparePassword(initialPassword), true);

    // Old password login fails, new password succeeds
    const oldLogin = await sessionOne.request("POST", "/api/auth/login", {
      email: chiefEmail,
      password: initialPassword,
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await sessionOne.request("POST", "/api/auth/login", {
      email: chiefEmail,
      password: newPassword,
    });
    assert.equal(newLogin.status, 200);
    assert.equal((await sessionOne.request("GET", "/api/auth/me")).status, 200);
  });

  await t.test("Audience change-password works for Reader and Participant, revokes sessions, and enforces 10+ char complexity", async () => {
    for (const { email, accountType } of [
      { email: readerEmail, accountType: "Reader" },
      { email: participantEmail, accountType: "Participant" },
    ]) {
      const client = createClient(baseUrl);
      const secondaryClient = createClient(baseUrl);
      await client.initCsrf();
      await secondaryClient.initCsrf();

      const noAuth = await client.request("POST", "/api/audience/change-password", {
        currentPassword: initialPassword,
        newPassword,
        confirmPassword: newPassword,
      });
      assert.equal(noAuth.status, 401);

      assert.equal(
        (
          await client.request("POST", "/api/audience/login", {
            email,
            password: initialPassword,
            accountType,
          })
        ).status,
        200
      );
      assert.equal(
        (
          await secondaryClient.request("POST", "/api/audience/login", {
            email,
            password: initialPassword,
            accountType,
          })
        ).status,
        200
      );

      // Audience token rejected on staff endpoint
      assert.equal(
        (
          await client.request("POST", "/api/auth/change-password", {
            currentPassword: initialPassword,
            newPassword,
            confirmPassword: newPassword,
          })
        ).status,
        401
      );

      // Missing CSRF rejected
      assert.equal(
        (
          await client.request(
            "POST",
            "/api/audience/change-password",
            {
              currentPassword: initialPassword,
              newPassword,
              confirmPassword: newPassword,
            },
            { skipCsrf: true }
          )
        ).status,
        403
      );

      // Too short (<10 chars) rejected even though >=8
      assert.equal(
        (
          await client.request("POST", "/api/audience/change-password", {
            currentPassword: initialPassword,
            newPassword: "Short!123",
            confirmPassword: "Short!123",
          })
        ).status,
        400
      );

      // Wrong current password rejected
      assert.equal(
        (
          await client.request("POST", "/api/audience/change-password", {
            currentPassword: "WrongPassword!99",
            newPassword,
            confirmPassword: newPassword,
          })
        ).status,
        401
      );

      const beforeAccount = await AudienceAccount.findOne({ email });
      const initialTv = beforeAccount.tokenVersion;

      const changed = await client.request("POST", "/api/audience/change-password", {
        currentPassword: initialPassword,
        newPassword,
        confirmPassword: newPassword,
      });
      assert.equal(changed.status, 200, JSON.stringify(changed.body));
      assert.equal(client.cookies.has("pressora_audience_token"), false);

      const updatedAccount = await AudienceAccount.findOne({ email }).select(
        "+passwordHash"
      );
      assert.ok(updatedAccount.passwordHash.startsWith("$2b$12$"));
      assert.equal(await updatedAccount.comparePassword(newPassword), true);
      assert.equal(await updatedAccount.comparePassword(initialPassword), false);
      assert.equal(updatedAccount.tokenVersion, initialTv + 1);
      assert.equal(updatedAccount.accountType, accountType);
      assert.equal(updatedAccount.isActive, true);

      // Old sessions revoked
      assert.equal((await client.request("GET", "/api/audience/me")).status, 401);
      assert.equal(
        (await secondaryClient.request("GET", "/api/audience/me")).status,
        401
      );

      // Old password login fails, new password succeeds
      assert.equal(
        (
          await client.request("POST", "/api/audience/login", {
            email,
            password: initialPassword,
            accountType,
          })
        ).status,
        401
      );
      const relogin = await client.request("POST", "/api/audience/login", {
        email,
        password: newPassword,
        accountType,
      });
      assert.equal(relogin.status, 200);
      assert.equal(relogin.body.data.account.accountType, accountType);
      assert.equal((await client.request("GET", "/api/audience/me")).status, 200);
    }
  });
});
