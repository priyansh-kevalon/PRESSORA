import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileCheck2,
  ImagePlus,
  Loader2,
  Save,
  SearchCheck,
  Send,
  ShieldAlert,
  Sparkles,
  Upload,
} from "lucide-react";
import {
  checkAiDuplicates,
  saveAiArticle,
  suggestAiImages,
  updateAiArticle,
} from "../../services/aiService.js";
import { submitWorkflowArticle } from "../../services/articleWorkflowService.js";
import { uploadMediaImage } from "../../services/mediaService.js";
import SafeMediaImage from "../common/SafeMediaImage.jsx";
import MediaAssetPicker from "./MediaAssetPicker.jsx";
import {
  FALLBACK_LANGUAGES,
  buildDynamicLanguageOptions,
  languageLabel,
  persistAiEditorDraft,
  resolveLanguageMetadata,
  resolveLanguageSelection,
} from "../../utils/bharatMeta.js";

const AiArticleEditorPanel = ({
  draft,
  onChangeDraft,
  newspapers = [],
  categories = [],
  languages = [],
  onSaved,
}) => {
  const languageOptions = useMemo(
    () =>
      buildDynamicLanguageOptions(languages, FALLBACK_LANGUAGES, {
        includeLegacy: [draft.language],
      }),
    [languages, draft.language]
  );
  const activeLangMeta = useMemo(
    () => resolveLanguageMetadata(draft.language || "English", languageOptions),
    [draft.language, languageOptions]
  );
  const [saving, setSaving] = useState(false);
  const [dupChecking, setDupChecking] = useState(false);
  const [dupReport, setDupReport] = useState(null);
  const [imgLoading, setImgLoading] = useState(false);
  const [imgSuggestions, setImgSuggestions] = useState(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const updateField = (field, value) => {
    onChangeDraft((prev) => ({ ...prev, [field]: value }));
    if (error) setError("");
  };

  const updateSeo = (field, value) => {
    onChangeDraft((prev) => ({
      ...prev,
      seoMetadata: { ...(prev.seoMetadata || {}), [field]: value },
    }));
  };

  const handleDuplicateCheck = async () => {
    if (!draft.title?.trim()) {
      setError("Enter a headline before checking for duplicates.");
      return;
    }
    setDupChecking(true);
    setError("");
    try {
      const res = await checkAiDuplicates({
        title: draft.title.trim(),
        content: draft.content || "",
        excludeArticleId: draft.savedArticleId || null,
      });
      setDupReport(res?.data?.report || null);
    } catch (err) {
      setError(err.message || "Failed to check duplicates.");
    } finally {
      setDupChecking(false);
    }
  };

  const handleImageSuggest = async () => {
    if (!draft.title?.trim()) {
      setError("Enter a headline first to generate image guidance.");
      return;
    }
    setImgLoading(true);
    setError("");
    try {
      const res = await suggestAiImages({
        headline: draft.title.trim(),
        summary: draft.summary || "",
        category: draft.section || "",
        language: draft.language || "English",
      });
      setImgSuggestions(res?.data?.suggestions || null);
    } catch (err) {
      setError(err.message || "Unable to generate image suggestions.");
    } finally {
      setImgLoading(false);
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingImage(true);
    setError("");
    try {
      const res = await uploadMediaImage(file);
      const url = res?.data?.file?.url || "";
      onChangeDraft((prev) => ({
        ...prev,
        featuredImage: { ...(prev.featuredImage || {}), url },
      }));
    } catch (err) {
      setError(err.message || "Failed to upload featured image.");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleMediaSelect = (asset) => {
    onChangeDraft((prev) => ({
      ...prev,
      featuredImage: {
        ...(prev.featuredImage || {}),
        url: asset.url || "",
        caption: asset.caption || prev.featuredImage?.caption || "",
        altText: asset.altText || prev.featuredImage?.altText || "",
      },
    }));
    setMediaPickerOpen(false);
  };

  const syncSavedArticleToDraft = (
    saved,
    fallbackPayload = {},
    targetStatus = "Draft"
  ) => {
    if (!saved?.id && !saved?._id) return;
    const nextId = saved.id || saved._id;
    onChangeDraft((prev) => ({
      ...prev,
      savedArticleId: nextId,
      savedStatus: saved.status || prev.savedStatus || targetStatus,
      workflowVersion:
        saved.workflowVersion ??
        (prev.savedArticleId ? (prev.workflowVersion ?? 0) + 1 : 0),
      language: saved.language || prev.language,
      languageCode:
        saved.languageCode ??
        fallbackPayload.languageCode ??
        prev.languageCode ??
        "",
      translations: Array.isArray(saved.translations)
        ? saved.translations
        : prev.translations,
    }));
  };

  const handleSave = async (targetStatus) => {
    if (!draft.title || draft.title.trim().length < 3) {
      setError("Headline must be at least 3 characters before saving.");
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const wasExisting = Boolean(draft.savedArticleId);
      const saved = await persistAiEditorDraft({
        draft,
        targetStatus,
        languageOptions,
        saveAiArticle,
        updateAiArticle,
        submitWorkflowArticle,
        onSyncSaved: syncSavedArticleToDraft,
      });

      setMessage(
        targetStatus === "Submitted"
          ? "Submitted AI-assisted article for human editorial review."
          : wasExisting
            ? "Updated AI-assisted article changes cleanly."
            : "Saved AI-assisted draft to MongoDB."
      );
      onSaved?.(saved);
    } catch (err) {
      setError(err.message || "Unable to save article.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <aside className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-4 w-4 text-blue-700" />
            <h2 className="font-serif text-lg font-bold text-[#0B132B]">
              AI Article Editor & Preview
            </h2>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500">
            All AI drafts require human editorial review before approval or publishing.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPreviewMode((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B132B] hover:bg-slate-50"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>{previewMode ? "Edit Mode" : "Live Preview"}</span>
        </button>
      </div>

      {/* Editorial Verification Guard Notice */}
      <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-[11px] text-amber-950">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <div>
          <span className="font-semibold">Human Verification Required:</span>{" "}
          AI-generated wording is marked as non-published until verified by an Editor or Admin.
          {draft.savedStatus && (
            <span className="ml-1.5 rounded bg-white px-1.5 py-0.5 font-semibold text-[#0B132B]">
              Saved: {draft.savedStatus}
            </span>
          )}
        </div>
      </div>

      {message && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
        >
          {error}
        </div>
      )}

      {previewMode ? (
        <article
          dir={activeLangMeta.direction}
          className="mt-4 space-y-4 rounded-xl border border-slate-200 bg-slate-50/50 p-5"
        >
          <div dir="ltr" className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="rounded bg-[#0B132B] px-2 py-0.5 font-semibold text-white">
              {draft.section || "General"}
            </span>
            <span className="rounded bg-blue-50 px-2 py-0.5 font-semibold text-blue-800">
              {draft.language || "English"}
              {resolveLanguageSelection(draft.language).languageCode
                ? ` (${resolveLanguageSelection(draft.language).languageCode})`
                : ""}
            </span>
            <span className="rounded bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
              AI-Assisted Draft
            </span>
          </div>
          <h3 className="font-serif text-2xl font-bold text-[#0B132B]">
            {draft.title || "Untitled Article Draft"}
          </h3>
          {draft.summary && (
            <p className="text-sm font-medium text-slate-600">{draft.summary}</p>
          )}
          {draft.featuredImage?.url && (
            <figure className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <SafeMediaImage
                src={draft.featuredImage.url}
                alt={draft.featuredImage.altText || draft.title}
                className="max-h-56 w-full object-cover"
                fallbackClassName="flex h-40 w-full flex-col items-center justify-center gap-1.5 bg-slate-50 text-slate-400"
                fallbackLabel="Featured image unavailable"
              />
              {draft.featuredImage.caption && (
                <figcaption className="px-3 py-2 text-[11px] text-slate-500">
                  {draft.featuredImage.caption}
                </figcaption>
              )}
            </figure>
          )}
          <div className="space-y-3 text-sm leading-relaxed whitespace-pre-line text-slate-700">
            {draft.content || "No article body content drafted yet."}
          </div>
          {draft.sourceInfo?.attribution && (
            <p
              dir="ltr"
              className="border-t border-slate-200 pt-3 text-xs text-slate-500"
            >
              Attribution: {draft.sourceInfo.attribution}
              {draft.sourceInfo.url ? ` (${draft.sourceInfo.url})` : ""}
            </p>
          )}
        </article>
      ) : (
        <div className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="editor-headline"
              className="block text-xs font-semibold text-slate-700"
            >
              Article Headline *
            </label>
            <input
              id="editor-headline"
              type="text"
              dir={activeLangMeta.direction}
              value={draft.title || ""}
              onChange={(e) => updateField("title", e.target.value)}
              placeholder="Enter or generate headline..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-[#0B132B] focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Newspaper
              </label>
              <select
                value={draft.newspaperId || ""}
                onChange={(e) => {
                  updateField("newspaperId", e.target.value);
                  updateField("categoryId", "");
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-[#0B132B]"
              >
                <option value="">Organization-wide</option>
                {newspapers.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Category
              </label>
              <select
                value={draft.categoryId || ""}
                onChange={(e) => {
                  const nextCatId = e.target.value;
                  const cat = categories.find((c) => c.id === nextCatId);
                  onChangeDraft((prev) => ({
                    ...prev,
                    categoryId: nextCatId,
                    section: cat ? cat.name : prev.section,
                  }));
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-[#0B132B]"
              >
                <option value="">{draft.section || "General"}</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Language
              </label>
              <select
                value={draft.language || "English"}
                onChange={(e) => {
                  const selected = resolveLanguageMetadata(
                    e.target.value,
                    languageOptions
                  );
                  onChangeDraft((prev) => ({
                    ...prev,
                    language: selected.name || e.target.value,
                    languageCode: selected.code || "",
                  }));
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-[#0B132B]"
              >
                {languageOptions.map((lang) => (
                  <option key={lang.code || lang.name} value={lang.name}>
                    {languageLabel(lang) || lang.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Summary / Deck
            </label>
            <textarea
              rows={2}
              dir={activeLangMeta.direction}
              value={draft.summary || ""}
              onChange={(e) => updateField("summary", e.target.value)}
              placeholder="Concise editorial summary..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0B132B]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Full Article Body
            </label>
            <textarea
              rows={8}
              dir={activeLangMeta.direction}
              value={draft.content || ""}
              onChange={(e) => updateField("content", e.target.value)}
              placeholder="Article paragraphs..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs leading-relaxed text-[#0B132B]"
            />
          </div>

          {/* Source & SEO Accordion-style Details */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs sm:grid-cols-2">
            <div>
              <label className="block font-semibold text-slate-700">
                Source Attribution
              </label>
              <input
                type="text"
                value={draft.sourceInfo?.attribution || ""}
                onChange={(e) =>
                  onChangeDraft((prev) => ({
                    ...prev,
                    sourceInfo: {
                      ...(prev.sourceInfo || {}),
                      attribution: e.target.value,
                    },
                  }))
                }
                placeholder="e.g. Official Press Release / Bureau Notes"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700">
                Source URL
              </label>
              <input
                type="url"
                value={draft.sourceInfo?.url || ""}
                onChange={(e) =>
                  onChangeDraft((prev) => ({
                    ...prev,
                    sourceInfo: { ...(prev.sourceInfo || {}), url: e.target.value },
                  }))
                }
                placeholder="https://..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700">
                SEO Title
              </label>
              <input
                type="text"
                value={draft.seoMetadata?.seoTitle || ""}
                onChange={(e) => updateSeo("seoTitle", e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700">
                Focus Keyword
              </label>
              <input
                type="text"
                value={draft.seoMetadata?.focusKeyword || ""}
                onChange={(e) => updateSeo("focusKeyword", e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700">
                SEO Meta Description
              </label>
              <input
                type="text"
                value={draft.seoMetadata?.metaDescription || ""}
                onChange={(e) => updateSeo("metaDescription", e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          {/* Image Upload & AI Image Guidance */}
          <div className="rounded-xl border border-slate-200 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#0B132B]">
                Featured Image & Caption (Licensed / Uploaded Media)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={imgLoading}
                  onClick={handleImageSuggest}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B132B] hover:bg-slate-50"
                >
                  {imgLoading ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3 text-blue-700" />
                  )}
                  <span>AI Image Ideas</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMediaPickerOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100"
                >
                  <ImagePlus className="h-3 w-3" />
                  <span>Media Library</span>
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-[#0B132B] hover:bg-slate-200">
                  {uploadingImage ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Upload className="h-3 w-3" />
                  )}
                  <span>Upload Image</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleImageUpload}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            {draft.featuredImage?.url && (
              <div className="mt-2 space-y-2">
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                  <SafeMediaImage
                    src={draft.featuredImage.url}
                    alt={draft.featuredImage.altText || draft.title || "Featured image"}
                    className="max-h-36 w-full object-cover"
                    fallbackClassName="flex h-24 w-full flex-col items-center justify-center gap-1 bg-slate-50 text-slate-400"
                    fallbackLabel="Featured image unavailable"
                  />
                </div>
                <div className="flex items-center gap-2 text-[11px] text-emerald-700">
                  <ImagePlus className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{draft.featuredImage.url}</span>
                </div>
              </div>
            )}

            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={draft.featuredImage?.caption || ""}
                onChange={(e) =>
                  onChangeDraft((prev) => ({
                    ...prev,
                    featuredImage: {
                      ...(prev.featuredImage || {}),
                      caption: e.target.value,
                    },
                  }))
                }
                placeholder="Editorial caption with photo credit..."
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                value={draft.featuredImage?.altText || ""}
                onChange={(e) =>
                  onChangeDraft((prev) => ({
                    ...prev,
                    featuredImage: {
                      ...(prev.featuredImage || {}),
                      altText: e.target.value,
                    },
                  }))
                }
                placeholder="Accessible alt text..."
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>

            {imgSuggestions && (
              <div className="mt-3 space-y-1.5 rounded-lg border border-blue-100 bg-blue-50/50 p-3 text-[11px]">
                <p className="font-semibold text-[#0B132B]">
                  Keywords:{" "}
                  <span className="font-normal text-slate-700">
                    {(imgSuggestions.searchKeywords || []).join(", ")}
                  </span>
                </p>
                {imgSuggestions.suggestedDescriptions?.length > 0 && (
                  <p className="text-slate-700">
                    <strong>Visual Brief:</strong>{" "}
                    {imgSuggestions.suggestedDescriptions[0]}
                  </p>
                )}
                <p className="text-slate-700">
                  <strong>Alt Text Idea:</strong>{" "}
                  {imgSuggestions.suggestedAltText}
                </p>
                {imgSuggestions.licensingReminder && (
                  <p className="text-amber-800">
                    {imgSuggestions.licensingReminder}
                  </p>
                )}
                {imgSuggestions.suggestedCaptions?.[0] && (
                  <button
                    type="button"
                    onClick={() =>
                      onChangeDraft((prev) => ({
                        ...prev,
                        featuredImage: {
                          ...(prev.featuredImage || {}),
                          caption: imgSuggestions.suggestedCaptions[0],
                          altText: imgSuggestions.suggestedAltText || "",
                        },
                      }))
                    }
                    className="font-semibold text-blue-700 hover:underline"
                  >
                    Apply suggested caption & alt text
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Duplicate Check & Stored Translations Badge */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs">
            <button
              type="button"
              disabled={dupChecking}
              onClick={handleDuplicateCheck}
              className="inline-flex items-center gap-1.5 font-semibold text-[#0B132B] hover:text-blue-700"
            >
              {dupChecking ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <SearchCheck className="h-3.5 w-3.5 text-blue-700" />
              )}
              <span>Check Organization Duplicates</span>
            </button>

            <span className="text-[11px] text-slate-500">
              Translations attached: {(draft.translations || []).length}
            </span>
          </div>

          {dupReport && (
            <div
              className={`rounded-xl border p-3 text-xs ${
                dupReport.hasPotentialDuplicates
                  ? "border-amber-200 bg-amber-50/60"
                  : "border-emerald-200 bg-emerald-50/60"
              }`}
            >
              {dupReport.hasPotentialDuplicates ? (
                <div className="space-y-2">
                  <p className="flex items-center gap-1.5 font-semibold text-amber-900">
                    <AlertTriangle className="h-4 w-4" />
                    <span>
                      {dupReport.duplicates.length} possible duplicate(s) found across{" "}
                      {dupReport.checkedCount} articles
                    </span>
                  </p>
                  {dupReport.duplicates.slice(0, 3).map((d) => (
                    <div
                      key={d.articleId}
                      className="rounded-lg border border-amber-200 bg-white p-2 text-[11px]"
                    >
                      <p className="font-semibold text-[#0B132B]">
                        {d.title} ({d.similarityScore}% match · {d.status})
                      </p>
                      <p className="text-slate-500">
                        {d.matchReasons.join(" · ")}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="font-medium text-emerald-800">
                  No strong duplicates detected across {dupReport.checkedCount}{" "}
                  organization articles.
                </p>
              )}
            </div>
          )}

          {/* Save & Submit Actions */}
          <div className="flex flex-wrap justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave("Draft")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0B132B] hover:bg-slate-50 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              <span>
                {saving
                  ? "Saving..."
                  : draft.savedArticleId
                    ? "Save Changes"
                    : "Save Draft"}
              </span>
            </button>
            {(!draft.savedArticleId ||
              ["Draft", "Changes Requested"].includes(draft.savedStatus)) && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave("Submitted")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132043] disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5 text-blue-400" />
                <span>Submit for Editorial Review</span>
              </button>
            )}
          </div>
        </div>
      )}

      {mediaPickerOpen && (
        <MediaAssetPicker
          onSelect={handleMediaSelect}
          onClose={() => setMediaPickerOpen(false)}
        />
      )}
    </aside>
  );
};

export default AiArticleEditorPanel;
