import mongoose from "mongoose";
import { PERMISSIONS, roleHasPermission } from "../../config/permissions.js";
import { ORG_ROLE_KEYS } from "../../config/roles.js";
import OrganizationMembership, {
  MEMBERSHIP_STATUSES,
} from "../../models/OrganizationMembership.js";
import User from "../../models/User.js";
import VerificationActivity from "../../models/VerificationActivity.js";
import VerificationReport from "../../models/VerificationReport.js";
import ApiError from "../../utils/ApiError.js";
import { assertVerificationReportAccess } from "./verificationAccessHelper.js";
import { formatSafeReport } from "./verificationWorkflowService.js";

const assertSupervisor = (role) => {
  if (
    role !== ORG_ROLE_KEYS.VERIFICATION_SUPERVISOR ||
    !roleHasPermission(role, PERMISSIONS.VERIFICATION_ASSIGN)
  ) {
    throw new ApiError(403, "Only a Verification Supervisor can assign reports.");
  }
};

export const listAssignableVerificationOfficers = async ({
  organizationId,
  role,
}) => {
  assertSupervisor(role);
  const memberships = await OrganizationMembership.find({
    organization: organizationId,
    role: ORG_ROLE_KEYS.VERIFICATION_OFFICER,
    status: MEMBERSHIP_STATUSES.ACTIVE,
  })
    .populate("user", "fullName email isActive")
    .sort({ createdAt: 1 })
    .lean();
  return memberships
    .filter((membership) => membership.user?.isActive)
    .map((membership) => ({
      id: membership.user._id.toString(),
      fullName: membership.user.fullName,
      email: membership.user.email,
    }));
};

export const assignVerificationReport = async ({
  organizationId,
  actorId,
  role,
  reportId,
  officerId,
  expectedVersion,
}) => {
  assertSupervisor(role);
  if (!mongoose.Types.ObjectId.isValid(String(officerId || ""))) {
    throw new ApiError(400, "A valid verification officer is required.");
  }
  const version = Number(expectedVersion);
  if (!Number.isInteger(version) || version < 0) {
    throw new ApiError(400, "A valid assignment version is required.");
  }
  const report = await assertVerificationReportAccess({
    organizationId,
    reportId,
  });
  const member = await OrganizationMembership.findOne({
    organization: organizationId,
    user: officerId,
    role: ORG_ROLE_KEYS.VERIFICATION_OFFICER,
    status: MEMBERSHIP_STATUSES.ACTIVE,
  }).select("_id").lean();
  if (!member || !(await User.exists({ _id: officerId, isActive: true }))) {
    throw new ApiError(404, "Active Verification Officer membership not found.");
  }

  const updated = await VerificationReport.findOneAndUpdate(
    {
      _id: report._id,
      organization: organizationId,
      assignmentVersion: version,
    },
    {
      $set: {
        assignedOfficer: officerId,
        assignedBy: actorId,
        assignedAt: new Date(),
      },
      $inc: { assignmentVersion: 1 },
    },
    { new: true, runValidators: true }
  ).populate("assignedOfficer", "fullName email");
  if (!updated) {
    throw new ApiError(409, "Verification assignment changed. Refresh and retry.");
  }
  await VerificationActivity.create({
    organization: organizationId,
    report: report._id,
    article: report.article,
    actor: actorId,
    action: "report.assigned",
    summary: "Verification report assigned to an officer.",
    details: {
      assignedOfficer: officerId,
      assignmentVersion: updated.assignmentVersion,
    },
  });
  return formatSafeReport(updated);
};
