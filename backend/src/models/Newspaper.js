import mongoose from "mongoose";
import { signMediaUrlIfManaged } from "../utils/mediaAccessUrl.js";

export const NEWSPAPER_STATUSES = Object.freeze({
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  ARCHIVED: "Archived",
});

export const PUBLICATION_FREQUENCIES = Object.freeze([
  "Daily",
  "Weekly",
  "Biweekly",
  "Monthly",
  "Weekend",
  "Special",
]);

export const PUBLICATION_DAYS = Object.freeze([
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
]);

const newspaperSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization is required"],
      index: true,
    },
    name: {
      type: String,
      required: [true, "Newspaper name is required"],
      trim: true,
      minlength: [2, "Newspaper name must be at least 2 characters"],
      maxlength: [120, "Newspaper name cannot exceed 120 characters"],
    },
    slug: {
      type: String,
      required: [true, "Newspaper slug is required"],
      lowercase: true,
      trim: true,
      match: [
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "Slug may only contain lowercase letters, numbers, and hyphens",
      ],
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: [1000, "Description cannot exceed 1000 characters"],
    },
    logo: {
      type: String,
      default: "",
      trim: true,
      maxlength: [500, "Logo path or URL cannot exceed 500 characters"],
    },
    coverImage: {
      type: String,
      default: "",
      trim: true,
      maxlength: [500, "Cover image path or URL cannot exceed 500 characters"],
    },
    language: {
      type: String,
      required: [true, "Language is required"],
      default: "English",
      trim: true,
      maxlength: [60, "Language cannot exceed 60 characters"],
    },
    languageCode: {
      type: String,
      default: "",
      trim: true,
      lowercase: true,
      maxlength: [20, "Language code cannot exceed 20 characters"],
    },
    supportedLanguages: {
      type: [
        {
          code: { type: String, default: "", trim: true, lowercase: true, maxlength: 20 },
          name: { type: String, default: "", trim: true, maxlength: 60 },
          script: { type: String, default: "", trim: true, maxlength: 60 },
        },
      ],
      default: [],
    },
    distribution: {
      country: { type: String, default: "", trim: true, maxlength: 80 },
      state: { type: String, default: "", trim: true, maxlength: 120 },
      stateCode: { type: String, default: "", trim: true, uppercase: true, maxlength: 20 },
      district: { type: String, default: "", trim: true, maxlength: 120 },
      districtCode: { type: String, default: "", trim: true, maxlength: 40 },
      city: { type: String, default: "", trim: true, maxlength: 120 },
      coverageType: {
        type: String,
        enum: ["", "national", "state", "district", "city", "local"],
        default: "",
        trim: true,
      },
      areaLabel: { type: String, default: "", trim: true, maxlength: 160 },
    },
    timezone: {
      type: String,
      required: [true, "Timezone is required"],
      default: "UTC",
      trim: true,
      maxlength: [80, "Timezone cannot exceed 80 characters"],
    },
    publicationFrequency: {
      type: String,
      enum: PUBLICATION_FREQUENCIES,
      default: "Daily",
    },
    publicationDays: {
      type: [String],
      enum: PUBLICATION_DAYS,
      default: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
    },
    publisherName: {
      type: String,
      default: "",
      trim: true,
      maxlength: [120, "Publisher name cannot exceed 120 characters"],
    },
    editorName: {
      type: String,
      default: "",
      trim: true,
      maxlength: [120, "Editor name cannot exceed 120 characters"],
    },
    contactEmail: {
      type: String,
      default: "",
      trim: true,
      lowercase: true,
      maxlength: [160, "Contact email cannot exceed 160 characters"],
    },
    website: {
      type: String,
      default: "",
      trim: true,
      maxlength: [300, "Website URL cannot exceed 300 characters"],
    },
    address: {
      type: String,
      default: "",
      trim: true,
      maxlength: [300, "Address cannot exceed 300 characters"],
    },
    primaryColor: {
      type: String,
      default: "#0B132B",
      trim: true,
      match: [/^#[0-9A-Fa-f]{6}$/, "Primary color must be a valid 6-digit hex code"],
    },
    secondaryColor: {
      type: String,
      default: "#1D4ED8",
      trim: true,
      match: [/^#[0-9A-Fa-f]{6}$/, "Secondary color must be a valid 6-digit hex code"],
    },
    status: {
      type: String,
      enum: Object.values(NEWSPAPER_STATUSES),
      default: NEWSPAPER_STATUSES.ACTIVE,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Creator is required"],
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

newspaperSchema.index({ organization: 1, slug: 1 }, { unique: true });

newspaperSchema.methods.toSafeObject = function toSafeObject() {
  const organizationId = this.organization?._id
    ? this.organization._id.toString()
    : this.organization?.toString() || "";

  return {
    id: this._id.toString(),
    organization: organizationId || undefined,
    name: this.name,
    slug: this.slug,
    description: this.description || "",
    logo: signMediaUrlIfManaged(this.logo || "", organizationId),
    coverImage: signMediaUrlIfManaged(this.coverImage || "", organizationId),
    language: this.language,
    languageCode: this.languageCode || "",
    supportedLanguages: Array.isArray(this.supportedLanguages)
      ? this.supportedLanguages.map((l) => ({
          code: l?.code || "",
          name: l?.name || "",
          script: l?.script || "",
        }))
      : [],
    distribution: {
      country: this.distribution?.country || "",
      state: this.distribution?.state || "",
      stateCode: this.distribution?.stateCode || "",
      district: this.distribution?.district || "",
      districtCode: this.distribution?.districtCode || "",
      city: this.distribution?.city || "",
      coverageType: this.distribution?.coverageType || "",
      areaLabel: this.distribution?.areaLabel || "",
    },
    timezone: this.timezone,
    publicationFrequency: this.publicationFrequency,
    publicationDays: Array.isArray(this.publicationDays) ? this.publicationDays : [],
    publisherName: this.publisherName || "",
    editorName: this.editorName || "",
    contactEmail: this.contactEmail || "",
    website: this.website || "",
    address: this.address || "",
    primaryColor: this.primaryColor || "#0B132B",
    secondaryColor: this.secondaryColor || "#1D4ED8",
    status: this.status,
    createdBy: this.createdBy?._id
      ? {
          id: this.createdBy._id.toString(),
          fullName: this.createdBy.fullName,
          email: this.createdBy.email,
        }
      : this.createdBy?.toString() || null,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const Newspaper = mongoose.model("Newspaper", newspaperSchema);

export default Newspaper;
