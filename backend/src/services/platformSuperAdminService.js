import mongoose from "mongoose";
import ApiError from "../utils/ApiError.js";
import Organization, {
  ORGANIZATION_STATUSES,
} from "../models/Organization.js";
import PlatformAuditLog from "../models/PlatformAuditLog.js";
import PlatformSuperAdmin from "../models/PlatformSuperAdmin.js";
import User from "../models/User.js";

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const parsePage = (value) => Math.max(Number.parseInt(value, 10) || 1, 1);
const parseLimit = (value) =>
  Math.min(Math.max(Number.parseInt(value, 10) || 20, 1), 100);

const AUDIT_SORT_FIELDS = new Set([
  "createdAt",
  "action",
  "status",
  "source",
  "targetType",
]);
const ALLOWED_AUDIT_ACTIONS = new Set(
  PlatformAuditLog.schema.path("action").enumValues || []
);
const SAFE_AUDIT_DETAIL_KEYS = [
  "organizationName",
  "fromStatus",
  "toStatus",
  "email",
];
const MAX_AUDIT_SEARCH_LENGTH = 120;
const MAX_AUDIT_EXPORT_ROWS = 5000;

const parseStrictDateParam = (value, label, endOfDay = false) => {
  if (value === undefined || value === null || value === "") return null;
  const raw = String(value).trim();
  if (!raw) return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [year, month, day] = raw.split("-").map((part) => Number(part));
    const date = new Date(
      Date.UTC(
        year,
        month - 1,
        day,
        endOfDay ? 23 : 0,
        endOfDay ? 59 : 0,
        endOfDay ? 59 : 0,
        endOfDay ? 999 : 0
      )
    );
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      throw new ApiError(400, `${label} is invalid.`);
    }
    return date;
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new ApiError(400, `${label} is invalid.`);
  }
  return parsed;
};

const parseStrictPositiveInt = (value, label, { min = 1, max = Number.MAX_SAFE_INTEGER, fallback }) => {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }
  const raw = String(value).trim();
  if (!/^\d+$/.test(raw)) {
    throw new ApiError(400, `${label} must be a positive integer.`);
  }
  const parsed = Number.parseInt(raw, 10);
  if (parsed < min || parsed > max) {
    throw new ApiError(
      400,
      max === Number.MAX_SAFE_INTEGER
        ? `${label} must be at least ${min}.`
        : `${label} must be between ${min} and ${max}.`
    );
  }
  return parsed;
};

const sanitizeAuditDetails = (rawDetails) => {
  if (!rawDetails || typeof rawDetails !== "object") return {};
  const sanitized = {};
  for (const key of SAFE_AUDIT_DETAIL_KEYS) {
    const val = rawDetails[key];
    if (typeof val === "string" && val.trim()) {
      sanitized[key] = val.trim().slice(0, 200);
    }
  }
  return sanitized;
};

const sanitizeFailureReason = (reason = "") =>
  String(reason || "")
    .replace(/\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]")
    .replace(/(password|secret|token|key)\s*[:=]\s*\S+/gi, "$1=[REDACTED]")
    .slice(0, 500);

const serializeAuditEntry = (entry, organizationsById = new Map()) => {
  const targetId = entry.targetId ? entry.targetId.toString() : "";
  const safeDetails = sanitizeAuditDetails(entry.details);
  const matchedOrg =
    entry.targetType === "organization" && targetId
      ? organizationsById.get(targetId) || null
      : null;

  return {
    id: entry._id.toString(),
    action: entry.action,
    targetType: entry.targetType,
    targetId,
    targetOrganization:
      entry.targetType === "organization"
        ? {
            id: targetId,
            name: matchedOrg?.name || safeDetails.organizationName || "",
            slug: matchedOrg?.slug || "",
          }
        : null,
    details: safeDetails,
    status: entry.status,
    failureReason: sanitizeFailureReason(entry.failureReason),
    source: entry.source,
    actor: toSafeActor(entry.actor),
    createdAt: entry.createdAt,
  };
};

