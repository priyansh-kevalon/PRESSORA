import mongoose from "mongoose";

const collectionCenterSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      minlength: 2,
      maxlength: 32,
    },
    region: { type: String, default: "", trim: true, maxlength: 120 },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

collectionCenterSchema.index(
  { organization: 1, code: 1 },
  { unique: true, name: "uniq_collection_center_code_per_org" }
);

const CollectionCenter = mongoose.model("CollectionCenter", collectionCenterSchema);

export default CollectionCenter;
