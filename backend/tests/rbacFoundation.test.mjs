import assert from "node:assert/strict";
import { test } from "node:test";
import { validationResult } from "express-validator";

import {
  ASSIGNABLE_ORG_ROLES,
  LEGACY_ORG_ROLES,
  ORG_MEMBERSHIP_ROLES,
  USER_ROLES,
  getDashboardPathForRole,
  getRoleLabel,
  isValidOrgRole,
} from "../src/config/roles.js";
import {
  PERMISSIONS,
  ROLE_PERMISSIONS,
  getPermissionsForRole,
  roleHasPermission,
} from "../src/config/permissions.js";
import OrganizationMembership from "../src/models/OrganizationMembership.js";
import OrganizationInvitation from "../src/models/OrganizationInvitation.js";
import User from "../src/models/User.js";
import { validateRoleUpdate } from "../src/middlewares/validationMiddleware.js";

test("legacy roles remain canonical and valid", () => {
  assert.deepEqual(LEGACY_ORG_ROLES, ["Admin", "Editor", "Journalist"]);
  assert.equal(USER_ROLES.ADMIN, "Admin");
  assert.equal(USER_ROLES.EDITOR, "Editor");
  assert.equal(USER_ROLES.JOURNALIST, "Journalist");
  for (const role of LEGACY_ORG_ROLES) {
    assert.equal(isValidOrgRole(role), true);
  }
});

test("org role registry includes planned panel roles additively", () => {
  const expected = [
    "Admin",
    "Editor",
    "Journalist",
    "StateManager",
    "EditionManager",
    "ChiefEditor",
    "Reporter",
    "Designer",
    "PrepressOperator",
    "VerificationOfficer",
    "VerificationSupervisor",
    "AdvertisingManager",
    "CollectionManager",
    "CollectionOperator",
    "DrawOfficer",
    "Auditor",
  ];
  assert.deepEqual(ORG_MEMBERSHIP_ROLES, expected);
  assert.deepEqual(ASSIGNABLE_ORG_ROLES, expected);
  assert.equal(getRoleLabel("ChiefEditor"), "Chief Editor");
});

test("legacy permission mappings are preserved exactly for Admin/Editor/Journalist", () => {
  assert.ok(roleHasPermission("Admin", PERMISSIONS.ORG_SETTINGS_MANAGE));
  assert.ok(roleHasPermission("Admin", PERMISSIONS.ARTICLES_PUBLISH));
  assert.ok(roleHasPermission("Admin", PERMISSIONS.VERIFICATION_OVERRIDE));
  assert.ok(roleHasPermission("Admin", PERMISSIONS.EDITIONS_PUBLISH));

  assert.ok(roleHasPermission("Editor", PERMISSIONS.ARTICLES_APPROVE));
  assert.ok(roleHasPermission("Editor", PERMISSIONS.ARTICLES_PUBLISH));
  assert.ok(roleHasPermission("Editor", PERMISSIONS.VERIFICATION_SIGNOFF));
  assert.equal(roleHasPermission("Editor", PERMISSIONS.ORG_SETTINGS_MANAGE), false);
  assert.equal(roleHasPermission("Editor", PERMISSIONS.ORG_MEMBERS_MANAGE), false);
  assert.equal(roleHasPermission("Editor", PERMISSIONS.EDITIONS_PUBLISH), false);

  assert.ok(roleHasPermission("Journalist", PERMISSIONS.ARTICLES_CREATE));
  assert.ok(roleHasPermission("Journalist", PERMISSIONS.ARTICLES_EDIT_OWN));
  assert.ok(roleHasPermission("Journalist", PERMISSIONS.ARTICLES_SUBMIT));
  assert.ok(roleHasPermission("Journalist", PERMISSIONS.VERIFICATION_VIEW));
  assert.ok(roleHasPermission("Journalist", PERMISSIONS.VERIFICATION_RUN));
  assert.equal(roleHasPermission("Journalist", PERMISSIONS.ARTICLES_APPROVE), false);
  assert.equal(roleHasPermission("Journalist", PERMISSIONS.ORG_SETTINGS_MANAGE), false);
  assert.equal(roleHasPermission("Journalist", PERMISSIONS.VERIFICATION_SIGNOFF), false);
});

