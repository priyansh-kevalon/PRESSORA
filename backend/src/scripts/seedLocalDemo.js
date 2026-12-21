import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import mongoose from "mongoose";

const LOCAL_MONGODB_URI =
  "mongodb://127.0.0.1:27017/pressora_local_demo";
const DATABASE_NAME = "pressora_local_demo";
const ORGANIZATION_SLUG = "pressora-local-demo";
const SEED_ID = "pressora-local-demo-v1";
const USER_MARKER = "PRESSORA Local Demo/";
const REPORT_FILE = "local-demo-credentials.json";
const APP_URL = "http://localhost:5173";

process.env.NODE_ENV = "development";
process.env.MONGODB_URI = LOCAL_MONGODB_URI;

const [
  { ORG_ROLE_KEYS, USER_ROLES },
  { default: AudienceAccount, AUDIENCE_ACCOUNT_TYPES },
  { default: CollectionCenter },
  { default: Edition, EDITION_STATUSES },
  { default: EditorialActivity },
  { default: Newspaper, NEWSPAPER_STATUSES },
  { default: Organization, ORGANIZATION_STATUSES },
  { default: OrganizationMembership, MEMBERSHIP_STATUSES },
  { default: PlatformAuditLog },
  { default: PlatformSuperAdmin },
  { default: ScopedAssignment },
  { default: User },
] = await Promise.all([
  import("../config/roles.js"),
  import("../models/AudienceAccount.js"),
  import("../models/CollectionCenter.js"),
  import("../models/Edition.js"),
  import("../models/EditorialActivity.js"),
  import("../models/Newspaper.js"),
  import("../models/Organization.js"),
  import("../models/OrganizationMembership.js"),
  import("../models/PlatformAuditLog.js"),
  import("../models/PlatformSuperAdmin.js"),
  import("../models/ScopedAssignment.js"),
  import("../models/User.js"),
]);

