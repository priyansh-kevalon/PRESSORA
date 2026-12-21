import mongoose from "mongoose";
import { ORG_MEMBERSHIP_ROLES, USER_ROLES } from "../config/roles.js";

export const MEMBERSHIP_STATUSES = Object.freeze({
  ACTIVE: "active",
  INVITED: "invited",
  SUSPENDED: "suspended",
});

const organizationMembershipSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User reference is required"],
      index: true,
    },
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization reference is required"],
      index: true,
    },
    role: {
      type: String,
      enum: ORG_MEMBERSHIP_ROLES,
      default: USER_ROLES.JOURNALIST,
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(MEMBERSHIP_STATUSES),
      default: MEMBERSHIP_STATUSES.ACTIVE,
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

organizationMembershipSchema.index(
  { user: 1, organization: 1 },
  { unique: true }
);

organizationMembershipSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    user: this.user?._id ? this.user.toSafeObject?.() || this.user._id.toString() : this.user?.toString(),
    organization: this.organization?._id
      ? this.organization.toSafeObject?.() || this.organization._id.toString()
      : this.organization?.toString(),
    role: this.role,
    status: this.status,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const OrganizationMembership = mongoose.model(
  "OrganizationMembership",
  organizationMembershipSchema
);

export default OrganizationMembership;
