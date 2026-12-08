import mongoose from "mongoose";

const templateMarginsSchema = new mongoose.Schema(
  {
    top: { type: Number, default: 15, min: 0, max: 100 },
    right: { type: Number, default: 15, min: 0, max: 100 },
    bottom: { type: Number, default: 15, min: 0, max: 100 },
    left: { type: Number, default: 15, min: 0, max: 100 },
  },
  { _id: false }
);

const templateTypographySchema = new mongoose.Schema(
  {
    fontFamily: { type: String, default: "Georgia, serif", trim: true, maxlength: 100 },
    fontSize: { type: Number, default: 14, min: 6, max: 144 },
    fontWeight: {
      type: String,
      enum: ["normal", "medium", "semibold", "bold"],
      default: "normal",
    },
    color: { type: String, default: "#111827", trim: true, maxlength: 40 },
    alignment: {
      type: String,
      enum: ["left", "center", "right", "justify"],
      default: "left",
    },
    lineHeight: { type: Number, default: 1.4, min: 0.8, max: 4 },
  },
  { _id: false }
);

const templatePositionSchema = new mongoose.Schema(
  {
    x: { type: Number, required: true, min: 0, max: 100 },
    y: { type: Number, required: true, min: 0, max: 100 },
    width: { type: Number, required: true, min: 1, max: 100 },
    height: { type: Number, required: true, min: 1, max: 100 },
  },
  { _id: false }
);

const templateZoneSchema = new mongoose.Schema(
  {
    zoneId: { type: String, trim: true, maxlength: 80, default: "" },
    zoneLabel: { type: String, trim: true, maxlength: 80, default: "" },
    type: {
      type: String,
      enum: ["article", "image", "text", "shape"],
      required: true,
    },
    position: {
      type: templatePositionSchema,
      required: true,
    },
    zIndex: {
      type: Number,
      default: 1,
      min: 0,
      max: 1000,
    },
    article: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Article",
      default: null,
    },
    image: {
      url: { type: String, trim: true, default: "" },
      caption: { type: String, trim: true, maxlength: 300, default: "" },
      altText: { type: String, trim: true, maxlength: 200, default: "" },
      fit: { type: String, enum: ["cover", "contain", "fill"], default: "cover" },
      cropPosition: { type: String, trim: true, maxlength: 40, default: "center" },
    },
    text: {
      content: { type: String, trim: true, maxlength: 5000, default: "" },
      typography: { type: templateTypographySchema, default: () => ({}) },
    },
    shape: {
      shapeType: {
        type: String,
        enum: ["rectangle", "line", "circle"],
        default: "rectangle",
      },
      fillColor: { type: String, trim: true, default: "transparent" },
      borderColor: { type: String, trim: true, default: "#cbd5e1" },
      borderWidth: { type: Number, default: 1, min: 0, max: 20 },
    },
    typography: {
      type: templateTypographySchema,
      default: () => ({}),
    },
  },
  { _id: true }
);

const newspaperTemplateSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      default: null,
      index: true,
    },
    isBuiltIn: {
      type: Boolean,
      default: false,
      index: true,
    },
    slug: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 140,
      default: undefined,
    },
    name: {
      type: String,
      required: [true, "Template name is required."],
      trim: true,
      maxlength: [120, "Template name cannot exceed 120 characters."],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, "Template description cannot exceed 500 characters."],
      default: "",
    },
    category: {
      type: String,
      enum: [
        "General News",
        "Editorial",
        "Front Page",
        "Business",
        "Sports",
        "Technology",
        "Magazine",
        "Minimal",
        "Custom",
      ],
      default: "Custom",
      index: true,
    },
    pageSize: {
      type: String,
      enum: ["A3", "A4", "LETTER", "CUSTOM"],
      default: "A4",
      index: true,
    },
    orientation: {
      type: String,
      enum: ["portrait", "landscape"],
      default: "portrait",
    },
    customDimensions: {
      widthMm: { type: Number, min: 100, max: 1000 },
      heightMm: { type: Number, min: 100, max: 1500 },
    },
    margins: {
      type: templateMarginsSchema,
      default: () => ({ top: 15, right: 15, bottom: 15, left: 15 }),
    },
    columns: {
      count: { type: Number, default: 3, min: 1, max: 12 },
      gap: { type: Number, default: 6, min: 0, max: 50 },
    },
    masthead: {
      enabled: { type: Boolean, default: false },
      title: { type: String, trim: true, maxlength: 160, default: "" },
      tagline: { type: String, trim: true, maxlength: 240, default: "" },
      showDivider: { type: Boolean, default: true },
    },
    header: {
      enabled: { type: Boolean, default: false },
      title: { type: String, trim: true, maxlength: 160, default: "" },
      subtitle: { type: String, trim: true, maxlength: 200, default: "" },
      showDate: { type: Boolean, default: true },
    },
    footer: {
      enabled: { type: Boolean, default: false },
      leftText: { type: String, trim: true, maxlength: 160, default: "" },
      showPageNumber: { type: Boolean, default: true },
    },
    elements: {
      type: [templateZoneSchema],
      default: [],
    },
    status: {
      type: String,
      enum: ["Active", "Archived"],
      default: "Active",
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

newspaperTemplateSchema.index(
  { slug: 1 },
  {
    unique: true,
    partialFilterExpression: { isBuiltIn: true, slug: { $exists: true } },
  }
);

newspaperTemplateSchema.index({ organization: 1, status: 1, createdAt: -1 });
newspaperTemplateSchema.index({ organization: 1, category: 1, pageSize: 1 });

export const TEMPLATE_CATEGORIES = [
  "General News",
  "Editorial",
  "Front Page",
  "Business",
  "Sports",
  "Technology",
  "Magazine",
  "Minimal",
  "Custom",
];

const NewspaperTemplate = mongoose.model("NewspaperTemplate", newspaperTemplateSchema);

export default NewspaperTemplate;