const accountDefinitions = [
  {
    key: "owner",
    email: "demo.admin@pressora.test",
    fullName: "PRESSORA Demo Publisher Owner",
    jobTitle: `${USER_MARKER}Admin / Publisher Owner`,
    role: ORG_ROLE_KEYS.ADMIN,
    reportRole: "Admin / Publisher Owner",
    panelPath: "/dashboard/admin",
    additionalPanelPath: "/dashboard/organization-owner",
  },
  {
    key: "editor",
    email: "demo.editor@pressora.test",
    fullName: "PRESSORA Demo Editor",
    jobTitle: `${USER_MARKER}Editor`,
    role: ORG_ROLE_KEYS.EDITOR,
    reportRole: "Editor",
    panelPath: "/dashboard/editor",
  },
  {
    key: "journalist",
    email: "demo.journalist@pressora.test",
    fullName: "PRESSORA Demo Journalist",
    jobTitle: `${USER_MARKER}Journalist`,
    role: ORG_ROLE_KEYS.JOURNALIST,
    reportRole: "Journalist",
    panelPath: "/dashboard/journalist",
  },
  {
    key: "stateManager",
    email: "demo.state-manager@pressora.test",
    fullName: "PRESSORA Demo State Manager",
    jobTitle: `${USER_MARKER}StateManager`,
    role: ORG_ROLE_KEYS.STATE_MANAGER,
    reportRole: "StateManager",
    panelPath: "/dashboard/state-manager",
  },
  {
    key: "editionManager",
    email: "demo.edition-manager@pressora.test",
    fullName: "PRESSORA Demo Edition Manager",
    jobTitle: `${USER_MARKER}EditionManager`,
    role: ORG_ROLE_KEYS.EDITION_MANAGER,
    reportRole: "EditionManager",
    panelPath: "/dashboard/edition-manager",
  },
  {
    key: "chiefEditor",
    email: "demo.chief-editor@pressora.test",
    fullName: "PRESSORA Demo Chief Editor",
    jobTitle: `${USER_MARKER}ChiefEditor`,
    role: ORG_ROLE_KEYS.CHIEF_EDITOR,
    reportRole: "ChiefEditor",
    panelPath: "/dashboard/chief-editor",
  },
  {
    key: "reporter",
    email: "demo.reporter@pressora.test",
    fullName: "PRESSORA Demo Reporter",
    jobTitle: `${USER_MARKER}Reporter`,
    role: ORG_ROLE_KEYS.REPORTER,
    reportRole: "Reporter",
    panelPath: "/dashboard/reporter",
  },
  {
    key: "designer",
    email: "demo.designer@pressora.test",
    fullName: "PRESSORA Demo Designer",
    jobTitle: `${USER_MARKER}Designer`,
    role: ORG_ROLE_KEYS.DESIGNER,
    reportRole: "Designer",
    panelPath: "/dashboard/designer",
  },
  {
    key: "prepressOperator",
    email: "demo.prepress@pressora.test",
    fullName: "PRESSORA Demo Prepress Operator",
    jobTitle: `${USER_MARKER}PrepressOperator`,
    role: ORG_ROLE_KEYS.PREPRESS_OPERATOR,
    reportRole: "PrepressOperator",
    panelPath: "/dashboard/prepress",
  },
  {
    key: "advertisingManager",
    email: "demo.advertising@pressora.test",
    fullName: "PRESSORA Demo Advertising Manager",
    jobTitle: `${USER_MARKER}AdvertisingManager`,
    role: ORG_ROLE_KEYS.ADVERTISING_MANAGER,
    reportRole: "AdvertisingManager",
    panelPath: "/dashboard/advertising",
  },
  {
    key: "collectionManager",
    email: "demo.collection-manager@pressora.test",
    fullName: "PRESSORA Demo Collection Center Manager",
    jobTitle: `${USER_MARKER}CollectionManager`,
    role: ORG_ROLE_KEYS.COLLECTION_MANAGER,
    reportRole: "CollectionManager",
    panelPath: "/dashboard/collection-manager",
  },
  {
    key: "collectionOperator",
    email: "demo.collection-operator@pressora.test",
    fullName: "PRESSORA Demo Collection Center Operator",
    jobTitle: `${USER_MARKER}CollectionOperator`,
    role: ORG_ROLE_KEYS.COLLECTION_OPERATOR,
    reportRole: "CollectionOperator",
    panelPath: "/dashboard/collection-operator",
  },
  {
    key: "verificationOfficer",
    email: "demo.verification-officer@pressora.test",
    fullName: "PRESSORA Demo Verification Officer",
    jobTitle: `${USER_MARKER}VerificationOfficer`,
    role: ORG_ROLE_KEYS.VERIFICATION_OFFICER,
    reportRole: "VerificationOfficer",
    panelPath: "/dashboard/verification-officer",
  },
  {
    key: "verificationSupervisor",
    email: "demo.verification-supervisor@pressora.test",
    fullName: "PRESSORA Demo Verification Supervisor",
    jobTitle: `${USER_MARKER}VerificationSupervisor`,
    role: ORG_ROLE_KEYS.VERIFICATION_SUPERVISOR,
    reportRole: "VerificationSupervisor",
    panelPath: "/dashboard/verification-supervisor",
  },
  {
    key: "drawOfficer",
    email: "demo.draw-officer@pressora.test",
    fullName: "PRESSORA Demo Draw Officer",
    jobTitle: `${USER_MARKER}DrawOfficer`,
    role: ORG_ROLE_KEYS.DRAW_OFFICER,
    reportRole: "DrawOfficer",
    panelPath: "/dashboard/draw-officer",
  },
  {
    key: "auditor",
    email: "demo.auditor@pressora.test",
    fullName: "PRESSORA Demo Auditor",
    jobTitle: `${USER_MARKER}Auditor`,
    role: ORG_ROLE_KEYS.AUDITOR,
    reportRole: "Auditor",
    panelPath: "/dashboard/auditor",
  },
  {
    key: "platformAdmin",
    email: "demo.platform-admin@pressora.test",
    fullName: "PRESSORA Demo Platform Super Admin",
    jobTitle: `${USER_MARKER}Platform Super Admin`,
    role: null,
    reportRole: "Platform Super Admin",
    panelPath: "/platform/super-admin",
  },
];