const parsePlatformAuditQuery = (params = {}) => {
  const rawDateFrom = params.dateFrom ?? params.from ?? "";
  const rawDateTo = params.dateTo ?? params.to ?? "";
  const dateFrom = parseStrictDateParam(rawDateFrom, "Date From", false);
  const dateTo = parseStrictDateParam(rawDateTo, "Date To", true);

  if (dateFrom && dateTo && dateFrom > dateTo) {
    throw new ApiError(400, "Date From must be on or before Date To.");
  }

  const actorId = String(params.actorId || "").trim();
  if (
    actorId &&
    actorId !== "bootstrap" &&
    !mongoose.Types.ObjectId.isValid(actorId)
  ) {
    throw new ApiError(400, "Invalid actor ID format.");
  }

  const action = String(params.action || "").trim();
  if (action && !ALLOWED_AUDIT_ACTIONS.has(action)) {
    throw new ApiError(400, "Invalid audit action type.");
  }

  const organizationId = String(params.organizationId || "").trim();
  if (organizationId && !mongoose.Types.ObjectId.isValid(organizationId)) {
    throw new ApiError(400, "Invalid organization ID format.");
  }

  const search = String(params.search || "").trim();
  if (search.length > MAX_AUDIT_SEARCH_LENGTH) {
    throw new ApiError(
      400,
      `Search keyword must be ${MAX_AUDIT_SEARCH_LENGTH} characters or fewer.`
    );
  }

  const sortBy = String(params.sortBy || "createdAt").trim();
  if (!AUDIT_SORT_FIELDS.has(sortBy)) {
    throw new ApiError(400, "Invalid sort field.");
  }

  const sortOrder = String(params.sortOrder || "desc")
    .trim()
    .toLowerCase();
  if (sortOrder !== "asc" && sortOrder !== "desc") {
    throw new ApiError(400, "Sort order must be asc or desc.");
  }

  const page = parseStrictPositiveInt(params.page, "Page", {
    min: 1,
    fallback: 1,
  });
  const limit = parseStrictPositiveInt(params.limit, "Limit", {
    min: 1,
    max: 100,
    fallback: 20,
  });

  return {
    dateFrom,
    dateTo,
    actorId,
    action,
    organizationId,
    search,
    sortBy,
    sortOrder,
    page,
    limit,
  };
};

const buildPlatformAuditMongoQuery = async (filters) => {
  const query = {};

  if (filters.dateFrom || filters.dateTo) {
    query.createdAt = {};
    if (filters.dateFrom) query.createdAt.$gte = filters.dateFrom;
    if (filters.dateTo) query.createdAt.$lte = filters.dateTo;
  }

  if (filters.actorId === "bootstrap") {
    query.source = "bootstrap";
  } else if (filters.actorId) {
    query.actor = new mongoose.Types.ObjectId(filters.actorId);
  }

  if (filters.action) {
    query.action = filters.action;
  }

  if (filters.organizationId) {
    query.targetType = "organization";
    query.targetId = new mongoose.Types.ObjectId(filters.organizationId);
  }

  if (filters.search) {
    const rx = new RegExp(escapeRegex(filters.search), "i");
    const [knownActorIds, matchingOrgs] = await Promise.all([
      PlatformAuditLog.distinct("actor", { actor: { $ne: null } }),
      Organization.find({
        $or: [{ name: rx }, { slug: rx }],
      })
        .select("_id")
        .lean(),
    ]);

    const matchingActorUsers = knownActorIds.length
      ? await User.find({
          _id: { $in: knownActorIds },
          $or: [{ fullName: rx }, { email: rx }],
        })
          .select("_id")
          .lean()
      : [];

    const orClauses = [
      { action: rx },
      { status: rx },
      { source: rx },
      { targetType: rx },
      { failureReason: rx },
      { "details.organizationName": rx },
      { "details.fromStatus": rx },
      { "details.toStatus": rx },
      { "details.email": rx },
    ];

    if (matchingActorUsers.length) {
      orClauses.push({
        actor: { $in: matchingActorUsers.map((entry) => entry._id) },
      });
    }
    if (matchingOrgs.length) {
      orClauses.push({
        targetType: "organization",
        targetId: { $in: matchingOrgs.map((org) => org._id) },
      });
    }
    if (/^[a-fA-F0-9]{24}$/.test(filters.search)) {
      const objectId = new mongoose.Types.ObjectId(filters.search);
      orClauses.push({ _id: objectId }, { actor: objectId }, { targetId: objectId });
    }

    query.$or = orClauses;
  }

  return query;
};

