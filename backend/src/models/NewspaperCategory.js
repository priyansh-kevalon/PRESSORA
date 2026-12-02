import mongoose from "mongoose";

export const CATEGORY_STATUSES = Object.freeze({
  ACTIVE: "active",
  INACTIVE: "inactive",
});

const newspaperCategorySchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization is required"],
      index: true,
    },
    newspaper: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Newspaper",
      required: [true, "Newspaper is required"],
      index: true,
    },
    name: {
      type: String,
      required: [true, "Category name is required"],
      trim: true,
      minlength: [2, "Category name must be at least 2 characters"],
      maxlength: [80, "Category name cannot exceed 80 characters"],
    },
    nameNormalized: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      select: false,
    },
    slug: {
      type: String,
      required: [true, "Category slug is required"],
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
      maxlength: [400, "Description cannot exceed 400 characters"],
    },
    displayOrder: {
      type: Number,
      default: 0,
      min: [0, "Display order must be a non-negative number"],
    },
    status: {
      type: String,
      enum: Object.values(CATEGORY_STATUSES),
      default: CATEGORY_STATUSES.ACTIVE,
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.nameNormalized;
        delete ret.__v;
        return ret;
      },
    },
  }
);

newspaperCategorySchema.pre("validate", function syncNameNormalized(next) {
  if (this.name) {
    this.nameNormalized = this.name.trim().toLowerCase();
  }
  next();
});

newspaperCategorySchema.index({ newspaper: 1, slug: 1 }, { unique: true });
newspaperCategorySchema.index(
  { newspaper: 1, nameNormalized: 1 },
  { unique: true }
);

newspaperCategorySchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    organization: this.organization?._id
      ? this.organization._id.toString()
      : this.organization?.toString(),
    newspaper: this.newspaper?._id
      ? this.newspaper._id.toString()
      : this.newspaper?.toString(),
    name: this.name,
    slug: this.slug,
    description: this.description || "",
    displayOrder: this.displayOrder ?? 0,
    status: this.status,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const NewspaperCategory = mongoose.model(
  "NewspaperCategory",
  newspaperCategorySchema
);

export default NewspaperCategory;