const audienceDefinitions = [
  {
    key: "reader",
    email: "demo.reader@pressora.test",
    fullName: "PRESSORA Demo Reader",
    accountType: "Reader",
    reportRole: "Reader",
    panelPath: "/dashboard/reader",
    loginPath: "/reader/login",
  },
  {
    key: "participant",
    email: "demo.participant@pressora.test",
    fullName: "PRESSORA Demo Participant",
    accountType: "Participant",
    reportRole: "Participant",
    panelPath: "/dashboard/participant",
    loginPath: "/reader/login",
  },
];

const allAccountDefinitions = [...accountDefinitions, ...audienceDefinitions];
const unsupportedRoles = [];

const idOf = (value) => value?._id?.toString?.() || value?.toString?.() || "";
const sameId = (left, right) => idOf(left) === idOf(right);
const reportDirectory = path.join(
  process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"),
  "PRESSORA"
);
const reportPath = path.join(reportDirectory, REPORT_FILE);

const assertLocalDatabaseUri = () => {
  const parsed = new URL(LOCAL_MONGODB_URI);
  if (
    parsed.protocol !== "mongodb:" ||
    parsed.hostname !== "127.0.0.1" ||
    parsed.port !== "27017" ||
    parsed.pathname !== `/${DATABASE_NAME}` ||
    parsed.username ||
    parsed.password
  ) {
    throw new Error("Local demo setup is restricted to its dedicated loopback database.");
  }
};

const generateUniquePassword = (usedPasswords = new Set()) => {
  let candidate;
  do {
    candidate = `P!${crypto.randomBytes(32).toString("base64url")}`;
  } while (usedPasswords.has(candidate));
  usedPasswords.add(candidate);
  return candidate;
};

const formatReportAccountEntry = (account, password) => ({
  key: account.key,
  email: account.email,
  password,
  role: account.reportRole,
  membershipRole: account.role ?? null,
  ...(account.accountType ? { audienceAccountType: account.accountType } : {}),
  ...(account.loginPath ? { loginUrl: `${APP_URL}${account.loginPath}` } : {}),
  panelUrl: `${APP_URL}${account.panelPath}`,
  ...(account.additionalPanelPath
    ? {
        additionalPanelUrl: `${APP_URL}${account.additionalPanelPath}`,
      }
    : {}),
});

const secureCredentialsReport = () => {
  if (process.platform !== "win32") return;

  const account = execFileSync("whoami", [], { encoding: "utf8" }).trim();
  execFileSync(
    "icacls",
    [
      reportPath,
      "/inheritance:r",
      "/grant:r",
      `${account}:(F)`,
      "*S-1-5-18:(F)",
      "*S-1-5-32-544:(F)",
    ],
    { stdio: "ignore" }
  );
};

const validateCredentialsReport = (report, definitions = allAccountDefinitions) => {
  if (
    report?.organization?.slug !== ORGANIZATION_SLUG ||
    !Array.isArray(report.accounts)
  ) {
    throw new Error("The existing local credentials report has an unexpected format.");
  }

  for (const account of definitions) {
    const entry = report.accounts.find((item) => item.key === account.key);
    if (
      entry?.email !== account.email ||
      typeof entry.password !== "string" ||
      entry.password.length < 10 ||
      entry.role !== account.reportRole ||
      entry.panelUrl !== `${APP_URL}${account.panelPath}`
    ) {
      throw new Error(
        "The existing local credentials report does not match this demo setup."
      );
    }
  }
  return report;
};

const writeCredentialsReportFile = (report, { exclusive = false } = {}) => {
  fs.mkdirSync(reportDirectory, { recursive: true });
  fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, {
    encoding: "utf8",
    flag: exclusive ? "wx" : "w",
    mode: 0o600,
  });
  try {
    secureCredentialsReport();
  } catch (error) {
    if (exclusive && fs.existsSync(reportPath)) {
      fs.unlinkSync(reportPath);
    }
    throw new Error(
      `Could not restrict access to the local credentials report: ${error.message}`
    );
  }
};