const loadOrganizationsMapForEntries = async (entries = []) => {
  const orgIds = Array.from(
    new Set(
      entries
        .filter((entry) => entry.targetType === "organization" && entry.targetId)
        .map((entry) => entry.targetId.toString())
    )
  );
  if (!orgIds.length) return new Map();

  const organizations = await Organization.find({
    _id: { $in: orgIds },
  })
    .select("name slug")
    .lean();

  return new Map(organizations.map((org) => [org._id.toString(), org]));
};

const loadAuditFilterOptions = async () => {
  const [platformAdmins, auditActorIds, hasBootstrap, organizations] =
    await Promise.all([
      PlatformSuperAdmin.find({ isActive: true }).select("user").lean(),
      PlatformAuditLog.distinct("actor", { actor: { $ne: null } }),
      PlatformAuditLog.exists({ source: "bootstrap" }),
      Organization.find({})
        .select("name slug status")
        .sort({ name: 1, _id: 1 })
        .lean(),
    ]);

  const actorUserIds = Array.from(
    new Set([
      ...platformAdmins.map((entry) => entry.user?.toString()).filter(Boolean),
      ...auditActorIds.map((id) => id?.toString()).filter(Boolean),
    ])
  );

  const actorUsers = actorUserIds.length
    ? await User.find({ _id: { $in: actorUserIds } })
        .select("fullName email")
        .sort({ fullName: 1, _id: 1 })
        .lean()
    : [];

  return {
    actions: Array.from(ALLOWED_AUDIT_ACTIONS),
    actors: actorUsers.map((user) => ({
      id: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
    })),
    hasBootstrap: Boolean(hasBootstrap),
    organizations: organizations.map((organization) => ({
      id: organization._id.toString(),
      name: organization.name,
      slug: organization.slug,
      status: organization.status,
    })),
  };
};

const escapeCsvCell = (value) => {
  if (value === null || value === undefined) return '""';
  const raw = String(value);
  const trimmedStart = raw.replace(/^\s+/, "");
  const neutralized =
    /^[=+\-@]/.test(trimmedStart) || /^[\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replaceAll('"', '""')}"`;
};

const formatAuditDetailsSummary = (record) => {
  if (record.targetType === "organization") {
    const orgName =
      record.targetOrganization?.name || record.details?.organizationName || "";
    const statusTransition =
      record.details?.fromStatus && record.details?.toStatus
        ? `${record.details.fromStatus} -> ${record.details.toStatus}`
        : "";
    return [orgName, statusTransition].filter(Boolean).join(" | ");
  }
  return record.details?.email || "";
};

const toSafeActor = (user) =>
  user
    ? {
        id: user._id.toString(),
        fullName: user.fullName,
        email: user.email,
      }
    : null;

const createAuditLog = (entry) => PlatformAuditLog.create(entry);

const countActivePlatformAdmins = async () => {
  const administrators = await PlatformSuperAdmin.find({ isActive: true })
    .select("user")
    .populate("user", "isActive");
  return administrators.filter((entry) => entry.user?.isActive).length;
};

const executeAuditedAction = async ({ audit, action }) => {
  try {
    const result = await action();
    audit.status = "completed";
    await audit.save();
    return result;
  } catch (error) {
    audit.status = "failed";
    audit.failureReason = String(error.message || "Action failed").slice(0, 500);
    await audit.save();
    throw error;
  }
};

