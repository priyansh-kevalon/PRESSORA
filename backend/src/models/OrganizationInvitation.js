import mongoose from "mongoose";
import { ORG_MEMBERSHIP_ROLES, USER_ROLES } from "../config/roles.js";

export const INVITATION_STATUSES = Object.freeze({
  PENDING: "pending",
  ACCEPTED: "accepted",
  CANCELLED: "cancelled",
  EXPIRED: "expired",
});

const organizationInvitationSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization is required"],
      index: true,
    },
    email: {
      type: String,
      required: [true, "Invited email is required"],
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please provide a valid email address"],
      index: true,
    },
    fullName: {
      type: String,
      default: "",
      trim: true,
      maxlength: [100, "Full name cannot exceed 100 characters"],
    },
    role: {
      type: String,
      enum: ORG_MEMBERSHIP_ROLES,
      default: USER_ROLES.JOURNALIST,
      required: true,
    },
    tokenHash: {
      type: String,
      required: true,
      select: false,
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(INVITATION_STATUSES),
      default: INVITATION_STATUSES.PENDING,
      index: true,
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    acceptedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.tokenHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

organizationInvitationSchema.index({ organization: 1, email: 1, status: 1 });

organizationInvitationSchema.methods.toSafeObject = function toSafeObject() {
  const effectiveStatus =
    this.status === INVITATION_STATUSES.PENDING &&
    this.expiresAt &&
    this.expiresAt <= new Date()
      ? INVITATION_STATUSES.EXPIRED
      : this.status;

  return {
    id: this._id.toString(),
    organization: this.organization?._id
      ? this.organization.toSafeObject?.() || this.organization._id.toString()
      : this.organization?.toString(),
    email: this.email,
    fullName: this.fullName,
    role: this.role,
    status: effectiveStatus,
    expiresAt: this.expiresAt,
    invitedBy: this.invitedBy?._id
      ? {
          id: this.invitedBy._id.toString(),
          fullName: this.invitedBy.fullName,
          email: this.invitedBy.email,
        }
      : this.invitedBy?.toString() || null,
    acceptedAt: this.acceptedAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const OrganizationInvitation = mongoose.model(
  "OrganizationInvitation",
  organizationInvitationSchema
);

export default OrganizationInvitation;