const loadOrCreateCredentials = async (seedCollection) => {
  if (fs.existsSync(reportPath)) {
    const existingReport = JSON.parse(fs.readFileSync(reportPath, "utf8"));
    if (
      existingReport?.organization?.slug !== ORGANIZATION_SLUG ||
      !Array.isArray(existingReport.accounts)
    ) {
      throw new Error("The existing local credentials report has an unexpected format.");
    }

    const existingEntriesByKey = new Map();
    const usedPasswords = new Set();
    for (const entry of existingReport.accounts) {
      if (
        !entry?.key ||
        typeof entry.email !== "string" ||
        typeof entry.password !== "string" ||
        entry.password.length < 10
      ) {
        throw new Error(
          "An existing entry in the local credentials report is malformed."
        );
      }
      if (usedPasswords.has(entry.password)) {
        throw new Error("Duplicate password detected in existing credentials report.");
      }
      usedPasswords.add(entry.password);
      existingEntriesByKey.set(entry.key, entry);
    }

    const missingDefs = allAccountDefinitions.filter(
      (account) => !existingEntriesByKey.has(account.key)
    );
    if (missingDefs.length === 0) {
      validateCredentialsReport(existingReport, allAccountDefinitions);
      secureCredentialsReport();
      return existingReport;
    }

    const missingEmails = missingDefs.map((account) => account.email);
    const [orphanedUser, orphanedAudience] = await Promise.all([
      User.findOne({ email: { $in: missingEmails } }).select("_id email"),
      AudienceAccount.findOne({ email: { $in: missingEmails } }).select("_id email"),
    ]);
    if (orphanedUser || orphanedAudience) {
      throw new Error(
        "A new demo account already exists in the database without credentials in the report; refusing to overwrite credentials."
      );
    }

    const mergedAccounts = allAccountDefinitions.map((account) => {
      const existing = existingEntriesByKey.get(account.key);
      if (existing) {
        if (
          existing.email !== account.email ||
          existing.role !== account.reportRole ||
          existing.panelUrl !== `${APP_URL}${account.panelPath}`
        ) {
          throw new Error(
            `Existing credentials entry for ${account.email} does not match expected role or panel.`
          );
        }
        return existing;
      }
      return formatReportAccountEntry(account, generateUniquePassword(usedPasswords));
    });

    const updatedReport = {
      ...existingReport,
      updatedAt: new Date().toISOString(),
      accounts: mergedAccounts,
      unsupportedOrganizationRoles: unsupportedRoles,
    };
    validateCredentialsReport(updatedReport, allAccountDefinitions);
    writeCredentialsReportFile(updatedReport, { exclusive: false });
    await seedCollection.updateOne(
      { _id: SEED_ID },
      { $set: { credentialsUpdatedAt: new Date() } }
    );
    return updatedReport;
  }

  const allEmails = allAccountDefinitions.map((account) => account.email);
  const [existingDemoUser, existingAudienceUser] = await Promise.all([
    User.findOne({ email: { $in: allEmails } }).select("_id"),
    AudienceAccount.findOne({ email: { $in: allEmails } }).select("_id"),
  ]);
  if (existingDemoUser || existingAudienceUser) {
    throw new Error(
      "A demo account exists but its credentials report is missing; refusing to reset or replace credentials."
    );
  }

  const usedPasswords = new Set();
  const report = {
    notice:
      "LOCAL DEVELOPMENT ONLY. Keep this file private; passwords are not stored in the repository.",
    database: `mongodb://127.0.0.1:27017/${DATABASE_NAME}`,
    organization: {
      name: "PRESSORA Local Demo Organization",
      slug: ORGANIZATION_SLUG,
    },
    generatedAt: new Date().toISOString(),
    accounts: allAccountDefinitions.map((account) =>
      formatReportAccountEntry(account, generateUniquePassword(usedPasswords))
    ),
    unsupportedOrganizationRoles: unsupportedRoles,
  };
  validateCredentialsReport(report, allAccountDefinitions);
  writeCredentialsReportFile(report, { exclusive: true });
  await seedCollection.updateOne(
    { _id: SEED_ID },
    { $set: { credentialsGeneratedAt: new Date() } }
  );
  return report;
};