export const fetchPlatformDashboard = async () => {
  const [
    totalOrganizations,
    activeOrganizations,
    suspendedOrganizations,
    archivedOrganizations,
    totalUsers,
    activeUsers,
    verifiedUsers,
    activePlatformAdmins,
    auditLogs,
  ] = await Promise.all([
    Organization.countDocuments(),
    Organization.countDocuments({ status: ORGANIZATION_STATUSES.ACTIVE }),
    Organization.countDocuments({ status: ORGANIZATION_STATUSES.SUSPENDED }),
    Organization.countDocuments({ status: ORGANIZATION_STATUSES.ARCHIVED }),
    User.countDocuments(),
    User.countDocuments({ isActive: true }),
    User.countDocuments({ isEmailVerified: true }),
    countActivePlatformAdmins(),
    PlatformAuditLog.find({})
      .sort({ createdAt: -1 })
      .limit(10)
      .populate("actor", "fullName email"),
  ]);

  return {
    organizations: {
      total: totalOrganizations,
      active: activeOrganizations,
      suspended: suspendedOrganizations,
      archived: archivedOrganizations,
    },
    accounts: {
      total: totalUsers,
      active: activeUsers,
      inactive: totalUsers - activeUsers,
      verified: verifiedUsers,
      unverified: totalUsers - verifiedUsers,
    },
    activePlatformAdmins,
    recentActivity: auditLogs.map((entry) => ({
      id: entry._id.toString(),
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId.toString(),
      details: entry.details || {},
      status: entry.status,
      source: entry.source,
      actor: toSafeActor(entry.actor),
      createdAt: entry.createdAt,
    })),
  };
};

export const listPlatformOrganizations = async ({
  search = "",
  page = 1,
  limit = 20,
}) => {
  const safePage = parsePage(page);
  const safeLimit = parseLimit(limit);
  const normalizedSearch = String(search).trim().slice(0, 100);
  const query = normalizedSearch
    ? {
        $or: [
          { name: new RegExp(escapeRegex(normalizedSearch), "i") },
          { slug: new RegExp(escapeRegex(normalizedSearch), "i") },
        ],
      }
    : {};

  const [total, organizations] = await Promise.all([
    Organization.countDocuments(query),
    Organization.find(query)
      .select("name slug logo owner status createdAt updatedAt")
      .populate("owner", "fullName email")
      .sort({ createdAt: -1, _id: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit),
  ]);

  return {
    organizations: organizations.map((organization) => ({
      id: organization._id.toString(),
      name: organization.name,
      slug: organization.slug,
      status: organization.status,
      owner: organization.owner
        ? {
            id: organization.owner._id.toString(),
            fullName: organization.owner.fullName,
            email: organization.owner.email,
          }
        : null,
      createdAt: organization.createdAt,
      updatedAt: organization.updatedAt,
    })),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit),
    },
  };
};

export const listPlatformAccounts = async ({
  search = "",
  page = 1,
  limit = 20,
}) => {
  const safePage = parsePage(page);
  const safeLimit = parseLimit(limit);
  const normalizedSearch = String(search).trim().slice(0, 100);
  const query = normalizedSearch
    ? {
        $or: [
          { fullName: new RegExp(escapeRegex(normalizedSearch), "i") },
          { email: new RegExp(escapeRegex(normalizedSearch), "i") },
        ],
      }
    : {};

  const [total, users] = await Promise.all([
    User.countDocuments(query),
    User.find(query)
      .select(
        "fullName email role isActive isEmailVerified lastLoginAt createdAt"
      )
      .sort({ createdAt: -1, _id: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit),
  ]);
  const userIds = users.map((user) => user._id);
  const activePlatformAdmins = await PlatformSuperAdmin.find({
    user: { $in: userIds },
    isActive: true,
  }).select("user");
  const platformAdminIds = new Set(
    activePlatformAdmins
      .filter((entry) =>
        users.some(
          (user) =>
            user._id.toString() === entry.user.toString() && user.isActive
        )
      )
      .map((entry) => entry.user.toString())
  );

  return {
    accounts: users.map((user) => ({
      id: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
      legacyAccountRole: user.role,
      isActive: user.isActive,
      isEmailVerified: user.isEmailVerified,
      isPlatformSuperAdmin: platformAdminIds.has(user._id.toString()),
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
    })),
    activePlatformAdmins: await countActivePlatformAdmins(),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit),
    },
  };
};

