import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import mongoose from "mongoose";
import createApp from "../src/app.js";
import MediaAsset from "../src/models/MediaAsset.js";
import Organization from "../src/models/Organization.js";
import OrganizationInvitation, {
  INVITATION_STATUSES,
} from "../src/models/OrganizationInvitation.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../src/models/OrganizationMembership.js";
import User, { USER_ROLES } from "../src/models/User.js";
import { MEDIA_UPLOAD_DIR } from "../src/middlewares/uploadMiddleware.js";
import { serializeSafeUserWithMedia } from "../src/services/mediaService.js";
import { hashToken } from "../src/services/tokenService.js";
import {
  extractManagedMediaFilename,
  verifyMediaFileSignature,
} from "../src/utils/mediaAccessUrl.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/pressora_media_phase2b2_test";

const buildMinimalPng = (width = 320, height = 180) => {
  const buf = Buffer.alloc(24);
  buf[0] = 0x89;
  buf[1] = 0x50;
  buf[2] = 0x4e;
  buf[3] = 0x47;
  buf[4] = 0x0d;
  buf[5] = 0x0a;
  buf[6] = 0x1a;
  buf[7] = 0x0a;
  buf.writeUInt32BE(13, 8);
  buf.write("IHDR", 12, "ascii");
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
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
      if (!value) cookies.delete(name);
      else cookies.set(name, decodeURIComponent(value));
    }
  };

  const request = async (method, urlPath, body = null, options = {}) => {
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

    let requestBody;
    if (options.formData) {
      requestBody = options.formData;
    } else if (body !== null) {
      headers["Content-Type"] = "application/json";
      requestBody = JSON.stringify(body);
    }

    const response = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers,
      body: requestBody,
    });
    updateCookies(response);
    const json = await response.json().catch(() => null);
    return { status: response.status, headers: response.headers, body: json };
  };

  return {
    request,
    initCsrf: () => request("GET", "/api/auth/csrf-token"),
  };
};

const uploadTestPng = async (client, orgId, filename = "avatar.png") => {
  const formData = new FormData();
  formData.append(
    "image",
    new Blob([buildMinimalPng()], { type: "image/png" }),
    filename
  );
  const res = await client.request("POST", "/api/media/upload", null, {
    formData,
    headers: { "x-organization-id": orgId },
  });
  assert.equal(res.status, 201);
  return {
    signedUrl: res.body.data.file.url,
    filename: res.body.data.file.filename,
    canonicalUrl: `/api/media/files/${res.body.data.file.filename}`,
  };
};

const assertValidSignedUrlForOrg = async (
  baseUrl,
  signedUrl,
  expectedCanonical,
  expectedOrgId
) => {
  assert.ok(signedUrl && signedUrl.startsWith(`${expectedCanonical}?`));
  const parsed = new URL(signedUrl, "http://127.0.0.1");
  assert.equal(parsed.pathname, expectedCanonical);
  assert.equal(parsed.searchParams.get("org"), String(expectedOrgId));
  const check = verifyMediaFileSignature({
    filename: extractManagedMediaFilename(signedUrl),
    org: parsed.searchParams.get("org"),
    exp: parsed.searchParams.get("exp"),
    sig: parsed.searchParams.get("sig"),
  });
  assert.equal(check.valid, true);

  const fetchRes = await fetch(`${baseUrl}${parsed.pathname}${parsed.search}`);
  assert.equal(fetchRes.status, 200);
};

const tempFiles = [];
const cloudinaryAvatarUrl =
  "https://res.cloudinary.com/demo/image/upload/v1700000000/pressora/avatar-cloud.png";

let server;
let baseUrl;
let orgOwnerA;
let orgOwnerB;
let multiOrgUser;
let orgCAdmin;
let orgAId;
let orgBId;
let orgCId;
let multiOrgUserId;
let avatarMediaA;
let logoMediaA;
let logoMediaB;
let privateMediaC;