const findSeedUser = async (account, seed, password) => {
  const existing = await User.findOne({ email: account.email }).select(
    "+passwordHash"
  );
  if (!existing) return null;

  const isExpectedSeedUser =
    existing.jobTitle === account.jobTitle &&
    existing.createdAt >= seed.startedAt &&
    existing.role === USER_ROLES.JOURNALIST;
  const recordedId = seed.accountIds?.[account.key];
  if (!isExpectedSeedUser || (recordedId && !sameId(recordedId, existing._id))) {
    throw new Error(
      `Refusing to modify the pre-existing account ${account.email}.`
    );
  }
  if (!existing.isActive || !existing.isEmailVerified) {
    throw new Error(
      `Demo account ${account.email} is inactive or unverified; refusing to change it.`
    );
  }
  if (!(await existing.comparePassword(password))) {
    throw new Error(
      `The credentials report no longer matches ${account.email}; refusing to reset its password.`
    );
  }
  return existing;
};

const ensureUsers = async (seedCollection, seed, report) => {
  const users = {};
  const credentials = Object.fromEntries(
    report.accounts.map((account) => [account.key, account.password])
  );

  for (const account of accountDefinitions) {
    let user = await findSeedUser(account, seed, credentials[account.key]);
    if (!user) {
      user = await User.create({
        fullName: account.fullName,
        email: account.email,
        passwordHash: credentials[account.key],
        role: USER_ROLES.JOURNALIST,
        isActive: true,
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
        jobTitle: account.jobTitle,
      });
    }

    users[account.key] = user;
    await seedCollection.updateOne(
      { _id: SEED_ID },
      { $set: { [`accountIds.${account.key}`]: user._id.toString() } }
    );
  }
  return users;
};

const ensureOrganization = async (seedCollection, seed, owner) => {
  let organization = await Organization.findOne({ slug: ORGANIZATION_SLUG });
  if (organization) {
    const recordedId = seed.organizationId;
    const expectedOwner = sameId(organization.owner, owner._id);
    const createdDuringSetup = organization.createdAt >= seed.startedAt;
    if (
      organization.name !== "PRESSORA Local Demo Organization" ||
      !expectedOwner ||
      (!recordedId && !createdDuringSetup) ||
      (recordedId && !sameId(recordedId, organization._id))
    ) {
      throw new Error(
        `Refusing to modify the pre-existing organization ${ORGANIZATION_SLUG}.`
      );
    }
    if (organization.status !== ORGANIZATION_STATUSES.ACTIVE) {
      throw new Error("The local demo organization is not active; refusing to change it.");
    }
  } else {
    organization = await Organization.create({
      name: "PRESSORA Local Demo Organization",
      slug: ORGANIZATION_SLUG,
      owner: owner._id,
      status: ORGANIZATION_STATUSES.ACTIVE,
    });
  }

  await seedCollection.updateOne(
    { _id: SEED_ID },
    { $set: { organizationId: organization._id.toString() } }
  );
  return organization;
};

const ensureMembership = async ({
  account,
  user,
  organization,
  owner,
}) => {
  let membership = await OrganizationMembership.findOne({
    user: user._id,
    organization: organization._id,
  });
  if (membership) {
    if (
      membership.role !== account.role ||
      membership.status !== MEMBERSHIP_STATUSES.ACTIVE
    ) {
      throw new Error(
        `Demo membership for ${account.email} differs from its required role or active status.`
      );
    }
  } else {
    membership = await OrganizationMembership.create({
      user: user._id,
      organization: organization._id,
      role: account.role,
      status: MEMBERSHIP_STATUSES.ACTIVE,
      invitedBy: owner._id,
    });
  }
  return membership;
};

