import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import mongoose from "mongoose";

import { SCOPE_TYPES } from "../src/config/scopeTypes.js";
import { PERMISSIONS, roleHasPermission } from "../src/config/permissions.js";
import { USER_ROLES } from "../src/config/roles.js";
import Organization from "../src/models/Organization.js";
import User from "../src/models/User.js";
import OrganizationMembership, { MEMBERSHIP_STATUSES } from "../src/models/OrganizationMembership.js";
import Newspaper from "../src/models/Newspaper.js";
import Edition from "../src/models/Edition.js";
import { SCOPED_ASSIGNMENT_STATUSES } from "../src/models/ScopedAssignment.js";
import CollectionCenter from "../src/models/CollectionCenter.js";
import {
  assertResourceScopeAccess,
  createScopedAssignment,
  getEffectiveAssignments,
  hasEffectiveScopeAssignment,
  listScopedAssignments,
  revokeScopedAssignment,
  validateScope,
} from "../src/services/scopeService.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/pressora_scoped_assignment_test";
const TEST_DB_NAME = process.env.TEST_DB_NAME || "pressora_scoped_assignment_test";

let adminA;
let editorA;
let journalistA;
let adminB;
let orgA;
let orgB;
let membershipAdminA;
let membershipEditorA;
let membershipJournalistA;
let membershipAdminB;
let newspaperA;
let newspaperB;
let editionA;
let collectionCenterA;
let collectionCenterB;

const makeUser = async (overrides = {}) => {
  const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  return User.create({
    fullName: overrides.fullName || `User ${suffix}`,
    email: overrides.email || `user-${suffix}@pressora.test`,
    passwordHash: "hashed-password",
    role: overrides.role || USER_ROLES.JOURNALIST,
    status: "active",
    isEmailVerified: true,
    ...overrides,
  });
};

const makeOrg = async (name, slug, owner) =>
  Organization.create({ name, slug, status: "active", owner: owner._id });

const makeMembership = async ({ organization, user, role, status = MEMBERSHIP_STATUSES.ACTIVE }) =>
  OrganizationMembership.create({ organization: organization._id, user: user._id, role, status });

before(async () => {
  await mongoose.connect(TEST_MONGODB_URI, { dbName: TEST_DB_NAME });
  await mongoose.connection.dropDatabase();

  adminA = await makeUser({ role: USER_ROLES.ADMIN, email: "admin-a@pressora.test", fullName: "Admin A" });
  editorA = await makeUser({ role: USER_ROLES.EDITOR, email: "editor-a@pressora.test", fullName: "Editor A" });
  journalistA = await makeUser({ role: USER_ROLES.JOURNALIST, email: "journalist-a@pressora.test", fullName: "Journalist A" });
  adminB = await makeUser({ role: USER_ROLES.ADMIN, email: "admin-b@pressora.test", fullName: "Admin B" });

  orgA = await makeOrg("Org A", "org-a", adminA);
  orgB = await makeOrg("Org B", "org-b", adminB);

  membershipAdminA = await makeMembership({ organization: orgA, user: adminA, role: USER_ROLES.ADMIN });
  membershipEditorA = await makeMembership({ organization: orgA, user: editorA, role: USER_ROLES.EDITOR });
  membershipJournalistA = await makeMembership({ organization: orgA, user: journalistA, role: USER_ROLES.JOURNALIST });
  membershipAdminB = await makeMembership({ organization: orgB, user: adminB, role: USER_ROLES.ADMIN });

  newspaperA = await Newspaper.create({
    organization: orgA._id,
    name: "Paper A",
    slug: "paper-a",
    language: "English",
    createdBy: adminA._id,
  });
  newspaperB = await Newspaper.create({
    organization: orgB._id,
    name: "Paper B",
    slug: "paper-b",
    language: "English",
    createdBy: adminB._id,
  });
  editionA = await Edition.create({
    organization: orgA._id,
    newspaper: newspaperA._id,
    name: "Edition A",
    editionCode: "ED-A-1",
    publicationDate: new Date("2026-01-01T00:00:00.000Z"),
    language: "English",
    createdBy: adminA._id,
  });
  collectionCenterA = await CollectionCenter.create({
    organization: orgA._id,
    name: "Center A",
    code: "CENTER-A",
    createdBy: adminA._id,
  });
  collectionCenterB = await CollectionCenter.create({
    organization: orgB._id,
    name: "Center B",
    code: "CENTER-B",
    createdBy: adminB._id,
  });
});

