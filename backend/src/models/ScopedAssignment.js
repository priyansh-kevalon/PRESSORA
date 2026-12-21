import mongoose from "mongoose";
import { SCOPE_TYPE_VALUES } from "../config/scopeTypes.js";
import { ASSIGNABLE_ORG_ROLES, USER_ROLES } from "../config/roles.js";

export const SCOPED_ASSIGNMENT_STATUSES = Object.freeze({
  ACTIVE: "active",
  INACTIVE: "inactive",
});

const scopedAssignmentSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization reference is required"],
      index: true,
    },
    membership: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "OrganizationMembership",
      required: [true, "Organization membership reference is required"],
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User reference is required"],
      index: true,
    },
    role: {
      type: String,
      enum: ASSIGNABLE_ORG_ROLES,
      required: [true, "Assigned role is required"],
      default: USER_ROLES.JOURNALIST,
    },
    scopeType: {
      type: String,
      enum: SCOPE_TYPE_VALUES,
      required: [true, "Scope type is required"],
      index: true,
    },
    scopeRef: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
      index: true,
    },
    scopeKey: {
      type: String,
      default: "",
      trim: true,
      maxlength: [120, "Scope key cannot exceed 120 characters"],
    },
    status: {
      type: String,
      enum: Object.values(SCOPED_ASSIGNMENT_STATUSES),
      default: SCOPED_ASSIGNMENT_STATUSES.ACTIVE,
      required: true,
      index: true,
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Assigned-by user reference is required"],
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    notes: {
      type: String,
      default: "",
      trim: true,
      maxlength: [500, "Notes cannot exceed 500 characters"],
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate active assignment for the same membership+role+scope.
scopedAssignmentSchema.index(
  { organization: 1, membership: 1, role: 1, scopeType: 1, scopeRef: 1, scopeKey: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: { status: SCOPED_ASSIGNMENT_STATUSES.ACTIVE },
    name: "uniq_active_scoped_assignment",
  }
);

scopedAssignmentSchema.index({ organization: 1, user: 1, status: 1 });
scopedAssignmentSchema.index({ organization: 1, scopeType: 1, scopeRef: 1, status: 1 });

const ScopedAssignment = mongoose.model("ScopedAssignment", scopedAssignmentSchema);

export default ScopedAssignment;
