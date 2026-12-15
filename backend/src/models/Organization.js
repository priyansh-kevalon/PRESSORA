import mongoose from "mongoose";
import { signMediaUrlIfManaged } from "../utils/mediaAccessUrl.js";

export const ORGANIZATION_STATUSES = Object.freeze({
  ACTIVE: "active",
  SUSPENDED: "suspended",
  ARCHIVED: "archived",
});

const organizationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Organization name is required"],
      trim: true,
      minlength: [2, "Organization name must be at least 2 characters"],
      maxlength: [120, "Organization name cannot exceed 120 characters"],
    },
    slug: {
      type: String,
      required: [true, "Organization slug is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "Slug may only contain lowercase letters, numbers, and hyphens",
      ],
    },
    logo: {
      type: String,
      default: "",
      trim: true,
      maxlength: [500, "Logo URL cannot exceed 500 characters"],
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Organization owner is required"],
      index: true,
    },
    status: {
      type: String,
      enum: Object.values(ORGANIZATION_STATUSES),
      default: ORGANIZATION_STATUSES.ACTIVE,
    },
    editorialPolicy: {
      requireVerificationSignOffForApproval: {
        type: Boolean,
        default: false,
      },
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

organizationSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    name: this.name,
    slug: this.slug,
    logo: this.logo ? signMediaUrlIfManaged(this.logo, this._id) : this.logo,
    owner: this.owner?._id ? this.owner._id.toString() : this.owner?.toString(),
    status: this.status,
    editorialPolicy: {
      requireVerificationSignOffForApproval: Boolean(
        this.editorialPolicy?.requireVerificationSignOffForApproval
      ),
    },
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const Organization = mongoose.model("Organization", organizationSchema);

export default Organization;