after(async () => {
  await mongoose.connection.dropDatabase().catch(() => {});
  await mongoose.disconnect();
});

test("scope validation: state scope accepts normalized key and rejects ref/missing key", async () => {
  const ok = await validateScope({
    organizationId: orgA._id,
    scopeType: SCOPE_TYPES.STATE,
    scopeKey: " mh ",
  });
  assert.equal(ok.scopeType, SCOPE_TYPES.STATE);
  assert.equal(ok.scopeKey, "MH");
  assert.equal(ok.scopeRef, null);

  await assert.rejects(
    () => validateScope({ organizationId: orgA._id, scopeType: SCOPE_TYPES.STATE, scopeKey: "" }),
    (err) => err.statusCode === 400
  );
  await assert.rejects(
    () => validateScope({ organizationId: orgA._id, scopeType: SCOPE_TYPES.STATE, scopeKey: "MH", scopeRef: newspaperA._id }),
    (err) => err.statusCode === 400
  );
});

test("scope validation: publication scope requires same-org existing Newspaper ref", async () => {
  const ok = await validateScope({
    organizationId: orgA._id,
    scopeType: SCOPE_TYPES.PUBLICATION,
    scopeRef: newspaperA._id,
  });
  assert.equal(ok.scopeType, SCOPE_TYPES.PUBLICATION);
  assert.equal(String(ok.scopeRef), String(newspaperA._id));

  await assert.rejects(
    () => validateScope({ organizationId: orgA._id, scopeType: SCOPE_TYPES.PUBLICATION, scopeRef: new mongoose.Types.ObjectId() }),
    (err) => err.statusCode === 404
  );
  await assert.rejects(
    () => validateScope({ organizationId: orgA._id, scopeType: SCOPE_TYPES.PUBLICATION, scopeRef: newspaperB._id }),
    (err) => err.statusCode === 403
  );
});

test("scope validation: edition scope requires same-org existing Edition ref", async () => {
  const ok = await validateScope({
    organizationId: orgA._id,
    scopeType: SCOPE_TYPES.EDITION,
    scopeRef: editionA._id,
  });
  assert.equal(String(ok.scopeRef), String(editionA._id));

  await assert.rejects(
    () => validateScope({ organizationId: orgB._id, scopeType: SCOPE_TYPES.EDITION, scopeRef: editionA._id }),
    (err) => err.statusCode === 403
  );
});

test("scope validation: collection center requires a same-organization center", async () => {
  const ok = await validateScope({
    organizationId: orgA._id,
    scopeType: SCOPE_TYPES.COLLECTION_CENTER,
    scopeRef: collectionCenterA._id,
  });
  assert.equal(String(ok.scopeRef), String(collectionCenterA._id));

  await assert.rejects(
    () => validateScope({ organizationId: orgA._id, scopeType: SCOPE_TYPES.COLLECTION_CENTER, scopeRef: new mongoose.Types.ObjectId() }),
    (err) => err.statusCode === 404
  );
  await assert.rejects(
    () => validateScope({ organizationId: orgA._id, scopeType: SCOPE_TYPES.COLLECTION_CENTER, scopeRef: collectionCenterB._id }),
    (err) => err.statusCode === 403
  );
});

test("createScopedAssignment: admin can create valid state/publication/edition assignments for active member", async () => {
  const stateAssignment = await createScopedAssignment({
    organizationId: orgA._id,
    membershipId: membershipEditorA._id,
    role: "StateManager",
    scopeType: SCOPE_TYPES.STATE,
    scopeKey: "MH",
    actorUser: adminA,
  });
  assert.equal(stateAssignment.assignment.scopeType, SCOPE_TYPES.STATE);
  assert.equal(stateAssignment.assignment.scopeKey, "MH");
  assert.equal(String(stateAssignment.assignment.organization), String(orgA._id));
  assert.equal(String(stateAssignment.assignment.membership), String(membershipEditorA._id));
  assert.equal(String(stateAssignment.assignment.assignedBy), String(adminA._id));
  assert.equal(stateAssignment.assignment.status, SCOPED_ASSIGNMENT_STATUSES.ACTIVE);

  const pubAssignment = await createScopedAssignment({
    organizationId: orgA._id,
    membershipId: membershipEditorA._id,
    role: "Auditor",
    scopeType: SCOPE_TYPES.PUBLICATION,
    scopeRef: newspaperA._id,
    actorUser: adminA,
  });
  assert.equal(String(pubAssignment.assignment.scopeRef), String(newspaperA._id));

  const edAssignment = await createScopedAssignment({
    organizationId: orgA._id,
    membershipId: membershipJournalistA._id,
    role: "EditionManager",
    scopeType: SCOPE_TYPES.EDITION,
    scopeRef: editionA._id,
    actorUser: adminA,
  });
  assert.equal(String(edAssignment.assignment.scopeRef), String(editionA._id));
});

