import mongoose from "mongoose";

const { Schema } = mongoose;

const marginsSchema = new Schema(
  {
    top: { type: Number, default: 10, min: 0, max: 100 },
    right: { type: Number, default: 10, min: 0, max: 100 },
    bottom: { type: Number, default: 10, min: 0, max: 100 },
    left: { type: Number, default: 10, min: 0, max: 100 },
  },
  { _id: false }
);

const typographySchema = new Schema(
  {
    fontFamily: {
      type: String,
      default: "Arial",
      trim: true,
      maxlength: 100,
    },
    fontSize: {
      type: Number,
      default: 16,
      min: 1,
      max: 300,
    },
    fontWeight: {
      type: String,
      enum: ["normal", "bold", "600", "700", "800"],
      default: "normal",
    },
    color: {
      type: String,
      default: "#000000",
      match: /^#[0-9A-Fa-f]{6}$/,
    },
    textAlign: {
      type: String,
      enum: ["left", "center", "right", "justify"],
      default: "left",
    },
    lineHeight: {
      type: Number,
      default: 1.5,
      min: 0.5,
      max: 5,
    },
  },
  { _id: false }
);

const positionSchema = new Schema(
  {
    x: { type: Number, required: true, min: 0, max: 100 },
    y: { type: Number, required: true, min: 0, max: 100 },
    width: { type: Number, required: true, min: 0.1, max: 100 },
    height: { type: Number, required: true, min: 0.1, max: 100 },
  },
  { _id: false }
);

const layoutElementSchema = new Schema(
  {
    type: {
      type: String,
      enum: ["article", "image", "text", "shape"],
      required: true,
    },

    position: {
      type: positionSchema,
      required: true,
    },

    zIndex: {
      type: Number,
      default: 1,
      min: 0,
      max: 10000,
    },

    article: {
      type: Schema.Types.ObjectId,
      ref: "Article",
      default: null,
    },

    image: {
      url: {
        type: String,
        trim: true,
        maxlength: 2000,
      },
      caption: {
        type: String,
        trim: true,
        maxlength: 500,
      },
      altText: {
        type: String,
        trim: true,
        maxlength: 300,
      },
      fit: {
        type: String,
        enum: ["cover", "contain", "fill"],
        default: "cover",
      },
      cropPosition: {
        type: String,
        enum: ["center", "top", "bottom", "left", "right"],
        default: "center",
      },
    },

    text: {
      content: {
        type: String,
        default: "",
        maxlength: 20000,
      },
      typography: {
        type: typographySchema,
        default: () => ({}),
      },
    },

    shape: {
      shapeType: {
        type: String,
        enum: ["rectangle", "line", "circle"],
        default: "rectangle",
      },
      fillColor: {
        type: String,
        default: "#FFFFFF",
        match: /^#[0-9A-Fa-f]{6}$/,
      },
      borderColor: {
        type: String,
        default: "#000000",
        match: /^#[0-9A-Fa-f]{6}$/,
      },
      borderWidth: {
        type: Number,
        default: 1,
        min: 0,
        max: 50,
      },
    },

    typography: {
      type: typographySchema,
      default: () => ({}),
    },
  },
  { timestamps: true }
);

const newspaperPageSchema = new Schema(
  {
    organization: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },

    newspaper: {
      type: Schema.Types.ObjectId,
      ref: "Newspaper",
      required: true,
      index: true,
    },

    edition: {
      type: Schema.Types.ObjectId,
      ref: "Edition",
      required: true,
      index: true,
    },

    pageNumber: {
      type: Number,
      required: true,
      min: 1,
      max: 500,
    },

    name: {
      type: String,
      trim: true,
      default: function () {
        return `Page ${this.pageNumber}`;
      },
      maxlength: 150,
    },

    pageSize: {
      type: String,
      enum: ["A3", "A4", "LETTER", "CUSTOM"],
      default: "A3",
    },

    orientation: {
      type: String,
      enum: ["portrait", "landscape"],
      default: "portrait",
    },

    customDimensions: {
      width: { type: Number, min: 50, max: 2000 },
      height: { type: Number, min: 50, max: 2000 },
      unit: {
        type: String,
        enum: ["mm", "px"],
        default: "mm",
      },
    },

    margins: {
      type: marginsSchema,
      default: () => ({}),
    },

    columns: {
      count: {
        type: Number,
        default: 4,
        min: 1,
        max: 12,
      },
      gap: {
        type: Number,
        default: 5,
        min: 0,
        max: 100,
      },
    },

    elements: {
      type: [layoutElementSchema],
      default: [],
      validate: {
        validator: (elements) => elements.length <= 200,
        message: "A page cannot contain more than 200 layout elements.",
      },
    },

    templateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "NewspaperTemplate",
      default: null,
      index: true,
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

    status: {
      type: String,
      enum: ["Draft", "Final"],
      default: "Draft",
      index: true,
    },

    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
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

newspaperPageSchema.index(
  { edition: 1, pageNumber: 1 },
  { unique: true }
);

newspaperPageSchema.index({
  organization: 1,
  edition: 1,
  status: 1,
});

const NewspaperPage = mongoose.model(
  "NewspaperPage",
  newspaperPageSchema
);

export default NewspaperPage;
