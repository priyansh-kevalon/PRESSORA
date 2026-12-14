import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  History,
  Languages,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import {
  categorizeAiNews,
  correctAiGrammar,
  fetchAiHistory,
  fetchAiHistoryById,
  fetchAiUsageAnalytics,
  generateAiHeadlines,
  generateAiNews,
  optimizeAiSeo,
  rewriteAiArticle,
  summarizeAiNews,
  translateAiArticle,
  updateAiArticle,
} from "../../services/aiService.js";
import { fetchLanguages } from "../../services/metaService.js";
import { hasRolePermission, PERMISSIONS } from "../../utils/permissions.js";
import {
  FALLBACK_LANGUAGES,
  buildDynamicLanguageOptions,
  buildTranslationPatchPayload,
  filterLanguageOptions,
  languageLabel,
  resolveLanguageMetadata,
} from "../../utils/bharatMeta.js";

const LENGTH_OPTIONS = ["Short", "Medium", "Long"];
const TONE_OPTIONS = ["Professional", "Neutral", "Informative", "Formal"];

const ErrorAlert = ({ error }) =>
  error ? (
    <div
      role="alert"
      className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
    >
      {error}
    </div>
  ) : null;

export const AiNewsGeneratorPanel = ({
  draft,
  categories = [],
  onApplyGenerated,
  onHistoryRecorded,
}) => {
  const [topic, setTopic] = useState("");
  const [sourceContent, setSourceContent] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [articleLength, setArticleLength] = useState("Medium");
  const [writingTone, setWritingTone] = useState("Professional");
  const [targetAudience, setTargetAudience] = useState("General news readers");
  const [additionalInstructions, setAdditionalInstructions] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const handleGenerate = async (e) => {
    e?.preventDefault();
    if (topic.trim().length < 3) {
      setError("Please enter a news topic (at least 3 characters).");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await generateAiNews({
        topic: topic.trim(),
        sourceContent,
        sourceUrl: sourceUrl.trim(),
        newspaperId: draft.newspaperId || "",
        categoryId: draft.categoryId || "",
        language: draft.language || "English",
        articleLength,
        writingTone,
        targetAudience: targetAudience.trim(),
        additionalInstructions: additionalInstructions.trim(),
      });
      const data = res?.data?.generated;
      const meta = res?.data?.meta;
      setResult({ data, meta });
      onHistoryRecorded?.();
    } catch (err) {
      setError(err.message || "Unable to generate AI news draft.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleGenerate} className="space-y-4">
        <ErrorAlert error={error} />

        <div>
          <label
            htmlFor="ai-topic"
            className="block text-xs font-semibold text-slate-700"
          >
            News Topic / Story Angle *
          </label>
          <input
            id="ai-topic"
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. Municipal council approves urban transit electrification budget"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0B132B]"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="ai-source-url"
              className="block text-xs font-semibold text-slate-700"
            >
              Source URL (Optional, SSRF-protected)
            </label>
            <input
              id="ai-source-url"
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://press-office.example/release"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0B132B]"
            />
          </div>

          <div>
            <label
              htmlFor="ai-audience"
              className="block text-xs font-semibold text-slate-700"
            >
              Target Audience
            </label>
            <input
              id="ai-audience"
              type="text"
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0B132B]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="ai-source-content"
            className="block text-xs font-semibold text-slate-700"
          >
            Supplied Source Material & Verified Reporter Notes
          </label>
          <textarea
            id="ai-source-content"
            rows={5}
            value={sourceContent}
            onChange={(e) => setSourceContent(e.target.value)}
            placeholder="Paste verified facts, official press release excerpts, dates, quotes, and numbers..."
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0B132B]"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Article Length
            </label>
            <select
              value={articleLength}
              onChange={(e) => setArticleLength(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              {LENGTH_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Writing Tone
            </label>
            <select
              value={writingTone}
              onChange={(e) => setWritingTone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              {TONE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Extra Instructions
            </label>
            <input
              type="text"
              value={additionalInstructions}
              onChange={(e) => setAdditionalInstructions(e.target.value)}
              placeholder="Inverted pyramid lead..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#132043] disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4 text-blue-400" />
            )}
            <span>
              {loading ? "Generating Article..." : "Generate Grounded News Draft"}
            </span>
          </button>

          {result && (
            <button
              type="button"
              disabled={loading}
              onClick={handleGenerate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0B132B] hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Regenerate</span>
            </button>
          )}
        </div>
      </form>

      {result?.data && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
              <ShieldAlert className="h-3.5 w-3.5" />
              AI-Generated Draft · Human Verification Required
            </span>
            <button
              type="button"
              onClick={() => {
                const matchedCat = categories.find(
                  (c) =>
                    c.name.toLowerCase() ===
                    (result.data.suggestedCategory || "").toLowerCase()
                );
                onApplyGenerated({
                  title: result.data.headline,
                  summary: result.data.summary,
                  content: result.data.content,
                  section: matchedCat
                    ? matchedCat.name
                    : result.data.suggestedCategory || draft.section,
                  categoryId: matchedCat ? matchedCat.id : draft.categoryId,
                  sourceInfo: {
                    url: result.meta?.resolvedSourceUrl || sourceUrl,
                    attribution: result.data.sourceAttribution || "",
                  },
                  seoMetadata: {
                    seoTitle: result.data.seoTitle || "",
                    metaDescription: result.data.seoDescription || "",
                    focusKeyword: result.data.suggestedKeywords?.[0] || "",
                    secondaryKeywords: result.data.suggestedKeywords || [],
                    suggestedSlug: "",
                  },
                  aiMetadata: {
                    isAiGenerated: true,
                    requiresHumanVerification: true,
                    provider: result.meta?.provider || "",
                    model: result.meta?.model || "",
                    historyId: result.meta?.historyId || null,
                    writingTone,
                    missingInformation: result.data.missingInformation || [],
                    unverifiedClaims: result.data.unverifiedClaims || [],
                  },
                });
              }}
              className="rounded-lg bg-blue-700 px-3.5 py-1.5 font-semibold text-white hover:bg-blue-800"
            >
              Send to Article Editor
            </button>
          </div>

          <div>
            <h3 className="font-serif text-lg font-bold text-[#0B132B]">
              {result.data.headline}
            </h3>
            <p className="mt-1 text-slate-600">{result.data.summary}</p>
            <p className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2.5 leading-relaxed whitespace-pre-line text-slate-700">
              {result.data.content}
            </p>
          </div>

          {result.data.alternativeHeadlines?.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <p className="font-semibold text-[#0B132B]">
                Alternative Headlines (click to adopt):
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {result.data.alternativeHeadlines.map((alt) => (
                  <button
                    key={alt}
                    type="button"
                    onClick={() =>
                      setResult((prev) => ({
                        ...prev,
                        data: { ...prev.data, headline: alt },
                      }))
                    }
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-left text-[11px] text-slate-700 hover:border-blue-300 hover:text-blue-700"
                  >
                    {alt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {result.data.sourceAttribution && (
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <p className="font-semibold text-slate-900">
                Source Attribution:
              </p>
              <p className="mt-1 text-slate-700">
                {result.data.sourceAttribution}
              </p>
            </div>
          )}

          {result.data.suppliedFacts?.length > 0 && (
            <div className="rounded-lg border border-emerald-200 bg-white p-3">
              <p className="font-semibold text-emerald-900">
                Supplied Source Facts Used:
              </p>
              <ul className="mt-1 list-disc pl-4 text-emerald-800">
                {result.data.suppliedFacts.map((fact) => (
                  <li key={fact}>{fact}</li>
                ))}
              </ul>
            </div>
          )}

          {result.data.missingInformation?.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-white p-3">
              <p className="font-semibold text-amber-900">
                Missing Information Flagged by AI (Verify Before Publication):
              </p>
              <ul className="mt-1 list-disc pl-4 text-amber-800">
                {result.data.missingInformation.map((gap) => (
                  <li key={gap}>{gap}</li>
                ))}
              </ul>
            </div>
          )}

          {result.data.unverifiedClaims?.length > 0 && (
            <div className="rounded-lg border border-rose-200 bg-white p-3">
              <p className="font-semibold text-rose-900">
                Unverified Claims Requiring Editorial Fact-Check:
              </p>
              <ul className="mt-1 list-disc pl-4 text-rose-800">
                {result.data.unverifiedClaims.map((claim) => (
                  <li key={claim}>{claim}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const HeadlineGeneratorPanel = ({ draft, onSelectHeadline, onHistoryRecorded }) => {
  const [content, setContent] = useState(draft.content || "");
  const [headlineStyle, setHeadlineStyle] = useState("Newspaper Front-Page");
  const [targetAudience, setTargetAudience] = useState("General readership");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [headlines, setHeadlines] = useState(null);
  const [copied, setCopied] = useState("");

  useEffect(() => {
    if (!content && draft.content) setContent(draft.content);
  }, [draft.content, content]);

  const handleRun = async () => {
    if (content.trim().length < 20) {
      setError("Provide at least 20 characters of article content.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await generateAiHeadlines({
        content,
        language: draft.language || "English",
        headlineStyle,
        targetAudience,
      });
      setHeadlines(res?.data?.headlines || null);
      onHistoryRecorded?.();
    } catch (err) {
      setError(err.message || "Failed to generate headlines.");
    } finally {
      setLoading(false);
    }
  };

  const renderGroup = (title, items = []) =>
    items.length > 0 && (
      <div className="space-y-2">
        <p className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
          {title}
        </p>
        {items.map((item) => (
          <div
            key={`${title}-${item}`}
            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5 text-xs"
          >
            <span className="font-medium text-[#0B132B]">{item}</span>
            <div className="flex shrink-0 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(item);
                  setCopied(item);
                }}
                className="rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-50"
              >
                <Copy className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => onSelectHeadline(item)}
                className="rounded bg-[#0B132B] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#132043]"
              >
                Use Headline
              </button>
            </div>
          </div>
        ))}
      </div>
    );

  return (
    <div className="space-y-4">
      <ErrorAlert error={error} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Headline Style
          </label>
          <input
            type="text"
            value={headlineStyle}
            onChange={(e) => setHeadlineStyle(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Target Audience
          </label>
          <input
            type="text"
            value={targetAudience}
            onChange={(e) => setTargetAudience(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700">
          Article Content
        </label>
        <textarea
          rows={5}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Paste article copy or pull from editor..."
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
        />
      </div>

      <button
        type="button"
        disabled={loading}
        onClick={handleRun}
        className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132043] disabled:opacity-60"
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Sparkles className="h-3.5 w-3.5 text-blue-400" />
        )}
        <span>{headlines ? "Regenerate Headlines" : "Generate Headlines"}</span>
      </button>

      {copied && (
        <p className="text-[11px] font-medium text-emerald-700">
          Copied headline to clipboard.
        </p>
      )}

      {headlines && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          {renderGroup("5 Alternative Headlines", headlines.alternativeHeadlines)}
          {renderGroup("Short Punchy Headlines", headlines.shortHeadlines)}
          {renderGroup("SEO-Friendly Headlines", headlines.seoHeadlines)}
          {renderGroup("Professional Newspaper Headlines", headlines.newspaperHeadlines)}
        </div>
      )}
    </div>
  );
};

export const NewsSummarizerPanel = ({ draft, onApplySummary, onHistoryRecorded }) => {
  const [content, setContent] = useState(draft.content || "");
  const [summaryLength, setSummaryLength] = useState("Medium");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [summaryData, setSummaryData] = useState(null);

  const handleRun = async () => {
    if (content.trim().length < 20) {
      setError("Provide at least 20 characters of article content.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await summarizeAiNews({
        content,
        targetLanguage: draft.language || "English",
        summaryLength,
      });
      setSummaryData(res?.data?.summary || null);
      onHistoryRecorded?.();
    } catch (err) {
      setError(err.message || "Failed to summarize content.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <ErrorAlert error={error} />
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Summary Depth
          </label>
          <select
            value={summaryLength}
            onChange={(e) => setSummaryLength(e.target.value)}
            className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="Short">Short</option>
            <option value="Medium">Medium</option>
            <option value="Detailed">Detailed</option>
          </select>
        </div>
        <button
          type="button"
          onClick={() => setContent(draft.content || "")}
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Load from Article Editor
        </button>
      </div>

      <textarea
        rows={5}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Paste article body to extract grounded summaries and facts..."
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
      />

      <button
        type="button"
        disabled={loading}
        onClick={handleRun}
        className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white"
      >
        {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        <span>Summarize Article</span>
      </button>

      {summaryData && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
          <div className="flex justify-between gap-2">
            <span className="font-bold text-[#0B132B]">One-Line Summary</span>
            <button
              type="button"
              onClick={() => onApplySummary(summaryData.shortSummary)}
              className="font-semibold text-blue-700 hover:underline"
            >
              Use Short Summary in Editor
            </button>
          </div>
          <p className="text-slate-700">{summaryData.oneLineSummary}</p>
          <div>
            <p className="font-bold text-[#0B132B]">Short Summary</p>
            <p className="mt-0.5 text-slate-700">{summaryData.shortSummary}</p>
          </div>
          <div>
            <p className="font-bold text-[#0B132B]">Detailed Summary</p>
            <p className="mt-0.5 text-slate-700">{summaryData.detailedSummary}</p>
          </div>
          {summaryData.keyPoints?.length > 0 && (
            <div>
              <p className="font-bold text-[#0B132B]">Key Points</p>
              <ul className="mt-1 list-disc pl-4 text-slate-700">
                {summaryData.keyPoints.map((pt) => (
                  <li key={pt}>{pt}</li>
                ))}
              </ul>
            </div>
          )}
          {summaryData.importantFacts?.length > 0 && (
            <div>
              <p className="font-bold text-[#0B132B]">Verified Source Facts</p>
              <ul className="mt-1 list-disc pl-4 text-slate-700">
                {summaryData.importantFacts.map((ft) => (
                  <li key={ft}>{ft}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const ArticleRewriterPanel = ({ draft, onApplyRewrite, onHistoryRecorded }) => {
  const [title, setTitle] = useState(draft.title || "");
  const [content, setContent] = useState(draft.content || "");
  const [writingTone, setWritingTone] = useState("Professional");
  const [instructions, setInstructions] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [rewrite, setRewrite] = useState(null);

  const handleRun = async () => {
    if (content.trim().length < 20) {
      setError("Provide at least 20 characters of content to rewrite.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await rewriteAiArticle({
        title,
        content,
        language: draft.language || "English",
        writingTone,
        instructions,
      });
      setRewrite(res?.data?.rewrite || null);
      onHistoryRecorded?.();
    } catch (err) {
      setError(err.message || "Failed to rewrite article.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <ErrorAlert error={error} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Tone
          </label>
          <select
            value={writingTone}
            onChange={(e) => setWritingTone(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            {TONE_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700">
            Rewrite Instructions
          </label>
          <input
            type="text"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Simplify complex sentences, preserve quotes and dates..."
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setTitle(draft.title || "");
            setContent(draft.content || "");
          }}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700"
        >
          Sync from Article Editor
        </button>
      </div>

      <textarea
        rows={5}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Paste original story copy..."
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
      />

      <button
        type="button"
        disabled={loading}
        onClick={handleRun}
        className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white"
      >
        {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        <span>Rewrite Professionally</span>
      </button>

      {rewrite && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
              <p className="font-bold text-slate-500 uppercase">
                Original Article
              </p>
              <p className="mt-2 whitespace-pre-line text-slate-700">{content}</p>
            </div>
            <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 text-xs">
              <div className="flex items-center justify-between">
                <p className="font-bold text-blue-900 uppercase">
                  Rewritten Article
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onApplyRewrite({
                      title: rewrite.rewrittenTitle || title,
                      content: rewrite.rewrittenContent,
                    })
                  }
                  className="rounded bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white"
                >
                  Apply to Editor
                </button>
              </div>
              <p className="mt-2 whitespace-pre-line text-[#0B132B]">
                {rewrite.rewrittenContent}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const GrammarCorrectionPanel = ({
  draft,
  onApplyCorrected,
  onHistoryRecorded,
}) => {
  const [text, setText] = useState(draft.content || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [correction, setCorrection] = useState(null);
  const [decisions, setDecisions] = useState({});

  const handleRun = async () => {
    if (text.trim().length < 10) {
      setError("Provide at least 10 characters of text to check.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await correctAiGrammar({
        text,
        language: draft.language || "English",
      });
      const data = res?.data?.correction;
      setCorrection(data);
      const initial = {};
      (data?.changes || []).forEach((c) => {
        initial[c.id] = "accepted";
      });
      setDecisions(initial);
      onHistoryRecorded?.();
    } catch (err) {
      setError(err.message || "Grammar check failed.");
    } finally {
      setLoading(false);
    }
  };

  const buildMergedText = () => {
    if (!correction) return text;
    const allAccepted = (correction.changes || []).every(
      (c) => decisions[c.id] === "accepted"
    );
    if (allAccepted) return correction.correctedText;

    let merged = text;
    for (const c of correction.changes || []) {
      if (decisions[c.id] === "accepted" && c.original && c.corrected) {
        merged = merged.replace(c.original, c.corrected);
      }
    }
    return merged;
  };

  return (
    <div className="space-y-4">
      <ErrorAlert error={error} />
      <div className="flex justify-between">
        <label className="text-xs font-semibold text-slate-700">
          Copy Desk Proofing Input
        </label>
        <button
          type="button"
          onClick={() => setText(draft.content || "")}
          className="text-xs font-semibold text-blue-700 hover:underline"
        >
          Load from Article Editor
        </button>
      </div>
      <textarea
        rows={5}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Paste copy for grammar, spelling, and punctuation correction..."
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
      />
      <button
        type="button"
        disabled={loading}
        onClick={handleRun}
        className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white"
      >
        {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        <span>Check Grammar & Spelling</span>
      </button>

      {correction && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="font-bold text-slate-500 uppercase">Original Text</p>
              <p className="mt-2 whitespace-pre-line text-slate-700">{text}</p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
              <div className="flex items-center justify-between">
                <p className="font-bold text-emerald-900 uppercase">
                  Corrected Text
                </p>
                <button
                  type="button"
                  onClick={() => onApplyCorrected(buildMergedText())}
                  className="rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white"
                >
                  Apply Accepted Changes
                </button>
              </div>
              <p className="mt-2 whitespace-pre-line text-[#0B132B]">
                {buildMergedText()}
              </p>
            </div>
          </div>

          {correction.changes?.length > 0 && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
              <p className="font-bold text-[#0B132B]">
                Important Changes ({correction.changes.length})
              </p>
              {correction.changes.map((chg) => {
                const state = decisions[chg.id] || "accepted";
                return (
                  <div
                    key={chg.id}
                    className="flex flex-col justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2.5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                        {chg.category}
                      </span>
                      <p className="mt-1">
                        <span className="text-rose-700 line-through">
                          {chg.original}
                        </span>{" "}
                        →{" "}
                        <span className="font-semibold text-emerald-700">
                          {chg.corrected}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500">{chg.reason}</p>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setDecisions((p) => ({ ...p, [chg.id]: "accepted" }))
                        }
                        className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold ${
                          state === "accepted"
                            ? "bg-emerald-700 text-white"
                            : "border border-slate-300 bg-white text-slate-600"
                        }`}
                      >
                        <Check className="h-3 w-3" />
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDecisions((p) => ({ ...p, [chg.id]: "rejected" }))
                        }
                        className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold ${
                          state === "rejected"
                            ? "bg-rose-700 text-white"
                            : "border border-slate-300 bg-white text-slate-600"
                        }`}
                      >
                        <X className="h-3 w-3" />
                        Reject
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const SeoOptimizerPanel = ({
  draft,
  role,
  onApplySeo,
  onHistoryRecorded,
}) => {
  const canOptimize = hasRolePermission(role, PERMISSIONS.AI_SEO_OPTIMIZE);
  const [targetKeyword, setTargetKeyword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [seo, setSeo] = useState(null);

  if (!canOptimize) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-xs text-amber-950">
        <p className="font-bold">Editor or Admin Access Required</p>
        <p className="mt-1">
          SEO optimization tools are restricted to Editors and Admins under organization RBAC policies. Submit your draft for editorial review when ready.
        </p>
      </div>
    );
  }

  const handleRun = async () => {
    if (!draft.title?.trim() || (draft.content || "").trim().length < 20) {
      setError(
        "Enter a headline and at least 20 characters of article content in the Editor."
      );
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await optimizeAiSeo({
        title: draft.title.trim(),
        summary: draft.summary || "",
        content: draft.content,
        language: draft.language || "English",
        targetKeyword,
      });
      setSeo(res?.data?.seo || null);
      onHistoryRecorded?.();
    } catch (err) {
      setError(err.message || "Failed to analyze SEO.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <ErrorAlert error={error} />
      <p className="text-slate-600">
        Optimizes the active headline and story inside the Article Editor.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={targetKeyword}
          onChange={(e) => setTargetKeyword(e.target.value)}
          placeholder="Optional target keyword (e.g. urban transit electrification)"
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2"
        />
        <button
          type="button"
          disabled={loading}
          onClick={handleRun}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2 font-semibold text-white"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <TrendingUp className="h-3.5 w-3.5 text-blue-400" />
          )}
          <span>Run SEO Analysis</span>
        </button>
      </div>

      {seo && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold text-slate-500 uppercase">
                Editorial Metadata Score
              </p>
              <p className="font-serif text-2xl font-bold text-[#0B132B]">
                {seo.scoring?.totalScore ?? 0} / 100
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onApplySeo({
                  seoTitle: seo.seoTitle,
                  metaDescription: seo.metaDescription,
                  focusKeyword: seo.focusKeyword,
                  secondaryKeywords: seo.secondaryKeywords || [],
                  suggestedSlug: seo.suggestedSlug || "",
                })
              }
              className="rounded-lg bg-blue-700 px-3.5 py-1.5 font-semibold text-white"
            >
              Apply SEO Metadata to Editor
            </button>
          </div>

          <p className="text-[11px] text-slate-500">{seo.scoring?.disclaimer}</p>

          <div className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-3">
            <p>
              <strong>SEO Title:</strong> {seo.seoTitle}
            </p>
            <p>
              <strong>Meta Description:</strong> {seo.metaDescription}
            </p>
            <p>
              <strong>Focus Keyword:</strong> {seo.focusKeyword}
            </p>
            <p>
              <strong>Slug:</strong>{" "}
              <span className="font-mono">/{seo.suggestedSlug}</span>
            </p>
          </div>

          {seo.scoring?.criteria?.length > 0 && (
            <div className="space-y-1">
              {seo.scoring.criteria.map((c) => (
                <div
                  key={c.label}
                  className="flex justify-between rounded bg-white px-3 py-1.5"
                >
                  <span>{c.label}</span>
                  <span className="font-mono font-semibold text-[#0B132B]">
                    {c.points}/{c.maxPoints}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const NewsCategorizationPanel = ({
  draft,
  onApplyCategory,
  onHistoryRecorded,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [catData, setCatData] = useState(null);

  const handleRun = async () => {
    if ((draft.content || "").trim().length < 20) {
      setError("Draft at least 20 characters of content in the Article Editor first.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await categorizeAiNews({
        newspaperId: draft.newspaperId || "",
        title: draft.title || "",
        content: draft.content,
        language: draft.language || "English",
      });
      setCatData(res?.data?.categorization || null);
      onHistoryRecorded?.();
    } catch (err) {
      setError(err.message || "Categorization failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <ErrorAlert error={error} />
      <p className="text-slate-600">
        Suggests categories using the active Newspaper&apos;s category taxonomy in MongoDB.
      </p>
      <button
        type="button"
        disabled={loading}
        onClick={handleRun}
        className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2 font-semibold text-white"
      >
        {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        <span>Suggest Category & Tags</span>
      </button>

      {catData && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-500">Suggested Category</p>
              <p className="font-serif text-lg font-bold text-[#0B132B]">
                {catData.mainCategory}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onApplyCategory({
                  categoryId: catData.matchedCategoryId || "",
                  section: catData.mainCategory,
                })
              }
              className="rounded-lg bg-blue-700 px-3.5 py-1.5 font-semibold text-white"
            >
              Confirm Category
            </button>
          </div>
          <p>
            <strong>Topic:</strong> {catData.newsTopic} ·{" "}
            <strong>Geography:</strong> {catData.geographicRelevance}
          </p>
          <p>
            <strong>Tags:</strong> {(catData.relevantTags || []).join(", ")}
          </p>
        </div>
      )}
    </div>
  );
};

export const TranslationStudioPanel = ({
  draft,
  languages: languagesProp = [],
  onAttachTranslation,
  onHistoryRecorded,
}) => {
  const [loadedLanguages, setLoadedLanguages] = useState([]);
  const [languageSearch, setLanguageSearch] = useState("");
  const [sourceLanguage, setSourceLanguage] = useState(() =>
    resolveLanguageMetadata(draft.language || "English", languagesProp).name
  );
  const [targetLanguage, setTargetLanguage] = useState("Gujarati");

  useEffect(() => {
    if (Array.isArray(languagesProp) && languagesProp.length > 0) {
      return;
    }
    let active = true;
    fetchLanguages()
      .then((res) => {
        const list = res?.data?.languages;
        if (active && Array.isArray(list) && list.length > 0) {
          setLoadedLanguages(list);
        }
      })
      .catch(() => {
        if (active) setLoadedLanguages([]);
      });
    return () => {
      active = false;
    };
  }, [languagesProp]);

  const rawLanguageCatalog =
    Array.isArray(languagesProp) && languagesProp.length > 0
      ? languagesProp
      : loadedLanguages;

  const languageOptions = useMemo(
    () =>
      buildDynamicLanguageOptions(rawLanguageCatalog, FALLBACK_LANGUAGES, {
        includeLegacy: [draft.language, sourceLanguage, targetLanguage],
      }),
    [rawLanguageCatalog, draft.language, sourceLanguage, targetLanguage]
  );

  const filteredLanguageOptions = useMemo(
    () =>
      filterLanguageOptions(languageOptions, languageSearch, [
        sourceLanguage,
        targetLanguage,
      ]),
    [languageOptions, languageSearch, sourceLanguage, targetLanguage]
  );

  useEffect(() => {
    if (draft.language) {
      setSourceLanguage(
        resolveLanguageMetadata(draft.language, languageOptions).name
      );
    }
  }, [draft.language, languageOptions]);

  const sourceMeta = useMemo(
    () => resolveLanguageMetadata(sourceLanguage, languageOptions),
    [sourceLanguage, languageOptions]
  );
  const targetMeta = useMemo(
    () => resolveLanguageMetadata(targetLanguage, languageOptions),
    [targetLanguage, languageOptions]
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [translated, setTranslated] = useState(null);

  const handleRun = async () => {
    if (!draft.title?.trim() || !(draft.content || "").trim()) {
      setError(
        "Headline and article content in the Article Editor are required before translating."
      );
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await translateAiArticle({
        headline: draft.title.trim(),
        summary: draft.summary || "",
        content: draft.content,
        seoTitle: draft.seoMetadata?.seoTitle || "",
        seoDescription: draft.seoMetadata?.metaDescription || "",
        sourceLanguage: sourceMeta.name || sourceLanguage,
        targetLanguage: targetMeta.name || targetLanguage,
      });
      setTranslated({
        ...res?.data?.translation,
        provider: res?.data?.meta?.provider || "",
        model: res?.data?.meta?.model || "",
      });
      onHistoryRecorded?.();
    } catch (err) {
      setError(err.message || "Translation failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <ErrorAlert error={error} />

      <div>
        <div className="mb-1 flex items-center justify-between gap-2">
          <label
            htmlFor="translation-language-search"
            className="font-semibold text-slate-700"
          >
            Available Languages ({languageOptions.length})
          </label>
          {languageSearch && (
            <button
              type="button"
              onClick={() => setLanguageSearch("")}
              className="text-[11px] font-medium text-blue-700 hover:underline"
            >
              Clear Filter
            </button>
          )}
        </div>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="translation-language-search"
            type="text"
            value={languageSearch}
            onChange={(e) => setLanguageSearch(e.target.value)}
            placeholder="Filter languages by name, native script, or code (e.g. gu, اردو)..."
            className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="translation-source-language"
            className="block font-semibold text-slate-700"
          >
            Source Language
          </label>
          <select
            id="translation-source-language"
            value={sourceLanguage}
            onChange={(e) => setSourceLanguage(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
          >
            {filteredLanguageOptions.map((lang) => (
              <option key={lang.code || lang.name} value={lang.name}>
                {languageLabel(lang)}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[10px] text-slate-500">
            {sourceMeta.code ? `${sourceMeta.code.toUpperCase()} · ` : ""}
            {sourceMeta.script || "Standard"} · {sourceMeta.direction.toUpperCase()}
          </p>
        </div>
        <div>
          <label
            htmlFor="translation-target-language"
            className="block font-semibold text-slate-700"
          >
            Target Language
          </label>
          <select
            id="translation-target-language"
            value={targetLanguage}
            onChange={(e) => setTargetLanguage(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
          >
            {filteredLanguageOptions.map((lang) => (
              <option key={lang.code || lang.name} value={lang.name}>
                {languageLabel(lang)}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[10px] text-slate-500">
            {targetMeta.code ? `${targetMeta.code.toUpperCase()} · ` : ""}
            {targetMeta.script || "Standard"} · {targetMeta.direction.toUpperCase()}
          </p>
        </div>
      </div>

      <button
        type="button"
        disabled={loading}
        onClick={handleRun}
        className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2 font-semibold text-white"
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Languages className="h-3.5 w-3.5 text-blue-400" />
        )}
        <span>Translate Article Package</span>
      </button>

      <p className="text-[11px] text-slate-500">
        Translations are stored separately on the article and never overwrite the original text.
      </p>

      {translated && (
        <div
          dir={resolveLanguageMetadata(translated.targetLanguage || targetLanguage, languageOptions).direction}
          className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4"
        >
          <div dir="ltr" className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-[#0B132B]">
              {translated.sourceLanguage} → {translated.targetLanguage} (Draft)
            </span>
            <button
              type="button"
              onClick={async () => {
                if (draft.savedArticleId) {
                  setError("");
                  try {
                    const patchPayload = buildTranslationPatchPayload(
                      translated,
                      draft,
                      languageOptions
                    );
                    const res = await updateAiArticle(
                      draft.savedArticleId,
                      patchPayload
                    );
                    const updatedArticle = res?.data?.article || null;
                    onAttachTranslation(translated, updatedArticle);
                    onHistoryRecorded?.();
                  } catch (err) {
                    setError(
                      err.message || "Unable to persist translation to MongoDB."
                    );
                  }
                } else {
                  onAttachTranslation(translated);
                }
              }}
              className="rounded-lg bg-blue-700 px-3 py-1.5 font-semibold text-white"
            >
              {draft.savedArticleId
                ? "Save Translation to DB"
                : "Save Translation to Article"}
            </button>
          </div>
          <input
            type="text"
            value={translated.headline}
            onChange={(e) =>
              setTranslated((p) => ({ ...p, headline: e.target.value }))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-serif text-sm font-bold"
          />
          <textarea
            rows={2}
            value={translated.summary}
            onChange={(e) =>
              setTranslated((p) => ({ ...p, summary: e.target.value }))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
          />
          <textarea
            rows={5}
            value={translated.content}
            onChange={(e) =>
              setTranslated((p) => ({ ...p, content: e.target.value }))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
          />
        </div>
      )}

      {(draft.translations || []).length > 0 && (
        <div className="space-y-2 pt-2">
          <p className="font-bold text-[#0B132B]">
            Attached Translations ({draft.translations.length})
          </p>
          {draft.translations.map((tr) => {
            const trMeta = resolveLanguageMetadata(tr.language, languageOptions);
            return (
              <div
                key={tr.language}
                dir={trMeta.direction}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[#0B132B]">
                    {languageLabel(trMeta) || tr.language}: {tr.title || tr.headline}
                  </p>
                  <p dir="ltr" className="text-[11px] text-slate-500 capitalize">
                    Status: {tr.status || "draft"}
                  </p>
                </div>
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const AiHistoryPanel = ({ role, refreshTick }) => {
  const isAdmin = hasRolePermission(role, PERMISSIONS.AI_USAGE_VIEW);
  const [scope, setScope] = useState("mine");
  const [history, setHistory] = useState([]);
  const [usageStats, setUsageStats] = useState(null);
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const handleInspect = async (historyId) => {
    setLoadingDetail(true);
    try {
      const res = await fetchAiHistoryById(historyId);
      setSelectedDetail(res?.data?.item || null);
    } catch (err) {
      setError(err.message || "Unable to inspect history record.");
    } finally {
      setLoadingDetail(false);
    }
  };

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const requests = [fetchAiHistory({ scope, limit: 20 })];
      if (isAdmin) {
        requests.push(fetchAiUsageAnalytics());
      }
      const [histRes, usageRes] = await Promise.all(requests);
      setHistory(histRes?.data?.history || []);
      if (usageRes?.data?.usage) {
        setUsageStats(usageRes.data.usage);
      }
    } catch (err) {
      setError(err.message || "Unable to load AI history.");
    } finally {
      setLoading(false);
    }
  }, [scope, isAdmin]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory, refreshTick]);

  return (
    <div className="space-y-4 text-xs">
      <ErrorAlert error={error} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-slate-500" />
          <span className="font-bold text-[#0B132B]">Generation Audit Log</span>
        </div>

        {isAdmin && (
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setScope("mine")}
              className={`rounded-md px-2.5 py-1 font-semibold ${
                scope === "mine" ? "bg-white text-[#0B132B]" : "text-slate-600"
              }`}
            >
              My History
            </button>
            <button
              type="button"
              onClick={() => setScope("organization")}
              className={`rounded-md px-2.5 py-1 font-semibold ${
                scope === "organization"
                  ? "bg-white text-[#0B132B]"
                  : "text-slate-600"
              }`}
            >
              Organization Usage
            </button>
          </div>
        )}
      </div>

      {isAdmin && usageStats && (
        <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div>
            <p className="text-slate-500">Total Runs</p>
            <p className="font-serif text-lg font-bold text-[#0B132B]">
              {usageStats.totalOperations}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Total Tokens</p>
            <p className="font-serif text-lg font-bold text-[#0B132B]">
              {usageStats.totalTokens}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Completed</p>
            <p className="font-serif text-lg font-bold text-emerald-700">
              {usageStats.completedCount}
            </p>
          </div>
        </div>
      )}

      {loadingDetail && (
        <div className="flex items-center gap-2 text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>Loading history record detail...</span>
        </div>
      )}

      {selectedDetail && (
        <div className="space-y-2 rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-mono font-bold text-[#0B132B]">
              {selectedDetail.operationType} · {selectedDetail.durationMs}ms
            </span>
            <button
              type="button"
              onClick={() => setSelectedDetail(null)}
              className="text-[11px] font-semibold text-slate-600 hover:underline"
            >
              Close
            </button>
          </div>
          {selectedDetail.inputReference?.snippet && (
            <p className="text-slate-600">
              <strong>Input:</strong> {selectedDetail.inputReference.snippet}
            </p>
          )}
          {selectedDetail.outputReference?.summary && (
            <p className="text-slate-700">
              <strong>Output:</strong> {selectedDetail.outputReference.summary}
            </p>
          )}
          {selectedDetail.status === "failed" && selectedDetail.errorMessage && (
            <p className="text-rose-700">
              <strong>Error:</strong> {selectedDetail.errorMessage}
            </p>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-6 text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading AI generation history...</span>
        </div>
      ) : history.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-slate-500">
          <AlertCircle className="mx-auto h-6 w-6 text-slate-300" />
          <p className="mt-2 font-medium text-[#0B132B]">
            No AI operations recorded yet
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {history.map((item) => (
            <li
              key={item.id}
              className="rounded-xl border border-slate-200 bg-white p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-blue-800">
                  {item.operationType}
                </span>
                <span className="text-[11px] text-slate-500">
                  {new Date(item.createdAt).toLocaleString()} ·{" "}
                  {item.usage?.totalTokens || 0} tokens
                </span>
              </div>
              <p className="mt-1.5 font-semibold text-[#0B132B]">
                {item.outputReference?.headline ||
                  item.inputReference?.topic ||
                  "AI Desk Assist"}
              </p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <p className="text-[11px] text-slate-500">
                  {item.language}
                  {item.targetLanguage ? ` → ${item.targetLanguage}` : ""} ·{" "}
                  {item.provider || "N/A"} ({item.status})
                </p>
                <button
                  type="button"
                  onClick={() => handleInspect(item.id)}
                  className="text-[11px] font-semibold text-blue-700 hover:underline"
                >
                  Inspect
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