test("implemented panel roles receive explicit permissions; unknown roles remain denied", () => {
  const implementedPanelRoles = [
    "StateManager",
    "EditionManager",
    "ChiefEditor",
    "Reporter",
    "Designer",
    "PrepressOperator",
    "VerificationOfficer",
    "VerificationSupervisor",
    "AdvertisingManager",
    "CollectionManager",
    "CollectionOperator",
    "DrawOfficer",
    "Auditor",
  ];
  const newRoles = ORG_MEMBERSHIP_ROLES.filter((r) => !LEGACY_ORG_ROLES.includes(r));
  assert.ok(newRoles.length > 0);
  for (const role of newRoles.filter((r) => !implementedPanelRoles.includes(r))) {
    assert.deepEqual(getPermissionsForRole(role), []);
    assert.equal(roleHasPermission(role, PERMISSIONS.ORG_SETTINGS_MANAGE), false);
    assert.equal(roleHasPermission(role, PERMISSIONS.ORG_MEMBERS_MANAGE), false);
    assert.equal(roleHasPermission(role, PERMISSIONS.ARTICLES_APPROVE), false);
    assert.equal(roleHasPermission(role, PERMISSIONS.ARTICLES_PUBLISH), false);
    assert.equal(roleHasPermission(role, PERMISSIONS.VERIFICATION_OVERRIDE), false);
    assert.equal(roleHasPermission(role, PERMISSIONS.NEWSPAPERS_VIEW), false);
    assert.equal(roleHasPermission(role, PERMISSIONS.EDITIONS_VIEW), false);
  }
  assert.equal(roleHasPermission("UnknownRole", PERMISSIONS.ARTICLES_CREATE), false);
  assert.ok(getPermissionsForRole("AdvertisingManager").length > 0);
  assert.ok(getPermissionsForRole("CollectionManager").length > 0);
  assert.ok(getPermissionsForRole("VerificationOfficer").length > 0);
  assert.ok(getPermissionsForRole("VerificationSupervisor").length > 0);
  assert.ok(getPermissionsForRole("DrawOfficer").length > 0);
  assert.ok(getPermissionsForRole("Auditor").length > 0);
});

test("ChiefEditor has explicit editorial permissions but no admin/publish/owner powers", () => {
  assert.ok(roleHasPermission("ChiefEditor", PERMISSIONS.ORG_MEMBERS_VIEW));
  assert.ok(roleHasPermission("ChiefEditor", PERMISSIONS.ORG_ACTIVITY_VIEW));
  assert.ok(roleHasPermission("ChiefEditor", PERMISSIONS.ARTICLES_ASSIGN));
  assert.ok(roleHasPermission("ChiefEditor", PERMISSIONS.ARTICLES_REVIEW));
  assert.ok(roleHasPermission("ChiefEditor", PERMISSIONS.ARTICLES_APPROVE));
  assert.ok(roleHasPermission("ChiefEditor", PERMISSIONS.VERIFICATION_SIGNOFF));
  // Must not gain owner/admin/platform-level or publish/delete powers
  assert.equal(roleHasPermission("ChiefEditor", PERMISSIONS.ORG_SETTINGS_MANAGE), false);
  assert.equal(roleHasPermission("ChiefEditor", PERMISSIONS.ORG_MEMBERS_MANAGE), false);
  assert.equal(roleHasPermission("ChiefEditor", PERMISSIONS.ORG_ASSIGN_ADMIN), false);
  assert.equal(roleHasPermission("ChiefEditor", PERMISSIONS.ARTICLES_PUBLISH), false);
  assert.equal(roleHasPermission("ChiefEditor", PERMISSIONS.SOURCES_DELETE), false);
  assert.equal(roleHasPermission("ChiefEditor", PERMISSIONS.AI_CONFIGURE), false);
  assert.equal(roleHasPermission("ChiefEditor", PERMISSIONS.MEDIA_DELETE), false);
  assert.equal(roleHasPermission("ChiefEditor", PERMISSIONS.EDITIONS_PUBLISH), false);
});