test("createScopedAssignment: rejects cross-org membership target", async () => {
  await assert.rejects(
    () =>
      createScopedAssignment({
        organizationId: orgA._id,
        membershipId: membershipAdminB._id,
        role: "StateManager",
        scopeType: SCOPE_TYPES.STATE,
        scopeKey: "DL",
        actorUser: adminA,
      }),
    (err) => err.statusCode === 403
  );
});

test("createScopedAssignment: rejects unauthorized actor and self-assignment", async () => {
  await assert.rejects(
    () =>
      createScopedAssignment({
        organizationId: orgA._id,
        membershipId: membershipJournalistA._id,
        role: "StateManager",
        scopeType: SCOPE_TYPES.STATE,
        scopeKey: "KA",
        actorUser: editorA, // editor lacks ORG_MEMBERS_MANAGE
      }),
    (err) => err.statusCode === 403
  );

  await assert.rejects(
    () =>
      createScopedAssignment({
        organizationId: orgA._id,
        membershipId: membershipAdminA._id,
        role: "StateManager",
        scopeType: SCOPE_TYPES.STATE,
        scopeKey: "KA",
        actorUser: adminA,
      }),
    (err) => err.statusCode === 403 && /yourself/i.test(err.message)
  );
});

test("createScopedAssignment: rejects invalid scope refs and duplicate active assignment", async () => {
  await assert.rejects(
    () =>
      createScopedAssignment({
        organizationId: orgA._id,
        membershipId: membershipEditorA._id,
        role: "StateManager",
        scopeType: SCOPE_TYPES.PUBLICATION,
        scopeRef: newspaperB._id, // other org
        actorUser: adminA,
      }),
    (err) => err.statusCode === 403
  );

  await assert.rejects(
    () =>
      createScopedAssignment({
        organizationId: orgA._id,
        membershipId: membershipEditorA._id,
        role: "StateManager",
        scopeType: SCOPE_TYPES.STATE,
        scopeKey: "MH", // duplicate of earlier
        actorUser: adminA,
      }),
    (err) => err.statusCode === 409
  );
});

test("revokeScopedAssignment: revokes active assignment and prevents cross-org revoke", async () => {
  const created = await createScopedAssignment({
    organizationId: orgA._id,
    membershipId: membershipJournalistA._id,
    role: "Reporter",
    scopeType: SCOPE_TYPES.STATE,
    scopeKey: "GJ",
    actorUser: adminA,
  });

  const revoked = await revokeScopedAssignment({
    organizationId: orgA._id,
    assignmentId: created.assignment._id,
    actorUser: adminA,
  });
  assert.equal(revoked.assignment.status, SCOPED_ASSIGNMENT_STATUSES.INACTIVE);
  assert.ok(revoked.assignment.revokedAt);

  // Cross-org actor cannot revoke orgA assignment
  await assert.rejects(
    () =>
      revokeScopedAssignment({
        organizationId: orgB._id,
        assignmentId: created.assignment._id,
        actorUser: adminB,
      }),
    (err) => err.statusCode === 403 || err.statusCode === 404
  );
});

test("effective scope lookup returns only active matching assignments", async () => {
  const active = await getEffectiveAssignments({
    organizationId: orgA._id,
    userId: editorA._id,
    scopeType: SCOPE_TYPES.STATE,
    scopeKey: "MH",
  });
  assert.equal(active.length, 1);
  assert.equal(active[0].role, "StateManager");

  const none = await getEffectiveAssignments({
    organizationId: orgA._id,
    userId: editorA._id,
    scopeType: SCOPE_TYPES.STATE,
    scopeKey: "GJ",
  });
  assert.equal(none.length, 0);
});

test("hasEffectiveScopeAssignment enforces scope and optional role match", async () => {
  const allowed = await hasEffectiveScopeAssignment({
    organizationId: orgA._id,
    userId: editorA._id,
    scopeType: SCOPE_TYPES.STATE,
    scopeKey: "MH",
    roles: ["StateManager"],
  });
  assert.equal(allowed.allowed, true);

  const deniedRole = await hasEffectiveScopeAssignment({
    organizationId: orgA._id,
    userId: editorA._id,
    scopeType: SCOPE_TYPES.STATE,
    scopeKey: "MH",
    roles: ["EditionManager"],
  });
  assert.equal(deniedRole.allowed, false);

  const deniedScope = await hasEffectiveScopeAssignment({
    organizationId: orgA._id,
    userId: editorA._id,
    scopeType: SCOPE_TYPES.STATE,
    scopeKey: "DL",
    roles: ["StateManager"],
  });
  assert.equal(deniedScope.allowed, false);
});