const ensureNewspaper = async ({
  organization,
  creator,
  slug,
  name,
  state,
  stateCode,
}) => {
  let newspaper = await Newspaper.findOne({ organization, slug });
  if (newspaper) {
    if (
      newspaper.name !== name ||
      !sameId(newspaper.createdBy, creator._id) ||
      newspaper.distribution?.stateCode !== stateCode
    ) {
      throw new Error(`The demo publication ${slug} already exists with different data.`);
    }
    if (newspaper.status !== NEWSPAPER_STATUSES.ACTIVE) {
      throw new Error(`The demo publication ${slug} is not active.`);
    }
    return newspaper;
  }

  newspaper = await Newspaper.create({
    organization,
    name,
    slug,
    language: "Marathi",
    languageCode: "mr",
    distribution: {
      country: "India",
      state,
      stateCode,
      coverageType: "state",
    },
    timezone: "Asia/Kolkata",
    publicationFrequency: "Daily",
    publisherName: "PRESSORA Local Demo",
    status: NEWSPAPER_STATUSES.ACTIVE,
    createdBy: creator._id,
  });
  return newspaper;
};

const ensureEdition = async ({
  organization,
  newspaper,
  creator,
  editionCode,
  name,
  region,
}) => {
  let edition = await Edition.findOne({ newspaper, editionCode });
  if (edition) {
    if (
      edition.name !== name ||
      !sameId(edition.organization, organization._id) ||
      !sameId(edition.createdBy, creator._id)
    ) {
      throw new Error(`The demo edition ${editionCode} already exists with different data.`);
    }
    return edition;
  }

  edition = await Edition.create({
    organization,
    newspaper: newspaper._id,
    name,
    editionCode,
    publicationDate: new Date(),
    language: "Marathi",
    languageCode: "mr",
    region,
    distribution: { state: region },
    timezone: "Asia/Kolkata",
    status: EDITION_STATUSES.DRAFT,
    pageCount: 8,
    createdBy: creator._id,
  });
  return edition;
};

const ensureScopedAssignment = async ({
  organization,
  user,
  membership,
  role,
  scopeType,
  scopeRef = null,
  scopeKey = "",
  assignedBy,
}) => {
  const assignmentQuery = {
    organization: organization._id,
    membership: membership._id,
    role,
    scopeType,
    scopeRef,
    scopeKey,
  };
  let assignment = await ScopedAssignment.findOne(assignmentQuery);
  if (assignment) {
    if (
      assignment.status !== "active" ||
      !sameId(assignment.user, user._id) ||
      !sameId(assignment.assignedBy, assignedBy._id)
    ) {
      throw new Error(`The ${role} demo scope does not match its required account.`);
    }
    return assignment;
  }

  assignment = await ScopedAssignment.create({
    ...assignmentQuery,
    user: user._id,
    assignedBy: assignedBy._id,
    notes: "Local demo scope used to verify scoped access.",
  });
  return assignment;
};

const ensurePlatformAdmin = async (user) => {
  let platformAdmin = await PlatformSuperAdmin.findOne({ user: user._id });
  if (platformAdmin?.isActive) {
    const completedAudit = await PlatformAuditLog.exists({
      source: "bootstrap",
      action: "platform_admin.granted",
      targetType: "platform_admin",
      targetId: user._id,
      "details.environment": "local_demo",
      status: "completed",
    });
    if (!completedAudit) {
      const pendingAudit = await PlatformAuditLog.findOne({
        source: "bootstrap",
        action: "platform_admin.granted",
        targetType: "platform_admin",
        targetId: user._id,
        "details.environment": "local_demo",
        status: "started",
      }).sort({ createdAt: -1 });
      if (!pendingAudit) {
        throw new Error(
          "Platform demo access has no completed local bootstrap audit; refusing to change it."
        );
      }
      pendingAudit.status = "completed";
      await pendingAudit.save();
    }
    return platformAdmin;
  }
  if (platformAdmin) {
    throw new Error(
      "The platform demo identity is inactive; refusing to reactivate it automatically."
    );
  }

  const audit = await PlatformAuditLog.create({
    action: "platform_admin.granted",
    source: "bootstrap",
    targetType: "platform_admin",
    targetId: user._id,
    details: { email: user.email, environment: "local_demo" },
    status: "started",
  });
  try {
    platformAdmin = await PlatformSuperAdmin.create({
      user: user._id,
      grantedBy: null,
      isActive: true,
    });
    audit.status = "completed";
    await audit.save();
  } catch (error) {
    audit.status = "failed";
    audit.failureReason = String(error.message || "Local bootstrap failed").slice(
      0,
      500
    );
    await audit.save();
    throw error;
  }
  return platformAdmin;
};