test("scoped panel roles receive only explicit state/edition capabilities", () => {
  assert.equal(roleHasPermission("StateManager", PERMISSIONS.STATE_PUBLICATIONS_VIEW), true);
  assert.equal(roleHasPermission("StateManager", PERMISSIONS.STATE_PUBLICATIONS_MANAGE), true);
  assert.equal(roleHasPermission("StateManager", PERMISSIONS.ASSIGNED_EDITIONS_VIEW), true);
  assert.equal(roleHasPermission("StateManager", PERMISSIONS.ASSIGNED_EDITIONS_MANAGE), true);
  assert.equal(roleHasPermission("EditionManager", PERMISSIONS.ASSIGNED_EDITIONS_VIEW), true);
  assert.equal(roleHasPermission("EditionManager", PERMISSIONS.ASSIGNED_EDITIONS_MANAGE), true);
  assert.equal(roleHasPermission("EditionManager", PERMISSIONS.STATE_PUBLICATIONS_VIEW), false);
  assert.equal(roleHasPermission("EditionManager", PERMISSIONS.NEWSPAPERS_VIEW), false);
  assert.equal(roleHasPermission("EditionManager", PERMISSIONS.EDITIONS_APPROVE), false);
  assert.equal(roleHasPermission("EditionManager", PERMISSIONS.EDITIONS_PUBLISH), false);
  assert.equal(roleHasPermission("StateManager", PERMISSIONS.EDITIONS_APPROVE), false);
  assert.equal(roleHasPermission("StateManager", PERMISSIONS.EDITIONS_PUBLISH), false);
  assert.equal(roleHasPermission("StateManager", PERMISSIONS.ORG_MEMBERS_MANAGE), false);
  assert.equal(roleHasPermission("EditionManager", PERMISSIONS.ORG_MEMBERS_VIEW), false);
});

test("membership and invitation schemas accept legacy and new org roles", () => {
  const membershipRoleEnum = OrganizationMembership.schema.path("role").enumValues;
  const invitationRoleEnum = OrganizationInvitation.schema.path("role").enumValues;
  for (const role of ORG_MEMBERSHIP_ROLES) {
    assert.ok(membershipRoleEnum.includes(role), `membership missing role ${role}`);
    assert.ok(invitationRoleEnum.includes(role), `invitation missing role ${role}`);
  }
  assert.equal(membershipRoleEnum.includes("PlatformSuperAdmin"), false);
  assert.equal(invitationRoleEnum.includes("Reader"), false);
});

test("organization member role validation accepts only assignable membership roles", async () => {
  for (const role of ["Designer", "PrepressOperator", "AdvertisingManager"]) {
    const req = {
      params: { userId: "507f1f77bcf86cd799439011" },
      body: { role },
    };
    await validateRoleUpdate[0].run(req);
    await validateRoleUpdate[1].run(req);
    assert.equal(validationResult(req).isEmpty(), true, `${role} should be assignable`);
  }

  for (const role of ["Reader", "Participant", "PlatformSuperAdmin"]) {
    const req = {
      params: { userId: "507f1f77bcf86cd799439011" },
      body: { role },
    };
    await validateRoleUpdate[0].run(req);
    await validateRoleUpdate[1].run(req);
    assert.equal(validationResult(req).isEmpty(), false, `${role} must not be assignable`);
  }
});

test("user schema remains legacy-global-role only", () => {
  const userRoleEnum = User.schema.path("role").enumValues;
  assert.deepEqual(userRoleEnum, ["Admin", "Editor", "Journalist"]);
});

test("dashboard path mapping preserves legacy routes and safely falls back", () => {
  assert.equal(getDashboardPathForRole("Admin"), "/dashboard/admin");
  assert.equal(getDashboardPathForRole("Editor"), "/dashboard/editor");
  assert.equal(getDashboardPathForRole("Journalist"), "/dashboard/journalist");
  assert.equal(getDashboardPathForRole("ChiefEditor"), "/dashboard/chief-editor");
  assert.equal(getDashboardPathForRole("Reporter"), "/dashboard/reporter");
  assert.equal(getDashboardPathForRole("StateManager"), "/dashboard/state-manager");
  assert.equal(getDashboardPathForRole("EditionManager"), "/dashboard/edition-manager");
  assert.equal(getDashboardPathForRole("Designer"), "/dashboard/designer");
  assert.equal(getDashboardPathForRole("PrepressOperator"), "/dashboard/prepress");
  assert.equal(getDashboardPathForRole("AdvertisingManager"), "/dashboard/advertising");
  assert.equal(getDashboardPathForRole("CollectionManager"), "/dashboard/collection-manager");
  assert.equal(getDashboardPathForRole("CollectionOperator"), "/dashboard/collection-operator");
  assert.equal(getDashboardPathForRole("VerificationOfficer"), "/dashboard/verification-officer");
  assert.equal(getDashboardPathForRole("VerificationSupervisor"), "/dashboard/verification-supervisor");
  assert.equal(getDashboardPathForRole("DrawOfficer"), "/dashboard/draw-officer");
  assert.equal(getDashboardPathForRole("Auditor"), "/dashboard/auditor");
  assert.equal(getDashboardPathForRole("UnknownRole"), "/dashboard/journalist");
  assert.equal(getDashboardPathForRole(undefined), "/dashboard/journalist");
});


