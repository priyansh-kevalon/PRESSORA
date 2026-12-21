import mongoose from "mongoose";

const issueReportSchema = new mongoose.Schema(
  {
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    reportedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const checkSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ["ready", "needs_attention"],
      required: true,
    },
    issues: {
      type: [String],
      default: [],
    },
    checkedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    checkedAt: {
      type: Date,
      default: Date.now,
    },
    pageCount: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const editionProductionReportSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    edition: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Edition",
      required: true,
      index: true,
    },
    latestCheck: {
      type: checkSchema,
      default: null,
    },
    issueReports: {
      type: [issueReportSchema],
      default: [],
    },
  },
  { timestamps: true }
);

editionProductionReportSchema.index(
  { organization: 1, edition: 1 },
  { unique: true }
);

const EditionProductionReport = mongoose.model(
  "EditionProductionReport",
  editionProductionReportSchema
);

export default EditionProductionReport;
