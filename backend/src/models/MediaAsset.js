import mongoose from "mongoose";

const mediaAssetSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    filename: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    mimeType: {
      type: String,
      required: true,
      enum: ["image/png", "image/jpeg", "image/webp"],
    },
    size: {
      type: Number,
      required: true,
      min: 1,
    },
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    storageProvider: {
      type: String,
      enum: ["local", "cloudinary"],
      default: "local",
      index: true,
    },
    storageKey: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },
    title: {
      type: String,
      default: "",
      trim: true,
      maxlength: 160,
    },
    altText: {
      type: String,
      default: "",
      trim: true,
      maxlength: 300,
    },
    caption: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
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

mediaAssetSchema.index({ organization: 1, createdAt: -1 });
mediaAssetSchema.index({ organization: 1, mimeType: 1 });

const MediaAsset = mongoose.model("MediaAsset", mediaAssetSchema);

export default MediaAsset;