test("Reporter has explicit own-article permissions but no editorial/admin/publish powers", () => {
  assert.ok(roleHasPermission("Reporter", PERMISSIONS.ARTICLES_CREATE));
  assert.ok(roleHasPermission("Reporter", PERMISSIONS.ARTICLES_EDIT_OWN));
  assert.ok(roleHasPermission("Reporter", PERMISSIONS.ARTICLES_SUBMIT));
  assert.ok(roleHasPermission("Reporter", PERMISSIONS.MEDIA_VIEW));
  assert.ok(roleHasPermission("Reporter", PERMISSIONS.MEDIA_UPLOAD));
  assert.ok(roleHasPermission("Reporter", PERMISSIONS.NEWSPAPERS_VIEW));
  assert.equal(roleHasPermission("Reporter", PERMISSIONS.ARTICLES_ASSIGN), false);
  assert.equal(roleHasPermission("Reporter", PERMISSIONS.ARTICLES_REVIEW), false);
  assert.equal(roleHasPermission("Reporter", PERMISSIONS.ARTICLES_APPROVE), false);
  assert.equal(roleHasPermission("Reporter", PERMISSIONS.ARTICLES_PUBLISH), false);
  assert.equal(roleHasPermission("Reporter", PERMISSIONS.ORG_MEMBERS_VIEW), false);
  assert.equal(roleHasPermission("Reporter", PERMISSIONS.ORG_SETTINGS_MANAGE), false);
});


test("Designer has scoped design permissions but no admin/article approval/publish powers", () => {
  assert.ok(roleHasPermission("Designer", PERMISSIONS.SCOPED_ASSIGNMENTS_VIEW_OWN));
  assert.ok(roleHasPermission("Designer", PERMISSIONS.ASSIGNED_EDITIONS_VIEW));
  assert.ok(roleHasPermission("Designer", PERMISSIONS.ASSIGNED_PAGES_MANAGE));
  assert.ok(roleHasPermission("Designer", PERMISSIONS.PRODUCTION_REPORTS_VIEW));
  assert.equal(roleHasPermission("Designer", PERMISSIONS.PRODUCTION_CHECK_RUN), false);
  assert.equal(roleHasPermission("Designer", PERMISSIONS.PRODUCTION_ISSUES_REPORT), false);
  assert.ok(roleHasPermission("Designer", PERMISSIONS.EDITIONS_VIEW));
  assert.ok(roleHasPermission("Designer", PERMISSIONS.NEWSPAPERS_VIEW));
  assert.ok(roleHasPermission("Designer", PERMISSIONS.MEDIA_VIEW));
  assert.equal(roleHasPermission("Designer", PERMISSIONS.EDITIONS_MANAGE), false);
  assert.equal(roleHasPermission("Designer", PERMISSIONS.EDITIONS_APPROVE), false);
  assert.equal(roleHasPermission("Designer", PERMISSIONS.EDITIONS_PUBLISH), false);
  assert.equal(roleHasPermission("Designer", PERMISSIONS.ARTICLES_APPROVE), false);
  assert.equal(roleHasPermission("Designer", PERMISSIONS.ARTICLES_PUBLISH), false);
  assert.equal(roleHasPermission("Designer", PERMISSIONS.ORG_SETTINGS_MANAGE), false);
  assert.equal(roleHasPermission("Designer", PERMISSIONS.ORG_MEMBERS_MANAGE), false);
});

test("PrepressOperator has scoped print-readiness permissions but no editorial/publish/layout mutation powers", () => {
  assert.ok(roleHasPermission("PrepressOperator", PERMISSIONS.SCOPED_ASSIGNMENTS_VIEW_OWN));
  assert.ok(roleHasPermission("PrepressOperator", PERMISSIONS.ASSIGNED_EDITIONS_VIEW));
  assert.ok(roleHasPermission("PrepressOperator", PERMISSIONS.EDITIONS_VIEW));
  assert.ok(roleHasPermission("PrepressOperator", PERMISSIONS.PRODUCTION_REPORTS_VIEW));
  assert.ok(roleHasPermission("PrepressOperator", PERMISSIONS.PRODUCTION_CHECK_RUN));
  assert.ok(roleHasPermission("PrepressOperator", PERMISSIONS.PRODUCTION_ISSUES_REPORT));
  assert.ok(roleHasPermission("PrepressOperator", PERMISSIONS.NEWSPAPERS_VIEW));
  assert.ok(roleHasPermission("PrepressOperator", PERMISSIONS.MEDIA_VIEW));
  assert.equal(roleHasPermission("PrepressOperator", PERMISSIONS.ASSIGNED_PAGES_MANAGE), false);
  assert.equal(roleHasPermission("PrepressOperator", PERMISSIONS.EDITIONS_MANAGE), false);
  assert.equal(roleHasPermission("PrepressOperator", PERMISSIONS.EDITIONS_PUBLISH), false);
  assert.equal(roleHasPermission("PrepressOperator", PERMISSIONS.ARTICLES_APPROVE), false);
  assert.equal(roleHasPermission("PrepressOperator", PERMISSIONS.ARTICLES_PUBLISH), false);
  assert.equal(roleHasPermission("PrepressOperator", PERMISSIONS.ORG_SETTINGS_MANAGE), false);
});