export const updatePlatformOrganizationStatus = async ({
  organizationId,
  status,
  actorId,
}) => {
  if (!mongoose.Types.ObjectId.isValid(organizationId)) {
    throw new ApiError(400, "Invalid organization ID format.");
  }
  if (
    ![ORGANIZATION_STATUSES.ACTIVE, ORGANIZATION_STATUSES.SUSPENDED].includes(
      status
    )
  ) {
    throw new ApiError(
      400,
      "Platform actions may only activate or suspend an organization."
    );
  }

  const organization = await Organization.findById(organizationId);
  if (!organization) {
    throw new ApiError(404, "Organization not found.");
  }
  if (organization.status === ORGANIZATION_STATUSES.ARCHIVED) {
    throw new ApiError(409, "Archived organizations cannot be changed here.");
  }
  if (organization.status === status) {
    throw new ApiError(409, `Organization is already ${status}.`);
  }

  const previousStatus = organization.status;
  const audit = await createAuditLog({
    actor: actorId,
    action: "organization.status.updated",
    targetType: "organization",
    targetId: organization._id,
    details: {
      organizationName: organization.name,
      fromStatus: previousStatus,
      toStatus: status,
    },
  });

  return executeAuditedAction({
    audit,
    action: async () => {
      organization.status = status;
      await organization.save();
      return {
        id: organization._id.toString(),
        name: organization.name,
        slug: organization.slug,
        status: organization.status,
        updatedAt: organization.updatedAt,
      };
    },
  });
};

export const grantPlatformSuperAdmin = async ({ email, actorId }) => {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (!normalizedEmail || normalizedEmail.length > 254) {
    throw new ApiError(400, "A valid account email is required.");
  }

  const user = await User.findOne({ email: normalizedEmail }).select(
    "fullName email isActive isEmailVerified"
  );
  if (!user || !user.isActive || !user.isEmailVerified) {
    throw new ApiError(
      404,
      "An active, verified account with that email was not found."
    );
  }

  let platformAdmin = await PlatformSuperAdmin.findOne({ user: user._id });
  if (platformAdmin?.isActive) {
    throw new ApiError(409, "This account already has platform access.");
  }

  const audit = await createAuditLog({
    actor: actorId,
    action: "platform_admin.granted",
    targetType: "platform_admin",
    targetId: user._id,
    details: { email: user.email },
  });

  return executeAuditedAction({
    audit,
    action: async () => {
      if (platformAdmin) {
        platformAdmin.isActive = true;
        platformAdmin.grantedBy = actorId;
        platformAdmin.revokedBy = null;
        platformAdmin.revokedAt = null;
        await platformAdmin.save();
      } else {
        platformAdmin = await PlatformSuperAdmin.create({
          user: user._id,
          grantedBy: actorId,
          isActive: true,
        });
      }
      return {
        id: user._id.toString(),
        fullName: user.fullName,
        email: user.email,
        isPlatformSuperAdmin: true,
      };
    },
  });
};