test("assertResourceScopeAccess: admin bypass preserved, scoped user allowed only in-scope, cross-scope denied", async () => {
  const adminAccess = await assertResourceScopeAccess({
    organizationId: orgA._id,
    actorUser: adminA,
    scopeType: SCOPE_TYPES.PUBLICATION,
    resource: newspaperA,
  });
  assert.equal(adminAccess.allowed, true);
  assert.equal(adminAccess.bypass, "admin");

  // editorA has a publication assignment for newspaperA (created earlier), but NOT for newspaperA2.
  const newspaperA2 = await Newspaper.create({
    organization: orgA._id,
    name: "Paper A2",
    slug: "paper-a2",
    language: "English",
    createdBy: adminA._id,
  });

  await assert.rejects(
    () =>
      assertResourceScopeAccess({
        organizationId: orgA._id,
        actorUser: editorA,
        scopeType: SCOPE_TYPES.PUBLICATION,
        resource: newspaperA2,
        roles: ["Auditor"],
      }),
    (err) => err.statusCode === 403
  );

  const scopedAccess = await assertResourceScopeAccess({
    organizationId: orgA._id,
    actorUser: editorA,
    scopeType: SCOPE_TYPES.PUBLICATION,
    resource: newspaperA,
    roles: ["Auditor"],
  });
  assert.equal(scopedAccess.allowed, true);
  assert.equal(scopedAccess.bypass, null);
});

test("listScopedAssignments is org-scoped and requires membership view permission", async () => {
  const list = await listScopedAssignments({ organizationId: orgA._id, actorUser: adminA });
  assert.ok(Array.isArray(list));
  assert.ok(list.length >= 1);
  assert.ok(list.every((a) => String(a.organization) === String(orgA._id)));

  // user from orgB cannot list orgA assignments
  await assert.rejects(
    () => listScopedAssignments({ organizationId: orgA._id, actorUser: adminB }),
    (err) => err.statusCode === 403
  );
});

test("legacy role permissions remain unchanged and new roles remain deny-by-default", () => {
  assert.equal(roleHasPermission(USER_ROLES.ADMIN, PERMISSIONS.ORG_MEMBERS_MANAGE), true);
  assert.equal(roleHasPermission(USER_ROLES.EDITOR, PERMISSIONS.ARTICLES_APPROVE), true);
  assert.equal(roleHasPermission(USER_ROLES.JOURNALIST, PERMISSIONS.ARTICLES_CREATE), true);
  assert.equal(roleHasPermission(USER_ROLES.JOURNALIST, PERMISSIONS.ARTICLES_APPROVE), false);
  assert.equal(roleHasPermission("StateManager", PERMISSIONS.ORG_MEMBERS_MANAGE), false);
  assert.equal(roleHasPermission("EditionManager", PERMISSIONS.ARTICLES_APPROVE), false);
});
test("createScopedAssignment: rejects inactive membership target and invalid role", async () => {
  const inactiveUser = await User.create({
    fullName: "Inactive User",
    email: "inactive-a@pressora.test",
    passwordHash: "hashed-password",
    role: USER_ROLES.JOURNALIST,
    status: "active",
    isEmailVerified: true,
  });
  const inactiveMembership = await OrganizationMembership.create({
    organization: orgA._id,
    user: inactiveUser._id,
    role: USER_ROLES.JOURNALIST,
    status: MEMBERSHIP_STATUSES.SUSPENDED,
  });

  await assert.rejects(
    () =>
      createScopedAssignment({
        organizationId: orgA._id,
        membershipId: inactiveMembership._id,
        role: "Reporter",
        scopeType: SCOPE_TYPES.STATE,
        scopeKey: "TN",
        actorUser: adminA,
      }),
    (err) => err.statusCode === 400
  );

  await assert.rejects(
    () =>
      createScopedAssignment({
        organizationId: orgA._id,
        membershipId: membershipJournalistA._id,
        role: "NotARealRole",
        scopeType: SCOPE_TYPES.STATE,
        scopeKey: "TN",
        actorUser: adminA,
      }),
    (err) => err.statusCode === 400
  );
});