test("remaining newsroom panels use distinct least-privilege permissions", () => {
  assert.ok(roleHasPermission("AdvertisingManager", PERMISSIONS.ADVERTISING_VIEW));
  assert.ok(roleHasPermission("AdvertisingManager", PERMISSIONS.ADVERTISING_CAMPAIGNS_MANAGE));
  assert.equal(roleHasPermission("AdvertisingManager", PERMISSIONS.ARTICLES_APPROVE), false);
  assert.equal(roleHasPermission("AdvertisingManager", PERMISSIONS.ARTICLES_PUBLISH), false);
  assert.equal(roleHasPermission("AdvertisingManager", PERMISSIONS.ORG_SETTINGS_MANAGE), false);

  assert.ok(roleHasPermission("CollectionManager", PERMISSIONS.COLLECTION_SUBMISSIONS_ASSIGN));
  assert.equal(roleHasPermission("CollectionManager", PERMISSIONS.COLLECTION_CENTERS_MANAGE), false);
  assert.ok(roleHasPermission("CollectionOperator", PERMISSIONS.COLLECTION_SUBMISSIONS_CREATE));
  assert.equal(roleHasPermission("CollectionOperator", PERMISSIONS.COLLECTION_SUBMISSIONS_MANAGE), false);
  assert.equal(roleHasPermission("CollectionOperator", PERMISSIONS.COLLECTION_SUBMISSIONS_ASSIGN), false);

  assert.ok(roleHasPermission("VerificationOfficer", PERMISSIONS.VERIFICATION_REVIEW));
  assert.equal(roleHasPermission("VerificationOfficer", PERMISSIONS.VERIFICATION_ASSIGN), false);
  assert.equal(roleHasPermission("VerificationOfficer", PERMISSIONS.VERIFICATION_SIGNOFF), false);
  assert.ok(roleHasPermission("VerificationSupervisor", PERMISSIONS.VERIFICATION_ASSIGN));
  assert.ok(roleHasPermission("VerificationSupervisor", PERMISSIONS.VERIFICATION_SIGNOFF));
  for (const role of ["VerificationOfficer", "VerificationSupervisor"]) {
    assert.equal(roleHasPermission(role, PERMISSIONS.ARTICLES_APPROVE), false);
    assert.equal(roleHasPermission(role, PERMISSIONS.ARTICLES_PUBLISH), false);
  }

  assert.deepEqual(getPermissionsForRole("DrawOfficer"), [PERMISSIONS.DRAW_ASSIGNMENTS_VIEW_OWN]);
  assert.deepEqual(getPermissionsForRole("Auditor"), [PERMISSIONS.AUDIT_HISTORY_VIEW]);
});

test("Reader and Participant remain outside newsroom identity and membership role enums", async () => {
  const { AUDIENCE_ROLE_PERMISSIONS } = await import("../src/config/permissions.js");
  assert.deepEqual(Object.keys(AUDIENCE_ROLE_PERMISSIONS), ["Reader", "Participant"]);
  assert.equal(ORG_MEMBERSHIP_ROLES.includes("Reader"), false);
  assert.equal(ORG_MEMBERSHIP_ROLES.includes("Participant"), false);
  assert.equal(User.schema.path("role").enumValues.includes("Reader"), false);
  assert.equal(User.schema.path("role").enumValues.includes("Participant"), false);
});
test("ROLE_PERMISSIONS covers every assignable org role", () => {
  for (const role of ORG_MEMBERSHIP_ROLES) {
    assert.ok(Object.prototype.hasOwnProperty.call(ROLE_PERMISSIONS, role), role);
  }
});