export const revokePlatformSuperAdmin = async ({ userId, actorId }) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new ApiError(400, "Invalid account ID format.");
  }
  if (String(userId) === String(actorId)) {
    throw new ApiError(409, "You cannot revoke your own platform access.");
  }

  const platformAdmin = await PlatformSuperAdmin.findOne({
    user: userId,
    isActive: true,
  }).populate("user", "fullName email");
  if (!platformAdmin) {
    throw new ApiError(404, "Active platform administrator not found.");
  }

  const activePlatformAdminCount = await countActivePlatformAdmins();
  if (activePlatformAdminCount <= 1) {
    throw new ApiError(409, "The last active platform administrator cannot be revoked.");
  }

  const audit = await createAuditLog({
    actor: actorId,
    action: "platform_admin.revoked",
    targetType: "platform_admin",
    targetId: platformAdmin.user._id,
    details: { email: platformAdmin.user.email },
  });

  return executeAuditedAction({
    audit,
    action: async () => {
      platformAdmin.isActive = false;
      platformAdmin.revokedBy = actorId;
      platformAdmin.revokedAt = new Date();
      await platformAdmin.save();
      return {
        id: platformAdmin.user._id.toString(),
        fullName: platformAdmin.user.fullName,
        email: platformAdmin.user.email,
        isPlatformSuperAdmin: false,
      };
    },
  });
};

export const listPlatformAuditLogs = async (params = {}) => {
  const filters = parsePlatformAuditQuery(params);
  const query = await buildPlatformAuditMongoQuery(filters);
  const sortDirection = filters.sortOrder === "asc" ? 1 : -1;
  const sortSpec = { [filters.sortBy]: sortDirection, _id: sortDirection };

  const [total, entries, filterOptions] = await Promise.all([
    PlatformAuditLog.countDocuments(query),
    PlatformAuditLog.find(query)
      .sort(sortSpec)
      .skip((filters.page - 1) * filters.limit)
      .limit(filters.limit)
      .populate("actor", "fullName email")
      .lean(),
    loadAuditFilterOptions(),
  ]);

  const organizationsById = await loadOrganizationsMapForEntries(entries);

  return {
    records: entries.map((entry) =>
      serializeAuditEntry(entry, organizationsById)
    ),
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      pages: Math.ceil(total / filters.limit),
    },
    sorting: {
      sortBy: filters.sortBy,
      sortOrder: filters.sortOrder,
    },
    filterOptions,
  };
};

export const exportPlatformAuditLogsCsv = async (params = {}) => {
  const filters = parsePlatformAuditQuery(params);
  const query = await buildPlatformAuditMongoQuery(filters);
  const sortDirection = filters.sortOrder === "asc" ? 1 : -1;
  const sortSpec = { [filters.sortBy]: sortDirection, _id: sortDirection };

  const entries = await PlatformAuditLog.find(query)
    .sort(sortSpec)
    .limit(MAX_AUDIT_EXPORT_ROWS)
    .populate("actor", "fullName email")
    .lean();

  const organizationsById = await loadOrganizationsMapForEntries(entries);
  const headers = [
    "Audit ID",
    "Timestamp (UTC)",
    "Action",
    "Source",
    "Status",
    "Actor Name",
    "Actor Email",
    "Target Type",
    "Target ID",
    "Target Organization",
    "Details",
    "Failure Reason",
  ];

  const rows = [headers.map(escapeCsvCell).join(",")];
  for (const entry of entries) {
    const serialized = serializeAuditEntry(entry, organizationsById);
    const actorName =
      serialized.actor?.fullName ||
      (serialized.source === "bootstrap" ? "CLI bootstrap" : "Unknown account");
    const actorEmail = serialized.actor?.email || "";
    const timestamp = serialized.createdAt
      ? new Date(serialized.createdAt).toISOString()
      : "";
    const targetOrgName = serialized.targetOrganization?.name || "";

    rows.push(
      [
        serialized.id,
        timestamp,
        serialized.action,
        serialized.source,
        serialized.status,
        actorName,
        actorEmail,
        serialized.targetType,
        serialized.targetId,
        targetOrgName,
        formatAuditDetailsSummary(serialized),
        serialized.failureReason,
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }

  return {
    csv: rows.join("\r\n"),
    count: entries.length,
    filename: `platform-audit-history-${new Date().toISOString().slice(0, 10)}.csv`,
  };
};
