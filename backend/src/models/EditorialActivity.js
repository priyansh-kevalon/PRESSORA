import mongoose from "mongoose";

const editorialActivitySchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization is required"],
      index: true,
      immutable: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Actor is required"],
      immutable: true,
    },
    targetUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      immutable: true,
    },
    article: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Article",
      default: null,
      immutable: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      immutable: true,
    },
    fromStatus: {
      type: String,
      default: "",
      trim: true,
      maxlength: 60,
      immutable: true,
    },
    toStatus: {
      type: String,
      default: "",
      trim: true,
      maxlength: 60,
      immutable: true,
    },
    revisionNumber: {
      type: Number,
      default: null,
      min: 1,
      immutable: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
      immutable: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
      immutable: true,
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

editorialActivitySchema.index({ organization: 1, createdAt: -1 });
editorialActivitySchema.index({ organization: 1, article: 1, createdAt: -1 });
editorialActivitySchema.index({ organization: 1, targetUser: 1, createdAt: -1 });

const rejectEditorialActivityMutation = function blockMutation(next) {
  next(
    new Error(
      "EditorialActivity audit history is append-only and cannot be modified or deleted."
    )
  );
};

editorialActivitySchema.pre("save", function guardExistingSave(next) {
  if (!this.isNew) {
    return next(
      new Error(
        "EditorialActivity audit history is append-only and cannot be modified."
      )
    );
  }
  return next();
});

for (const op of [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "replaceOne",
  "deleteOne",
  "findOneAndDelete",
]) {
  editorialActivitySchema.pre(op, rejectEditorialActivityMutation);
}

editorialActivitySchema.pre("deleteMany", function guardDeleteMany(next) {
  const filter = this.getFilter() || {};
  const dbName = String(this.model?.db?.name || "");
  const isEmptyTestWipe =
    Object.keys(filter).length === 0 &&
    (process.env.NODE_ENV === "test" || dbName.endsWith("_test"));
  if (isEmptyTestWipe) {
    return next();
  }
  return next(
    new Error(
      "EditorialActivity audit history is append-only and cannot be deleted."
    )
  );
});

const EditorialActivity = mongoose.model(
  "EditorialActivity",
  editorialActivitySchema
);

export default EditorialActivity;
