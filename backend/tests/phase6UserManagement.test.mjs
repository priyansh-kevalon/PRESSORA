import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import User, { USER_ROLES } from "../src/models/User.js";
import Organization from "../src/models/Organization.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../src/models/OrganizationMembership.js";
import OrganizationInvitation, {
  INVITATION_STATUSES,
} from "../src/models/OrganizationInvitation.js";
import Article from "../src/models/Article.js";
import EditorialActivity from "../src/models/EditorialActivity.js";
import { hashToken } from "../src/services/tokenService.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_phase6_test";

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

let server;
let baseUrl;

const clearCollections = async () => {
  await Promise.all([
    User.deleteMany({}),
    Organization.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    OrganizationInvitation.deleteMany({}),
    Article.deleteMany({}),
    EditorialActivity.deleteMany({}),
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
  await clearCollections();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
});

const registerVerifiedUser = async (fullName, email, password) => {
  const client = createClient(baseUrl);
  await client.initCsrf();
  const res = await client.request("POST", "/api/auth/register", {
    fullName,
    email,
    password,
    confirmPassword: password,
    acceptTerms: true,
  });
  assert.equal(res.status, 201);
  return { client, user: res.body.data.user };
};

test("Phase 6 User Management, RBAC & Invitation Lifecycle", async (t) => {
  const password = "Pressora!2026User";

  const org1Admin = await registerVerifiedUser(
    "Org One Admin",
    "org1-admin@pressora.org",
    password
  );
  const org2Admin = await registerVerifiedUser(
    "Org Two Admin",
    "org2-admin@pressora.org",
    password
  );
  const editorSetup = await registerVerifiedUser(
    "Maya Editor",
    "maya-editor@pressora.org",
    password
  );
  const journalistSetup = await registerVerifiedUser(
    "Leo Journalist",
    "leo-journalist@pressora.org",
    password
  );
  const extraUserSetup = await registerVerifiedUser(
    "Nora Reporter",
    "nora-reporter@pressora.org",
    password
  );

  // Create two separate organizations so Org1 Admin is Admin only in Org1, Org2 Admin only in Org2
  const org1CreateRes = await org1Admin.client.request(
    "POST",
    "/api/organizations",
    { name: "Daily Dispatch Global" }
  );
  assert.equal(org1CreateRes.status, 201);
  const org1 = org1CreateRes.body.data.organization;

  const org2CreateRes = await org2Admin.client.request(
    "POST",
    "/api/organizations",
    { name: "Metropolitan Wire" }
  );
  assert.equal(org2CreateRes.status, 201);
  const org2 = org2CreateRes.body.data.organization;
  assert.notEqual(org2.id, org1.id);

  let editorMembership;
  let journalistMembership;
  let extraMembership;
  let pendingInvitationId;
  const knownInviteRawToken = "a".repeat(64);
  const expiredInviteRawToken = "b".repeat(64);
  const cancelledInviteRawToken = "c".repeat(64);

  await t.test("Unauthorized requests to member and invitation routes return 401", async () => {
    const anon = createClient(baseUrl);

    const managedRes = await anon.request(
      "GET",
      "/api/organizations/managed/members"
    );
    assert.equal(managedRes.status, 401);

    const membersRes = await anon.request(
      "GET",
      `/api/organizations/${org1.id}/members`
    );
    assert.equal(membersRes.status, 401);

    const profileRes = await anon.request("GET", "/api/users/me/profile");
    assert.equal(profileRes.status, 401);
  });

  await t.test("Admin can add existing users and filter/paginate managed members", async () => {
    const addEditor = await org1Admin.client.request(
      "POST",
      `/api/organizations/${org1.id}/members`,
      {
        email: "maya-editor@pressora.org",
        role: USER_ROLES.EDITOR,
        status: MEMBERSHIP_STATUSES.ACTIVE,
      }
    );
    assert.equal(addEditor.status, 201);
    editorMembership = addEditor.body.data.member;

    const addJournalist = await org1Admin.client.request(
      "POST",
      `/api/organizations/${org1.id}/members`,
      {
        email: "leo-journalist@pressora.org",
        role: USER_ROLES.JOURNALIST,
      }
    );
    assert.equal(addJournalist.status, 201);
    journalistMembership = addJournalist.body.data.member;

    const addExtra = await org1Admin.client.request(
      "POST",
      `/api/organizations/${org1.id}/members`,
      {
        email: "nora-reporter@pressora.org",
        role: USER_ROLES.JOURNALIST,
      }
    );
    assert.equal(addExtra.status, 201);
    extraMembership = addExtra.body.data.member;

    // Duplicate active membership must return 409 Conflict
    const dupAdd = await org1Admin.client.request(
      "POST",
      `/api/organizations/${org1.id}/members`,
      {
        email: "maya-editor@pressora.org",
        role: USER_ROLES.EDITOR,
      }
    );
    assert.equal(dupAdd.status, 409);

    const managedRes = await org1Admin.client.request(
      "GET",
      `/api/organizations/managed/members?organizationId=${org1.id}&search=maya&page=1&limit=5`
    );
    assert.equal(managedRes.status, 200);
    assert.equal(managedRes.body.data.members.length, 1);
    assert.equal(
      managedRes.body.data.members[0].user.email,
      "maya-editor@pressora.org"
    );
    assert.equal(managedRes.body.data.stats.totalUsers, 4);
    assert.equal(managedRes.body.data.stats.activeUsers, 4);
  });

  await t.test("Cross-organization access and Editor/Journalist privilege escalation are rejected (403)", async () => {
    // Org2 Admin cannot list or modify Org1 members or invitations
    const crossList = await org2Admin.client.request(
      "GET",
      `/api/organizations/${org1.id}/members`
    );
    assert.equal(crossList.status, 403);

    const crossInvite = await org2Admin.client.request(
      "POST",
      `/api/organizations/${org1.id}/invitations`,
      { email: "outside@pressora.org", role: USER_ROLES.JOURNALIST }
    );
    assert.equal(crossInvite.status, 403);

    // Editor can read org members list but cannot add members, update roles, view invitations, or assign Admin
    const editorViewMembers = await editorSetup.client.request(
      "GET",
      `/api/organizations/${org1.id}/members`
    );
    assert.equal(editorViewMembers.status, 200);

    const editorAddMember = await editorSetup.client.request(
      "POST",
      `/api/organizations/${org1.id}/members`,
      { email: org2Admin.user.email, role: USER_ROLES.ADMIN }
    );
    assert.equal(editorAddMember.status, 403);

    const editorPromote = await editorSetup.client.request(
      "PATCH",
      `/api/organizations/${org1.id}/members/${journalistMembership.id}`,
      { role: USER_ROLES.ADMIN }
    );
    assert.equal(editorPromote.status, 403);

    const editorInvitations = await editorSetup.client.request(
      "GET",
      `/api/organizations/${org1.id}/invitations`
    );
    assert.equal(editorInvitations.status, 403);

    // Journalist is blocked from member and invitation endpoints
    const journalistView = await journalistSetup.client.request(
      "GET",
      `/api/organizations/${org1.id}/members`
    );
    assert.equal(journalistView.status, 403);

    const journalistManaged = await journalistSetup.client.request(
      "GET",
      "/api/organizations/managed/members"
    );
    assert.equal(journalistManaged.status, 403);
  });

  await t.test("Invitation create, hash-only storage, duplicate check, resend, cancel, expired rejection & accept work end-to-end", async () => {
    const createInvRes = await org1Admin.client.request(
      "POST",
      `/api/organizations/${org1.id}/invitations`,
      {
        email: "invited.writer@pressora.org",
        fullName: "Samira Invited",
        role: USER_ROLES.EDITOR,
      }
    );
    assert.equal(createInvRes.status, 201);
    assert.equal(createInvRes.body.data.invitation.tokenHash, undefined);
    pendingInvitationId = createInvRes.body.data.invitation.id;

    // Duplicate pending invitation for same email returns 409
    const dupInvRes = await org1Admin.client.request(
      "POST",
      `/api/organizations/${org1.id}/invitations`,
      {
        email: "invited.writer@pressora.org",
        role: USER_ROLES.JOURNALIST,
      }
    );
    assert.equal(dupInvRes.status, 409);

    // Verify stored token in DB is hashed (64 hex chars) and resend rotates tokenHash
    const storedBefore = await OrganizationInvitation.findById(
      pendingInvitationId
    ).select("+tokenHash");
    assert.ok(storedBefore);
    assert.equal(storedBefore.tokenHash.length, 64);
    assert.equal(storedBefore.status, INVITATION_STATUSES.PENDING);

    const resendRes = await org1Admin.client.request(
      "POST",
      `/api/organizations/${org1.id}/invitations/${pendingInvitationId}/resend`
    );
    assert.equal(resendRes.status, 200);

    const storedAfterResend = await OrganizationInvitation.findById(
      pendingInvitationId
    ).select("+tokenHash");
    assert.notEqual(storedAfterResend.tokenHash, storedBefore.tokenHash);

    // Replace hash cleanly with known raw token hash to verify preview & acceptance end-to-end
    storedAfterResend.tokenHash = hashToken(knownInviteRawToken);
    await storedAfterResend.save();

    const anonInvitee = createClient(baseUrl);
    await anonInvitee.initCsrf();

    const verifyRes = await anonInvitee.request(
      "GET",
      `/api/invitations/verify/${knownInviteRawToken}`
    );
    assert.equal(verifyRes.status, 200);
    assert.equal(
      verifyRes.body.data.invitation.organizationName,
      "Daily Dispatch Global"
    );
    assert.equal(verifyRes.body.data.invitation.role, USER_ROLES.EDITOR);
    assert.equal(verifyRes.body.data.invitation.accountExists, false);

    const acceptRes = await anonInvitee.request(
      "POST",
      `/api/invitations/accept/${knownInviteRawToken}`,
      {
        fullName: "Samira Invited",
        password,
        confirmPassword: password,
        acceptTerms: true,
      }
    );
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.data.membership.role, USER_ROLES.EDITOR);
    assert.equal(acceptRes.body.data.organization.id, org1.id);
    assert.ok(anonInvitee.cookies.has("pressora_token"));

    // Verify accepted invitation cannot be reused
    const reuseRes = await anonInvitee.request(
      "GET",
      `/api/invitations/verify/${knownInviteRawToken}`
    );
    assert.equal(reuseRes.status, 400);

    // Expired invitation rejection
    await OrganizationInvitation.create({
      organization: org1.id,
      email: "expired.writer@pressora.org",
      fullName: "Expired User",
      role: USER_ROLES.JOURNALIST,
      tokenHash: hashToken(expiredInviteRawToken),
      expiresAt: new Date(Date.now() - 60 * 60 * 1000),
      status: INVITATION_STATUSES.PENDING,
      invitedBy: org1Admin.user.id,
    });

    const expiredVerifyRes = await anonInvitee.request(
      "GET",
      `/api/invitations/verify/${expiredInviteRawToken}`
    );
    assert.equal(expiredVerifyRes.status, 400);

    // Cancel invitation flow
    const invToCancelRes = await org1Admin.client.request(
      "POST",
      `/api/organizations/${org1.id}/invitations`,
      {
        email: "cancelled.writer@pressora.org",
        role: USER_ROLES.JOURNALIST,
      }
    );
    assert.equal(invToCancelRes.status, 201);
    const cancelId = invToCancelRes.body.data.invitation.id;
    await OrganizationInvitation.updateOne(
      { _id: cancelId },
      { $set: { tokenHash: hashToken(cancelledInviteRawToken) } }
    );

    const cancelRes = await org1Admin.client.request(
      "DELETE",
      `/api/organizations/${org1.id}/invitations/${cancelId}`
    );
    assert.equal(cancelRes.status, 200);
    assert.equal(
      cancelRes.body.data.invitation.status,
      INVITATION_STATUSES.CANCELLED
    );

    const cancelledVerifyRes = await anonInvitee.request(
      "GET",
      `/api/invitations/verify/${cancelledInviteRawToken}`
    );
    assert.equal(cancelledVerifyRes.status, 400);
  });

  await t.test("Suspended user immediately loses org access & regains it upon reactivation", async () => {
    const suspendRes = await org1Admin.client.request(
      "PATCH",
      `/api/organizations/${org1.id}/members/${journalistMembership.id}`,
      { status: MEMBERSHIP_STATUSES.SUSPENDED }
    );
    assert.equal(suspendRes.status, 200);
    assert.equal(suspendRes.body.data.member.status, MEMBERSHIP_STATUSES.SUSPENDED);

    const blockedOrgGet = await journalistSetup.client.request(
      "GET",
      `/api/organizations/${org1.id}`
    );
    assert.equal(blockedOrgGet.status, 403);

    const blockedDash = await journalistSetup.client.request(
      "GET",
      "/api/dashboard/overview",
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(blockedDash.status, 403);

    const reactivateRes = await org1Admin.client.request(
      "PATCH",
      `/api/organizations/${org1.id}/members/${journalistMembership.id}`,
      { status: MEMBERSHIP_STATUSES.ACTIVE }
    );
    assert.equal(reactivateRes.status, 200);
    assert.equal(
      reactivateRes.body.data.member.status,
      MEMBERSHIP_STATUSES.ACTIVE
    );

    const restoredOrgGet = await journalistSetup.client.request(
      "GET",
      `/api/organizations/${org1.id}`
    );
    assert.equal(restoredOrgGet.status, 200);
  });

  await t.test("Last active Admin cannot be demoted, suspended, or removed", async () => {
    const membersRes = await org1Admin.client.request(
      "GET",
      `/api/organizations/${org1.id}/members`
    );
    assert.equal(membersRes.status, 200);
    const adminMember = membersRes.body.data.members.find(
      (m) => m.user.email === org1Admin.user.email
    );
    assert.ok(adminMember);

    const demoteLastAdmin = await org1Admin.client.request(
      "PATCH",
      `/api/organizations/${org1.id}/members/${adminMember.id}`,
      { role: USER_ROLES.EDITOR }
    );
    assert.equal(demoteLastAdmin.status, 400);

    const suspendLastAdmin = await org1Admin.client.request(
      "PATCH",
      `/api/organizations/${org1.id}/members/${adminMember.id}`,
      { status: MEMBERSHIP_STATUSES.SUSPENDED }
    );
    assert.equal(suspendLastAdmin.status, 400);

    const removeLastAdmin = await org1Admin.client.request(
      "DELETE",
      `/api/organizations/${org1.id}/members/${adminMember.id}`
    );
    assert.equal(removeLastAdmin.status, 400);
  });

  await t.test("Member detail view, removal, profile update, and audit logs work cleanly", async () => {
    const detailRes = await org1Admin.client.request(
      "GET",
      `/api/organizations/${org1.id}/members/${editorMembership.id}`
    );
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data.member.user.email, "maya-editor@pressora.org");
    assert.ok(Array.isArray(detailRes.body.data.articles));
    assert.ok(Array.isArray(detailRes.body.data.activities));

    const removeRes = await org1Admin.client.request(
      "DELETE",
      `/api/organizations/${org1.id}/members/${extraMembership.id}`
    );
    assert.equal(removeRes.status, 200);

    const profileUpdateRes = await extraUserSetup.client.request(
      "PATCH",
      "/api/users/me/profile",
      {
        fullName: "Nora Senior Correspondent",
        jobTitle: "Global Affairs Writer",
        bio: "Covers regulatory policy and energy markets.",
      }
    );
    assert.equal(profileUpdateRes.status, 200);
    assert.equal(
      profileUpdateRes.body.data.user.fullName,
      "Nora Senior Correspondent"
    );

    const profileGetRes = await editorSetup.client.request(
      "GET",
      "/api/users/me/profile"
    );
    assert.equal(profileGetRes.status, 200);
    assert.equal(profileGetRes.body.data.memberships.length, 1);

    // Editor updates own profile and confirms profile_updated appears in audit activity
    const editorProfilePatch = await editorSetup.client.request(
      "PATCH",
      "/api/users/me/profile",
      { jobTitle: "Managing Desk Editor" }
    );
    assert.equal(editorProfilePatch.status, 200);

    const activityRes = await org1Admin.client.request(
      "GET",
      "/api/dashboard/activity?limit=25",
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(activityRes.status, 200);
    const actions = activityRes.body.data.activities.map((a) => a.action);
    assert.ok(actions.includes("user_invited"));
    assert.ok(actions.includes("invitation_accepted"));
    assert.ok(actions.includes("member_suspended"));
    assert.ok(actions.includes("member_reactivated"));
    assert.ok(actions.includes("member_removed"));
    assert.ok(actions.includes("profile_updated"));
  });

  await t.test("Cross-tenant isolation on /api/users, last-Admin protection, and global non-escalation", async () => {
    // Even if Org 1 Admin also carries global User.role === Admin, Tenant A cannot access Tenant B via /api/users
    await User.updateOne(
      { _id: org1Admin.user.id },
      { $set: { role: USER_ROLES.ADMIN } }
    );

    const org1ListRes = await org1Admin.client.request(
      "GET",
      "/api/users",
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(org1ListRes.status, 200);
    const listedEmails = org1ListRes.body.data.users.map((u) => u.email);
    assert.ok(listedEmails.includes("org1-admin@pressora.org"));
    assert.ok(listedEmails.includes("maya-editor@pressora.org"));
    assert.ok(listedEmails.includes("leo-journalist@pressora.org"));
    assert.equal(listedEmails.includes("org2-admin@pressora.org"), false);
    assert.equal(listedEmails.includes("nora-reporter@pressora.org"), false);

    // Suspended member inside Org 1 is also excluded from active listing
    await org1Admin.client.request(
      "PATCH",
      `/api/organizations/${org1.id}/members/${journalistMembership.id}`,
      { status: MEMBERSHIP_STATUSES.SUSPENDED }
    );
    const activeOnlyList = await org1Admin.client.request(
      "GET",
      "/api/users",
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(
      activeOnlyList.body.data.users.some((u) => u.email === "leo-journalist@pressora.org"),
      false
    );
    await org1Admin.client.request(
      "PATCH",
      `/api/organizations/${org1.id}/members/${journalistMembership.id}`,
      { status: MEMBERSHIP_STATUSES.ACTIVE }
    );

    // Tenant A Admin cannot switch header to Tenant B
    const crossTenantList = await org1Admin.client.request(
      "GET",
      "/api/users",
      null,
      { headers: { "x-organization-id": org2.id } }
    );
    assert.equal(crossTenantList.status, 403);

    // Editor inside Org 1 cannot list or update roles via /api/users
    const editorUsersRes = await editorSetup.client.request(
      "GET",
      "/api/users",
      null,
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(editorUsersRes.status, 403);

    // Tenant A Admin cannot modify Tenant B user via PATCH /api/users/:userId/role
    const crossTenantUpdateWithOrg1 = await org1Admin.client.request(
      "PATCH",
      `/api/users/${org2Admin.user.id}/role`,
      { role: USER_ROLES.EDITOR },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(crossTenantUpdateWithOrg1.status, 404);

    const crossTenantUpdateWithOrg2 = await org1Admin.client.request(
      "PATCH",
      `/api/users/${org2Admin.user.id}/role`,
      { role: USER_ROLES.EDITOR },
      { headers: { "x-organization-id": org2.id } }
    );
    assert.equal(crossTenantUpdateWithOrg2.status, 403);

    // Last active Admin of Org 1 cannot demote themselves via /api/users/:userId/role
    const demoteLastAdminViaUsers = await org1Admin.client.request(
      "PATCH",
      `/api/users/${org1Admin.user.id}/role`,
      { role: USER_ROLES.EDITOR },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(demoteLastAdminViaUsers.status, 400);

    // Promoting an Org 1 member to Admin updates org membership only, never global User.role
    const promoteOrgAdminRes = await org1Admin.client.request(
      "PATCH",
      `/api/users/${journalistSetup.user.id}/role`,
      { role: USER_ROLES.ADMIN },
      { headers: { "x-organization-id": org1.id } }
    );
    assert.equal(promoteOrgAdminRes.status, 200);
    assert.equal(promoteOrgAdminRes.body.data.user.organizationRole, USER_ROLES.ADMIN);

    const dbPromotedUser = await User.findById(journalistSetup.user.id);
    assert.equal(dbPromotedUser.role, USER_ROLES.JOURNALIST);

    // Clean up promoted user's access so Org 1 stays tidy; verify promoted Admin still has no Tenant B access
    const promotedCrossTenant = await journalistSetup.client.request(
      "GET",
      "/api/users",
      null,
      { headers: { "x-organization-id": org2.id } }
    );
    assert.equal(promotedCrossTenant.status, 403);
  });
});