const ensureCollectionCenter = async ({ organization, owner }) => {
  const code = "DEMO-MH-CTR";
  let center = await CollectionCenter.findOne({
    organization: organization._id,
    code,
  });
  if (center) {
    if (!center.isActive) {
      throw new Error(`The demo collection center ${code} is inactive.`);
    }
    return center;
  }
  center = await CollectionCenter.create({
    organization: organization._id,
    name: "PRESSORA Demo Maharashtra Desk",
    code,
    region: "Maharashtra",
    isActive: true,
    createdBy: owner._id,
  });
  return center;
};

const ensureAudienceAccounts = async (seedCollection, report) => {
  const credentials = Object.fromEntries(
    report.accounts.map((account) => [account.key, account.password])
  );
  const audienceAccounts = {};

  for (const account of audienceDefinitions) {
    if (!AUDIENCE_ACCOUNT_TYPES.includes(account.accountType)) {
      throw new Error(`Unsupported audience account type: ${account.accountType}`);
    }
    if (await User.exists({ email: account.email })) {
      throw new Error(
        `Audience demo email ${account.email} collides with a newsroom user account.`
      );
    }

    let existing = await AudienceAccount.findOne({ email: account.email }).select(
      "+passwordHash"
    );
    if (existing) {
      if (
        existing.accountType !== account.accountType ||
        !existing.isActive ||
        !(await existing.comparePassword(credentials[account.key]))
      ) {
        throw new Error(
          `Existing audience demo account ${account.email} does not match expected configuration.`
        );
      }
    } else {
      existing = await AudienceAccount.create({
        fullName: account.fullName,
        email: account.email,
        passwordHash: credentials[account.key],
        accountType: account.accountType,
        isActive: true,
        preferences: {
          language: "English",
          region: "Maharashtra",
          categories: ["Civic", "Economy"],
        },
      });
    }

    audienceAccounts[account.key] = existing;
    await seedCollection.updateOne(
      { _id: SEED_ID },
      { $set: { [`audienceIds.${account.key}`]: existing._id.toString() } }
    );
  }
  return audienceAccounts;
};

const ensureSetupActivity = async ({ organization, owner }) => {
  const exists = await EditorialActivity.exists({
    organization: organization._id,
    actor: owner._id,
    action: "local_demo.seeded",
  });
  if (exists) return;

  await EditorialActivity.create({
    organization: organization._id,
    actor: owner._id,
    action: "local_demo.seeded",
    summary: "Created the local PRESSORA demo workspace.",
    metadata: { environment: "local_demo" },
  });
};

