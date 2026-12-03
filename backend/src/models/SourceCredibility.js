import mongoose from "mongoose";

export const CREDIBILITY_TIERS = Object.freeze({
  TRUSTED: "trusted",
  PENDING: "pending",
  CAUTION: "caution",
  UNRELIABLE: "unreliable",
});

const HOSTNAME_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const TLD_REGEX = /^[a-z]{2,63}$/;

export const isValidHostname = (value) => {
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  if (normalized.length < 3 || normalized.length > 253) return false;
  if (normalized.startsWith(".") || normalized.endsWith(".")) return false;

  const labels = normalized.split(".");
  if (labels.length < 2) return false;
  if (labels.some((label) => !label || label.length > 63)) return false;

  const tld = labels[labels.length - 1];
  if (!TLD_REGEX.test(tld)) return false;

  return labels.every((label) => HOSTNAME_LABEL_REGEX.test(label));
};

const sourceCredibilitySchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization is required"],
      index: true,
    },
    newsSource: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "NewsSource",
      default: null,
      index: true,
    },
    domain: {
      type: String,
      required: [true, "Domain is required"],
      trim: true,
      lowercase: true,
      minlength: [3, "Domain must be at least 3 characters"],
      maxlength: [253, "Domain cannot exceed 253 characters"],
      validate: {
        validator: isValidHostname,
        message: "Domain must be a valid hostname (e.g. example.org).",
      },
    },
    displayName: {
      type: String,
      default: "",
      trim: true,
      maxlength: [160, "Display name cannot exceed 160 characters"],
    },
    tier: {
      type: String,
      enum: Object.values(CREDIBILITY_TIERS),
      default: CREDIBILITY_TIERS.PENDING,
      index: true,
    },
    credibilityScore: {
      type: Number,
      default: 50,
      min: [0, "Credibility score cannot be negative"],
      max: [100, "Credibility score cannot exceed 100"],
    },
    supportedEvidenceCount: {
      type: Number,
      default: 0,
      min: [0, "Supported evidence count cannot be negative"],
    },
    contradictedEvidenceCount: {
      type: Number,
      default: 0,
      min: [0, "Contradicted evidence count cannot be negative"],
    },
    totalEvaluatedCount: {
      type: Number,
      default: 0,
      min: [0, "Total evaluated count cannot be negative"],
    },
    editorialAssessmentNotes: {
      type: String,
      default: "",
      trim: true,
      maxlength: [1000, "Editorial assessment notes cannot exceed 1000 characters"],
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    reviewedAt: {
      type: Date,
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

// Per-organization domain uniqueness isolates source trust ratings across tenants.
sourceCredibilitySchema.index({ organization: 1, domain: 1 }, { unique: true });
sourceCredibilitySchema.index({
  organization: 1,
  tier: 1,
  credibilityScore: -1,
});

const SourceCredibility = mongoose.model(
  "SourceCredibility",
  sourceCredibilitySchema
);

export default SourceCredibility;
