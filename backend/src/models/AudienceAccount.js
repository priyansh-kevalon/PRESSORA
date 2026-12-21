import mongoose from "mongoose";
import bcrypt from "bcrypt";

export const AUDIENCE_ACCOUNT_TYPES = Object.freeze(["Reader", "Participant"]);

const readingHistoryEntrySchema = new mongoose.Schema(
  {
    article: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Article",
      required: true,
    },
    readAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false }
);

const audienceAccountSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please provide a valid email address"],
    },
    passwordHash: { type: String, required: true, select: false },
    accountType: {
      type: String,
      enum: AUDIENCE_ACCOUNT_TYPES,
      required: true,
      immutable: true,
    },
    tokenVersion: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
    preferences: {
      language: { type: String, default: "", trim: true, maxlength: 60 },
      region: { type: String, default: "", trim: true, maxlength: 120 },
      categories: {
        type: [{ type: String, trim: true, maxlength: 60 }],
        default: [],
        validate: {
          validator: (items) => items.length <= 20,
          message: "No more than 20 preferred categories are allowed.",
        },
      },
    },
    bookmarks: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Article" }],
      default: [],
      validate: {
        validator: (items) => items.length <= 500,
        message: "No more than 500 articles can be bookmarked.",
      },
    },
    readingHistory: {
      type: [readingHistoryEntrySchema],
      default: [],
      validate: {
        validator: (items) => items.length <= 100,
        message: "Reading history is limited to the latest 100 items.",
      },
    },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

audienceAccountSchema.pre("save", async function hashAudiencePassword(next) {
  if (!this.isModified("passwordHash")) return next();
  this.passwordHash = await bcrypt.hash(this.passwordHash, 12);
  return next();
});

audienceAccountSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.passwordHash);
};

audienceAccountSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    fullName: this.fullName,
    email: this.email,
    accountType: this.accountType,
    preferences: this.preferences,
    lastLoginAt: this.lastLoginAt,
    createdAt: this.createdAt,
  };
};

audienceAccountSchema.index({ accountType: 1, createdAt: -1 });

const AudienceAccount = mongoose.model("AudienceAccount", audienceAccountSchema);

export default AudienceAccount;