const run = async () => {
  assertLocalDatabaseUri();
  await mongoose.connect(LOCAL_MONGODB_URI, {
    serverSelectionTimeoutMS: 5000,
  });
  if (mongoose.connection.name !== DATABASE_NAME) {
    throw new Error("Connected database does not match the local demo database.");
  }

  const seedCollection = mongoose.connection.collection(
    "pressora_local_demo_seed"
  );
  let seed = await seedCollection.findOne({ _id: SEED_ID });
  if (!seed) {
    const [existingOrganization, existingUser] = await Promise.all([
      Organization.exists({ slug: ORGANIZATION_SLUG }),
      User.exists({
        email: { $in: accountDefinitions.map((account) => account.email) },
      }),
    ]);
    if (existingOrganization || existingUser) {
      throw new Error(
        "A reserved local demo organization or account already exists; refusing to adopt or overwrite it."
      );
    }

    seed = {
      _id: SEED_ID,
      startedAt: new Date(),
      status: "initializing",
    };
    await seedCollection.insertOne(seed);
  }

  const report = await loadOrCreateCredentials(seedCollection);
  const users = await ensureUsers(seedCollection, seed, report);
  const owner = users.owner;
  const organization = await ensureOrganization(
    seedCollection,
    seed,
    owner
  );

  const memberships = {};
  for (const account of accountDefinitions.filter((entry) => entry.role)) {
    memberships[account.key] = await ensureMembership({
      account,
      user: users[account.key],
      organization,
      owner,
    });
  }

  const assignedNewspaper = await ensureNewspaper({
    organization,
    creator: owner,
    slug: "demo-maharashtra-daily",
    name: "PRESSORA Demo Maharashtra Daily",
    state: "Maharashtra",
    stateCode: "MH",
  });
  const excludedNewspaper = await ensureNewspaper({
    organization,
    creator: owner,
    slug: "demo-gujarat-gazette",
    name: "PRESSORA Demo Gujarat Gazette",
    state: "Gujarat",
    stateCode: "GJ",
  });
  const assignedEdition = await ensureEdition({
    organization,
    newspaper: assignedNewspaper,
    creator: owner,
    editionCode: "LOCAL-DEMO-MH",
    name: "Demo Maharashtra Daily Edition",
    region: "Maharashtra",
  });
  await ensureEdition({
    organization,
    newspaper: excludedNewspaper,
    creator: owner,
    editionCode: "LOCAL-DEMO-GJ",
    name: "Demo Gujarat Gazette Edition",
    region: "Gujarat",
  });

  await ensureScopedAssignment({
    organization,
    user: users.stateManager,
    membership: memberships.stateManager,
    role: ORG_ROLE_KEYS.STATE_MANAGER,
    scopeType: "state",
    scopeKey: "MH",
    assignedBy: owner,
  });
  await ensureScopedAssignment({
    organization,
    user: users.editionManager,
    membership: memberships.editionManager,
    role: ORG_ROLE_KEYS.EDITION_MANAGER,
    scopeType: "edition",
    scopeRef: assignedEdition._id,
    assignedBy: owner,
  });
  await ensureScopedAssignment({
    organization,
    user: users.designer,
    membership: memberships.designer,
    role: ORG_ROLE_KEYS.DESIGNER,
    scopeType: "edition",
    scopeRef: assignedEdition._id,
    assignedBy: owner,
  });
  await ensureScopedAssignment({
    organization,
    user: users.prepressOperator,
    membership: memberships.prepressOperator,
    role: ORG_ROLE_KEYS.PREPRESS_OPERATOR,
    scopeType: "edition",
    scopeRef: assignedEdition._id,
    assignedBy: owner,
  });

  const assignedCollectionCenter = await ensureCollectionCenter({
    organization,
    owner,
  });
  await ensureScopedAssignment({
    organization,
    user: users.collectionManager,
    membership: memberships.collectionManager,
    role: ORG_ROLE_KEYS.COLLECTION_MANAGER,
    scopeType: "collection_center",
    scopeRef: assignedCollectionCenter._id,
    assignedBy: owner,
  });
  await ensureScopedAssignment({
    organization,
    user: users.collectionOperator,
    membership: memberships.collectionOperator,
    role: ORG_ROLE_KEYS.COLLECTION_OPERATOR,
    scopeType: "collection_center",
    scopeRef: assignedCollectionCenter._id,
    assignedBy: owner,
  });

  if (
    await OrganizationMembership.exists({
      user: users.platformAdmin._id,
    })
  ) {
    throw new Error(
      "The platform demo account unexpectedly has organization membership; refusing to continue."
    );
  }
  await ensurePlatformAdmin(users.platformAdmin);
  await ensureAudienceAccounts(seedCollection, report);
  await ensureSetupActivity({ organization, owner });

  await seedCollection.updateOne(
    { _id: SEED_ID },
    {
      $set: {
        status: "complete",
        organizationId: organization._id.toString(),
        assignedNewspaperId: assignedNewspaper._id.toString(),
        excludedNewspaperId: excludedNewspaper._id.toString(),
        assignedEditionId: assignedEdition._id.toString(),
        assignedCollectionCenterId: assignedCollectionCenter._id.toString(),
        completedAt: new Date(),
      },
    }
  );

  console.log(
    `Local demo is ready. ${allAccountDefinitions.length} credentials are in ${reportPath}; only the dedicated local database was changed.`
  );
  console.log(
    "Scoped test data contains one Maharashtra publication/edition in scope and one Gujarat publication/edition out of scope."
  );
};

run()
  .catch((error) => {
    console.error("[LOCAL DEMO] Setup failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
