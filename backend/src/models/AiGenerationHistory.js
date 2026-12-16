import mongoose from "mongoose";

export const AI_OPERATION_TYPES = Object.freeze([
  "news_generation",
  "headline_generation",
  "summarization",
  "rewrite",
  "grammar_correction",
  "seo_optimization",
  "categorization",
  "translation",
  "image_suggestion",
  "duplicate_check",
  "url_extraction",
]);

const aiGenerationHistorySchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization is required"],
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User is required"],
      index: true,
    },
    newspaper: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Newspaper",
      default: null,
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "NewspaperCategory",
      default: null,
    },
    article: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Article",
      default: null,
    },
    operationType: {
      type: String,
      enum: AI_OPERATION_TYPES,
      required: true,
      index: true,
    },
    inputReference: {
      topic: { type: String, default: "", maxlength: 240 },
      sourceUrl: { type: String, default: "", maxlength: 500 },
      language: { type: String, default: "English", maxlength: 60 },
      targetLanguage: { type: String, default: "", maxlength: 60 },
      tone: { type: String, default: "", maxlength: 60 },
      length: { type: String, default: "", maxlength: 60 },
      snippet: { type: String, default: "", maxlength: 400 },
    },
    outputReference: {
      headline: { type: String, default: "", maxlength: 240 },
      summary: { type: String, default: "", maxlength: 600 },
      payload: { type: mongoose.Schema.Types.Mixed, default: {} },
    },
    provider: { type: String, default: "", trim: true },
    model: { type: String, default: "", trim: true },
    language: { type: String, default: "English", trim: true },
    targetLanguage: { type: String, default: "", trim: true },
    usage: {
      promptTokens: { type: Number, default: 0 },
      completionTokens: { type: Number, default: 0 },
      totalTokens: { type: Number, default: 0 },
      estimated: { type: Boolean, default: false },
    },
    status: {
      type: String,
      enum: ["completed", "failed"],
      default: "completed",
    },
    errorMessage: { type: String, default: "", maxlength: 300 },
    durationMs: { type: Number, default: 0 },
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

aiGenerationHistorySchema.index({ organization: 1, createdAt: -1 });
aiGenerationHistorySchema.index({ organization: 1, user: 1, createdAt: -1 });

aiGenerationHistorySchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    organization: this.organization?._id
      ? this.organization._id.toString()
      : this.organization?.toString(),
    user: this.user?._id
      ? {
          id: this.user._id.toString(),
          fullName: this.user.fullName,
          email: this.user.email,
        }
      : this.user?.toString() || null,
    newspaper: this.newspaper?._id
      ? { id: this.newspaper._id.toString(), name: this.newspaper.name }
      : this.newspaper?.toString() || null,
    category: this.category?._id
      ? { id: this.category._id.toString(), name: this.category.name }
      : this.category?.toString() || null,
    article: this.article?._id
      ? { id: this.article._id.toString(), title: this.article.title }
      : this.article?.toString() || null,
    operationType: this.operationType,
    inputReference: this.inputReference || {},
    outputReference: this.outputReference || {},
    provider: this.provider || "",
    model: this.model || "",
    language: this.language || "English",
    targetLanguage: this.targetLanguage || "",
    usage: this.usage || {
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      estimated: false,
    },
    status: this.status,
    durationMs: this.durationMs || 0,
    createdAt: this.createdAt,
  };
};

const AiGenerationHistory = mongoose.model(
  "AiGenerationHistory",
  aiGenerationHistorySchema
);

export default AiGenerationHistory;
