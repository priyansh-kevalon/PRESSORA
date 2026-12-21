import ApiError from "../utils/ApiError.js";
import EditorialActivity from "../models/EditorialActivity.js";
import VerificationActivity from "../models/VerificationActivity.js";

const parseDateBound = (value, label, endOfDay = false) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new ApiError(400, `${label} is invalid.`);
  if (endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    date.setUTCHours(23, 59, 59, 999);
  }
  return date;
};

const makeQuery = ({ organizationId, from, to, action }) => {
  const query = { organization: organizationId };
  const start = parseDateBound(from, "Start date");
  const end = parseDateBound(to, "End date", true);
  if (start && end && start > end) {
    throw new ApiError(400, "Start date must be on or before end date.");
  }
  if (start || end) {
    query.createdAt = {};
    if (start) query.createdAt.$gte = start;
    if (end) query.createdAt.$lte = end;
  }
  if (action) query.action = String(action).slice(0, 100);
  return query;
};

export const listOrganizationAuditHistory = async ({
  organizationId,
  from = "",
  to = "",
  action = "",
  page = 1,
  limit = 30,
}) => {
  const query = makeQuery({ organizationId, from, to, action });
  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 30, 1), 100);
  const fetchLimit = safePage * safeLimit;
  const [editorial, verification, totalEditorial, totalVerification] = await Promise.all([
    EditorialActivity.find(query)
      .select("actor targetUser article action summary createdAt")
      .populate("actor", "fullName")
      .sort({ createdAt: -1, _id: -1 })
      .limit(fetchLimit)
      .lean(),
    VerificationActivity.find(query)
      .select("actor report article action summary createdAt")
      .populate("actor", "fullName")
      .sort({ createdAt: -1, _id: -1 })
      .limit(fetchLimit)
      .lean(),
    EditorialActivity.countDocuments(query),
    VerificationActivity.countDocuments(query),
  ]);
  const entries = [
    ...editorial.map((entry) => ({ ...entry, recordType: "editorial" })),
    ...verification.map((entry) => ({ ...entry, recordType: "verification" })),
  ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const offset = (safePage - 1) * safeLimit;
  return {
    records: entries.slice(offset, offset + safeLimit),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total: totalEditorial + totalVerification,
      totalPages: Math.max(Math.ceil((totalEditorial + totalVerification) / safeLimit), 1),
    },
  };
};

export const getOrganizationAuditReport = async ({
  organizationId,
  from = "",
  to = "",
}) => {
  const query = makeQuery({ organizationId, from, to, action: "" });
  const [editorial, verification] = await Promise.all([
    EditorialActivity.aggregate([
      { $match: query },
      { $group: { _id: "$action", count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
    ]),
    VerificationActivity.aggregate([
      { $match: query },
      { $group: { _id: "$action", count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
    ]),
  ]);
  const byAction = new Map();
  for (const [type, rows] of [["editorial", editorial], ["verification", verification]]) {
    for (const row of rows) {
      const current = byAction.get(row._id) || { action: row._id, count: 0, recordTypes: [] };
      current.count += row.count;
      current.recordTypes.push(type);
      byAction.set(row._id, current);
    }
  }
  return {
    generatedAt: new Date(),
    totalRecords: Array.from(byAction.values()).reduce((sum, item) => sum + item.count, 0),
    actions: Array.from(byAction.values()).sort((a, b) => b.count - a.count),
  };
};