test.before(async () => {
  await mongoose.connect(TEST_MONGODB_URI);
  await Promise.all([
    User.deleteMany({}),
    Organization.deleteMany({}),
    OrganizationInvitation.deleteMany({}),
    OrganizationMembership.deleteMany({}),
    MediaAsset.deleteMany({}),
  ]);

  const app = createApp();
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  // Org A owner
  orgOwnerA = createClient(baseUrl);
  await orgOwnerA.initCsrf();
  await orgOwnerA.request("POST", "/api/auth/register", {
    fullName: "Owner A",
    email: "p2b2-ownera@pressora.test",
    password: "Password!234",
    confirmPassword: "Password!234",
    acceptTerms: true,
  });
  const orgARes = await orgOwnerA.request("POST", "/api/organizations", {
    name: "Phase2B2 Newsroom A",
    slug: "phase2b2-newsroom-a",
  });
  orgAId = orgARes.body.data.organization.id;

  // Org B owner
  orgOwnerB = createClient(baseUrl);
  await orgOwnerB.initCsrf();
  await orgOwnerB.request("POST", "/api/auth/register", {
    fullName: "Owner B",
    email: "p2b2-ownerb@pressora.test",
    password: "Password!234",
    confirmPassword: "Password!234",
    acceptTerms: true,
  });
  const orgBRes = await orgOwnerB.request("POST", "/api/organizations", {
    name: "Phase2B2 Newsroom B",
    slug: "phase2b2-newsroom-b",
  });
  orgBId = orgBRes.body.data.organization.id;

  // Org C owner (completely isolated tenant)
  orgCAdmin = createClient(baseUrl);
  await orgCAdmin.initCsrf();
  await orgCAdmin.request("POST", "/api/auth/register", {
    fullName: "Owner C",
    email: "p2b2-ownerc@pressora.test",
    password: "Password!234",
    confirmPassword: "Password!234",
    acceptTerms: true,
  });
  const orgCRes = await orgCAdmin.request("POST", "/api/organizations", {
    name: "Phase2B2 Newsroom C",
    slug: "phase2b2-newsroom-c",
  });
  orgCId = orgCRes.body.data.organization.id;

  // Multi-org user: Editor in Org A and Journalist in Org B
  multiOrgUser = createClient(baseUrl);
  await multiOrgUser.initCsrf();
  const multiReg = await multiOrgUser.request("POST", "/api/auth/register", {
    fullName: "Multi Org Journalist",
    email: "p2b2-multi@pressora.test",
    password: "Password!234",
    confirmPassword: "Password!234",
    acceptTerms: true,
  });
  multiOrgUserId = multiReg.body.data.user.id;

  await orgOwnerA.request(
    "POST",
    `/api/organizations/${orgAId}/members`,
    { email: "p2b2-multi@pressora.test", role: USER_ROLES.EDITOR },
    { headers: { "x-organization-id": orgAId } }
  );
  await orgOwnerB.request(
    "POST",
    `/api/organizations/${orgBId}/members`,
    { email: "p2b2-multi@pressora.test", role: USER_ROLES.JOURNALIST },
    { headers: { "x-organization-id": orgBId } }
  );

  // Upload assets
  avatarMediaA = await uploadTestPng(multiOrgUser, orgAId, "avatar-a.png");
  logoMediaA = await uploadTestPng(orgOwnerA, orgAId, "logo-a.png");
  logoMediaB = await uploadTestPng(orgOwnerB, orgBId, "logo-b.png");
  privateMediaC = await uploadTestPng(orgCAdmin, orgCId, "secret-c.png");

  for (const m of [avatarMediaA, logoMediaA, logoMediaB, privateMediaC]) {
    tempFiles.push(path.join(MEDIA_UPLOAD_DIR, m.filename));
  }

  // Set Org A and Org B logos
  await orgOwnerA.request(
    "PATCH",
    `/api/organizations/${orgAId}`,
    { logo: logoMediaA.signedUrl },
    { headers: { "x-organization-id": orgAId } }
  );
  await orgOwnerB.request(
    "PATCH",
    `/api/organizations/${orgBId}`,
    { logo: logoMediaB.signedUrl },
    { headers: { "x-organization-id": orgBId } }
  );
});

