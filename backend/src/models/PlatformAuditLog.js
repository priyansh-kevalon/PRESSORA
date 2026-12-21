import mongoose from "mongoose";

const IMMUTABLE_CORE_FIELDS = [
  "actor",
  "source",
  "action",
  "targetType",
  "targetId",
  "details",
];

const platformAuditLogSchema = new mongoose.Schema(
  {
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      index: true,
      immutable: true,
    },
    source: {
      type: String,
      enum: ["platform_admin", "bootstrap"],
      default: "platform_admin",
      required: true,
      immutable: true,
    },
    action: {
      type: String,
      enum: [
        "organization.status.updated",
        "platform_admin.granted",
        "platform_admin.revoked",
      ],
      required: true,
      index: true,
      immutable: true,
    },
    targetType: {
      type: String,
      enum: ["organization", "platform_admin"],
      required: true,
      immutable: true,
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
      immutable: true,
    },
    details: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
      immutable: true,
    },
    status: {
      type: String,
      enum: ["started", "completed", "failed"],
      default: "started",
      required: true,
    },
    failureReason: {
      type: String,
      default: "",
      maxlength: 500,
    },
  },
  { timestamps: true }
);

platformAuditLogSchema.index({ createdAt: -1, _id: -1 });
platformAuditLogSchema.index({ action: 1, createdAt: -1, _id: -1 });
platformAuditLogSchema.index({ targetType: 1, targetId: 1, createdAt: -1, _id: -1 });

platformAuditLogSchema.pre("save", async function enforceImmutability() {
  if (this.isNew) return;

  for (const field of IMMUTABLE_CORE_FIELDS) {
    if (this.isModified(field)) {
      throw new Error("Platform audit records are immutable and cannot be modified.");
    }
  }

  const persisted = await this.constructor
    .findById(this._id)
    .select("status failureReason")
    .lean();

  if (!persisted) {
    throw new Error("Platform audit record not found.");
  }

  if (persisted.status !== "started") {
    throw new Error("Finalized platform audit records are immutable and cannot be modified.");
  }

  if (!["completed", "failed"].includes(this.status)) {
    throw new Error("Platform audit status may only finalize from started to completed or failed.");
  }
});

const rejectImmutableMutation = function rejectImmutableMutation() {
  throw new Error("Platform audit records are immutable and cannot be modified or deleted.");
};

for (const hook of [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "replaceOne",
  "deleteOne",
  "findOneAndDelete",
]) {
  platformAuditLogSchema.pre(hook, rejectImmutableMutation);
}

const PlatformAuditLog = mongoose.model(
  "PlatformAuditLog",
  platformAuditLogSchema
);

export default PlatformAuditLog;