test.after(async () => {
  for (const filePath of tempFiles) {
    await fs.unlink(filePath).catch(() => {});
  }
  await mongoose.disconnect();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("1. Profile image uploaded in Org A resolves with Org A across auth, profile, multi-org member lists/details, and /api/users", async () => {
  // Update profile with Org A's signed avatar URL
  const patchRes = await multiOrgUser.request("PATCH", "/api/users/me/profile", {
    profileImage: avatarMediaA.signedUrl,
    jobTitle: "Senior Investigative Reporter",
  });
  assert.equal(patchRes.status, 200);
  await assertValidSignedUrlForOrg(
    baseUrl,
    patchRes.body.data.user.profileImage,
    avatarMediaA.canonicalUrl,
    orgAId
  );

  // MongoDB stores canonical URL and User.toSafeObject() remains synchronous & non-mutating
  const dbUser = await User.findById(multiOrgUserId);
  assert.equal(dbUser.profileImage, avatarMediaA.canonicalUrl);
  assert.equal(dbUser.toSafeObject().profileImage, avatarMediaA.canonicalUrl);
  const serialized = await serializeSafeUserWithMedia(dbUser);
  await assertValidSignedUrlForOrg(
    baseUrl,
    serialized.profileImage,
    avatarMediaA.canonicalUrl,
    orgAId
  );
  assert.equal(dbUser.profileImage, avatarMediaA.canonicalUrl);

  // GET /api/auth/me, GET /api/users/me, POST /api/auth/login
  const meRes = await multiOrgUser.request("GET", "/api/auth/me");
  assert.equal(meRes.status, 200);
  await assertValidSignedUrlForOrg(
    baseUrl,
    meRes.body.data.user.profileImage,
    avatarMediaA.canonicalUrl,
    orgAId
  );

  const userMeRes = await multiOrgUser.request("GET", "/api/users/me");
  assert.equal(userMeRes.status, 200);
  await assertValidSignedUrlForOrg(
    baseUrl,
    userMeRes.body.data.user.profileImage,
    avatarMediaA.canonicalUrl,
    orgAId
  );

  const loginClient = createClient(baseUrl);
  await loginClient.initCsrf();
  const loginRes = await loginClient.request("POST", "/api/auth/login", {
    email: "p2b2-multi@pressora.test",
    password: "Password!234",
  });
  assert.equal(loginRes.status, 200);
  await assertValidSignedUrlForOrg(
    baseUrl,
    loginRes.body.data.user.profileImage,
    avatarMediaA.canonicalUrl,
    orgAId
  );

  // GET /api/users/me/profile signs BOTH user.profileImage AND each memberships[].organization.logo
  const detailProfileRes = await multiOrgUser.request(
    "GET",
    "/api/users/me/profile"
  );
  assert.equal(detailProfileRes.status, 200);
  await assertValidSignedUrlForOrg(
    baseUrl,
    detailProfileRes.body.data.user.profileImage,
    avatarMediaA.canonicalUrl,
    orgAId
  );
  const memA = detailProfileRes.body.data.memberships.find(
    (m) => m.organization.id === orgAId
  );
  const memB = detailProfileRes.body.data.memberships.find(
    (m) => m.organization.id === orgBId
  );
  await assertValidSignedUrlForOrg(
    baseUrl,
    memA.organization.logo,
    logoMediaA.canonicalUrl,
    orgAId
  );
  await assertValidSignedUrlForOrg(
    baseUrl,
    memB.organization.logo,
    logoMediaB.canonicalUrl,
    orgBId
  );

  // When queried under Org B's admin context, user.profileImage MUST STILL sign with Org A (actual owner)
  const orgBHeaders = { "x-organization-id": orgBId };
  const usersRes = await orgOwnerB.request("GET", "/api/users", null, {
    headers: orgBHeaders,
  });
  assert.equal(usersRes.status, 200);
  const listedUserInB = usersRes.body.data.users.find(
    (u) => u.id === multiOrgUserId
  );
  await assertValidSignedUrlForOrg(
    baseUrl,
    listedUserInB.profileImage,
    avatarMediaA.canonicalUrl,
    orgAId
  );

  const membersRes = await orgOwnerB.request(
    "GET",
    `/api/organizations/${orgBId}/members`,
    null,
    { headers: orgBHeaders }
  );
  assert.equal(membersRes.status, 200);
  const memberEntryB = membersRes.body.data.members.find(
    (m) => m.user.id === multiOrgUserId
  );
  await assertValidSignedUrlForOrg(
    baseUrl,
    memberEntryB.user.profileImage,
    avatarMediaA.canonicalUrl,
    orgAId
  );

  const memberDetailRes = await orgOwnerB.request(
    "GET",
    `/api/organizations/${orgBId}/members/${memberEntryB.id}`,
    null,
    { headers: orgBHeaders }
  );
  assert.equal(memberDetailRes.status, 200);
  await assertValidSignedUrlForOrg(
    baseUrl,
    memberDetailRes.body.data.member.user.profileImage,
    avatarMediaA.canonicalUrl,
    orgAId
  );

  const managedRes = await orgOwnerB.request(
    "GET",
    "/api/organizations/managed/members?organizationId=all"
  );
  assert.equal(managedRes.status, 200);
  const managedEntry = managedRes.body.data.members.find(
    (m) => m.user.id === multiOrgUserId
  );
  await assertValidSignedUrlForOrg(
    baseUrl,
    managedEntry.user.profileImage,
    avatarMediaA.canonicalUrl,
    orgAId
  );

  // PATCH /api/users/:userId/role returns signed profileImage with Org A
  const rolePatchRes = await orgOwnerB.request(
    "PATCH",
    `/api/users/${multiOrgUserId}/role`,
    { role: USER_ROLES.EDITOR },
    { headers: orgBHeaders }
  );
  assert.equal(rolePatchRes.status, 200);
  await assertValidSignedUrlForOrg(
    baseUrl,
    rolePatchRes.body.data.user.profileImage,
    avatarMediaA.canonicalUrl,
    orgAId
  );
});

test("2. Suspended or removed membership in owning org revokes profileImage signing and fails closed", async () => {
  const membershipInA = await OrganizationMembership.findOne({
    user: multiOrgUserId,
    organization: orgAId,
  });
  assert.ok(membershipInA);

  // Suspend user's membership in Org A (user remains active in Org B)
  const suspendRes = await orgOwnerA.request(
    "PATCH",
    `/api/organizations/${orgAId}/members/${membershipInA._id}`,
    { status: MEMBERSHIP_STATUSES.SUSPENDED },
    { headers: { "x-organization-id": orgAId } }
  );
  assert.equal(suspendRes.status, 200);

  // Auth, profile, /api/users, and Org B member endpoints must fail closed to ""
  const meSuspended = await multiOrgUser.request("GET", "/api/auth/me");
  assert.equal(meSuspended.status, 200);
  assert.equal(meSuspended.body.data.user.profileImage, "");

  const profileSuspended = await multiOrgUser.request(
    "GET",
    "/api/users/me/profile"
  );
  assert.equal(profileSuspended.status, 200);
  assert.equal(profileSuspended.body.data.user.profileImage, "");

  const membersBSuspended = await orgOwnerB.request(
    "GET",
    `/api/organizations/${orgBId}/members`,
    null,
    { headers: { "x-organization-id": orgBId } }
  );
  const memberBSuspended = membersBSuspended.body.data.members.find(
    (m) => m.user.id === multiOrgUserId
  );
  assert.equal(memberBSuspended.user.profileImage, "");

  const usersBSuspended = await orgOwnerB.request("GET", "/api/users", null, {
    headers: { "x-organization-id": orgBId },
  });
  const userBSuspended = usersBSuspended.body.data.users.find(
    (u) => u.id === multiOrgUserId
  );
  assert.equal(userBSuspended.profileImage, "");

  // Reactivating restores signed Org A avatar access
  const reactivateRes = await orgOwnerA.request(
    "PATCH",
    `/api/organizations/${orgAId}/members/${membershipInA._id}`,
    { status: MEMBERSHIP_STATUSES.ACTIVE },
    { headers: { "x-organization-id": orgAId } }
  );
  assert.equal(reactivateRes.status, 200);
  const meRestored = await multiOrgUser.request("GET", "/api/auth/me");
  await assertValidSignedUrlForOrg(
    baseUrl,
    meRestored.body.data.user.profileImage,
    avatarMediaA.canonicalUrl,
    orgAId
  );

  // Removing membership permanently revokes profileImage signing
  const removeRes = await orgOwnerA.request(
    "DELETE",
    `/api/organizations/${orgAId}/members/${membershipInA._id}`,
    null,
    { headers: { "x-organization-id": orgAId } }
  );
  assert.equal(removeRes.status, 200);

  const meRemoved = await multiOrgUser.request("GET", "/api/auth/me");
  assert.equal(meRemoved.status, 200);
  assert.equal(meRemoved.body.data.user.profileImage, "");
});

test("3. Cross-tenant media references are never exposed, write protections remain intact, and Cloudinary URLs remain unchanged", async () => {
  // Phase 2A write-path guard still rejects Org C's asset with 403
  const crossWriteRes = await multiOrgUser.request(
    "PATCH",
    "/api/users/me/profile",
    { profileImage: privateMediaC.signedUrl }
  );
  assert.equal(crossWriteRes.status, 403);

  // Even if DB contains a cross-tenant /api/media/files/... value directly, read responses never expose or sign it
  await User.updateOne(
    { _id: multiOrgUserId },
    { $set: { profileImage: privateMediaC.canonicalUrl } }
  );

  const meLeakCheck = await multiOrgUser.request("GET", "/api/auth/me");
  assert.equal(meLeakCheck.status, 200);
  assert.equal(meLeakCheck.body.data.user.profileImage, "");

  const usersBLeakCheck = await orgOwnerB.request("GET", "/api/users", null, {
    headers: { "x-organization-id": orgBId },
  });
  const userInB = usersBLeakCheck.body.data.users.find(
    (u) => u.id === multiOrgUserId
  );
  assert.equal(userInB.profileImage, "");

  // Cloudinary / external URLs pass through unchanged across write & read serializers
  const cloudPatch = await multiOrgUser.request(
    "PATCH",
    "/api/users/me/profile",
    { profileImage: cloudinaryAvatarUrl }
  );
  assert.equal(cloudPatch.status, 200);
  assert.equal(cloudPatch.body.data.user.profileImage, cloudinaryAvatarUrl);

  const meCloud = await multiOrgUser.request("GET", "/api/auth/me");
  assert.equal(meCloud.body.data.user.profileImage, cloudinaryAvatarUrl);

  const profileCloud = await multiOrgUser.request(
    "GET",
    "/api/users/me/profile"
  );
  assert.equal(profileCloud.body.data.user.profileImage, cloudinaryAvatarUrl);

  const membersBCloud = await orgOwnerB.request(
    "GET",
    `/api/organizations/${orgBId}/members`,
    null,
    { headers: { "x-organization-id": orgBId } }
  );
  const memberBCloud = membersBCloud.body.data.members.find(
    (m) => m.user.id === multiOrgUserId
  );
  assert.equal(memberBCloud.user.profileImage, cloudinaryAvatarUrl);
});

test("4. POST /api/invitations/accept/:token signs managed avatars against owning MediaAsset org and preserves empty/Cloudinary behavior", async () => {
  // Re-add user as active member of Org A and set managed avatar from Org A
  const addBackA = await orgOwnerA.request(
    "POST",
    `/api/organizations/${orgAId}/members`,
    { email: "p2b2-multi@pressora.test", role: USER_ROLES.JOURNALIST },
    { headers: { "x-organization-id": orgAId } }
  );
  assert.equal(addBackA.status, 201);

  const patchAvatarA = await multiOrgUser.request(
    "PATCH",
    "/api/users/me/profile",
    { profileImage: avatarMediaA.signedUrl }
  );
  assert.equal(patchAvatarA.status, 200);

  // Remove user from Org B so they can accept an invitation to Org B cleanly
  const memInB = await OrganizationMembership.findOne({
    user: multiOrgUserId,
    organization: orgBId,
  });
  assert.ok(memInB);
  const delB = await orgOwnerB.request(
    "DELETE",
    `/api/organizations/${orgBId}/members/${memInB._id}`,
    null,
    { headers: { "x-organization-id": orgBId } }
  );
  assert.equal(delB.status, 200);

  const ownerBUser = await User.findOne({ email: "p2b2-ownerb@pressora.test" });

  // Case A: Existing user with managed avatar in Org A accepts invite into Org B
  const managedInviteToken = "d".repeat(64);
  await OrganizationInvitation.create({
    organization: orgBId,
    email: "p2b2-multi@pressora.test",
    fullName: "Multi Org Journalist",
    role: USER_ROLES.EDITOR,
    status: INVITATION_STATUSES.PENDING,
    tokenHash: hashToken(managedInviteToken),
    invitedBy: ownerBUser._id,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  const acceptManagedRes = await multiOrgUser.request(
    "POST",
    `/api/invitations/accept/${managedInviteToken}`,
    {}
  );
  assert.equal(acceptManagedRes.status, 200);
  await assertValidSignedUrlForOrg(
    baseUrl,
    acceptManagedRes.body.data.user.profileImage,
    avatarMediaA.canonicalUrl,
    orgAId
  );
  await assertValidSignedUrlForOrg(
    baseUrl,
    acceptManagedRes.body.data.organization.logo,
    logoMediaB.canonicalUrl,
    orgBId
  );
  assert.equal(acceptManagedRes.body.data.membership.role, USER_ROLES.EDITOR);

  // Case B: Existing user with Cloudinary URL accepts invite into Org C -> unchanged Cloudinary URL
  const ownerCUser = await User.findOne({ email: "p2b2-ownerc@pressora.test" });
  const cloudPatch = await multiOrgUser.request(
    "PATCH",
    "/api/users/me/profile",
    { profileImage: cloudinaryAvatarUrl }
  );
  assert.equal(cloudPatch.status, 200);

  const cloudInviteToken = "e".repeat(64);
  await OrganizationInvitation.create({
    organization: orgCId,
    email: "p2b2-multi@pressora.test",
    fullName: "Multi Org Journalist",
    role: USER_ROLES.JOURNALIST,
    status: INVITATION_STATUSES.PENDING,
    tokenHash: hashToken(cloudInviteToken),
    invitedBy: ownerCUser._id,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  const acceptCloudRes = await multiOrgUser.request(
    "POST",
    `/api/invitations/accept/${cloudInviteToken}`,
    {}
  );
  assert.equal(acceptCloudRes.status, 200);
  assert.equal(acceptCloudRes.body.data.user.profileImage, cloudinaryAvatarUrl);

  // Case C: Newly invited user without an avatar retains existing response behavior (profileImage: "")
  const newUserClient = createClient(baseUrl);
  await newUserClient.initCsrf();
  const newUserInviteToken = "f".repeat(64);
  await OrganizationInvitation.create({
    organization: orgBId,
    email: "p2b2-newinvite@pressora.test",
    fullName: "New Invite Reporter",
    role: USER_ROLES.JOURNALIST,
    status: INVITATION_STATUSES.PENDING,
    tokenHash: hashToken(newUserInviteToken),
    invitedBy: ownerBUser._id,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  const acceptNewRes = await newUserClient.request(
    "POST",
    `/api/invitations/accept/${newUserInviteToken}`,
    {
      fullName: "New Invite Reporter",
      password: "Password!234",
      acceptTerms: true,
    }
  );
  assert.equal(acceptNewRes.status, 200);
  assert.equal(acceptNewRes.body.data.user.email, "p2b2-newinvite@pressora.test");
  assert.equal(acceptNewRes.body.data.user.profileImage, "");
  assert.equal(acceptNewRes.body.data.membership.role, USER_ROLES.JOURNALIST);
});
