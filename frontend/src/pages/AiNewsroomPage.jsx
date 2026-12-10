import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  FileEdit,
  FileText,
  Heading,
  History,
  Languages,
  Newspaper,
  SearchCheck,
  Sparkles,
  SpellCheck,
  Tag,
  TrendingUp,
} from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import AiArticleEditorPanel from "../components/dashboard/AiArticleEditorPanel.jsx";
import {
  AiHistoryPanel,
  AiNewsGeneratorPanel,
  ArticleRewriterPanel,
  GrammarCorrectionPanel,
  HeadlineGeneratorPanel,
  NewsCategorizationPanel,
  NewsSummarizerPanel,
  SeoOptimizerPanel,
  TranslationStudioPanel,
} from "../components/dashboard/AiNewsroomPanels.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import { fetchAiArticleById, fetchAiStatus } from "../services/aiService.js";
import { fetchCollectedNewsById } from "../services/newsSourceService.js";
import {
  fetchNewspaperCategories,
  fetchNewspapers,
} from "../services/newspaperService.js";
import { fetchLanguages } from "../services/metaService.js";
import {
  FALLBACK_LANGUAGES,
  buildDynamicLanguageOptions,
  languageLabel,
} from "../utils/bharatMeta.js";

const NAV_SECTIONS = [
  { id: "generator", label: "AI News Generator", icon: Sparkles },
  { id: "headlines", label: "Headline Generator", icon: Heading },
  { id: "summarizer", label: "News Summarizer", icon: FileText },
  { id: "rewriter", label: "Article Rewriter", icon: FileEdit },
  { id: "grammar", label: "Grammar Correction", icon: SpellCheck },
  { id: "seo", label: "SEO Optimizer", icon: TrendingUp },
  { id: "categorize", label: "News Categorization", icon: Tag },
  { id: "translate", label: "Translation Studio", icon: Languages },
  { id: "history", label: "AI Article History", icon: History },
];

const WORKSPACE_LANGUAGES = FALLBACK_LANGUAGES;

const INITIAL_DRAFT = {
  savedArticleId: "",
  savedStatus: "",
  workflowVersion: null,
  title: "",
  summary: "",
  content: "",
  section: "General",
  language: "English",
  languageCode: "en",
  newspaperId: "",
  categoryId: "",
  sourceInfo: { url: "", attribution: "" },
  seoMetadata: {
    seoTitle: "",
    metaDescription: "",
    focusKeyword: "",
    secondaryKeywords: [],
    suggestedSlug: "",
  },
  featuredImage: { url: "", caption: "", altText: "" },
  aiMetadata: {
    isAiGenerated: true,
    requiresHumanVerification: true,
    provider: "",
    model: "",
    historyId: null,
    missingInformation: [],
    unverifiedClaims: [],
  },
  translations: [],
};

const AiNewsroomPage = () => {
  const [searchParams] = useSearchParams();
  const articleIdParam = searchParams.get("articleId") || "";
  const collectedNewsIdParam = searchParams.get("collectedNewsId") || "";
  const { activeOrganization, activeRole } = useOrganization();
  const orgId = activeOrganization?.id || "";

  const [activeTool, setActiveTool] = useState("generator");
  const [aiStatus, setAiStatus] = useState(null);
  const [newspapers, setNewspapers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [languagesMeta, setLanguagesMeta] = useState([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState(INITIAL_DRAFT);
  const [historyTick, setHistoryTick] = useState(0);

  const loadContext = useCallback(async () => {
    if (!orgId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const requests = [
        fetchAiStatus(),
        fetchNewspapers({ limit: 50 }),
        fetchLanguages().catch(() => null),
      ];
      if (articleIdParam) {
        requests.push(fetchAiArticleById(articleIdParam).catch(() => null));
      } else if (collectedNewsIdParam) {
        requests.push(
          fetchCollectedNewsById(collectedNewsIdParam).catch(() => null)
        );
      }
      const [statusRes, npRes, langRes, extraRes] = await Promise.all(requests);
      setAiStatus(statusRes?.data || null);
      setLanguagesMeta(langRes?.data?.languages || []);
      const npList = (npRes?.data?.newspapers || []).filter(
        (n) => n.status !== "Archived"
      );
      setNewspapers(npList);

      const loadedArticle = articleIdParam ? extraRes?.data?.article : null;
      const loadedCollected = !loadedArticle ? extraRes?.data?.item : null;

      if (loadedArticle) {
        setDraft({
          savedArticleId: loadedArticle.id,
          savedStatus: loadedArticle.status,
          workflowVersion: loadedArticle.workflowVersion ?? 0,
          title: loadedArticle.title || "",
          summary: loadedArticle.summary || "",
          content: loadedArticle.content || "",
          section: loadedArticle.section || "General",
          language: loadedArticle.language || "English",
          languageCode: loadedArticle.languageCode || "",
          newspaperId: loadedArticle.newspaper || "",
          categoryId: loadedArticle.category || "",
          sourceInfo: loadedArticle.sourceInfo || { url: "", attribution: "" },
          seoMetadata: loadedArticle.seoMetadata || INITIAL_DRAFT.seoMetadata,
          featuredImage:
            loadedArticle.featuredImage || INITIAL_DRAFT.featuredImage,
          aiMetadata: loadedArticle.aiMetadata || INITIAL_DRAFT.aiMetadata,
          translations: loadedArticle.translations || [],
        });
      } else if (loadedCollected) {
        setDraft({
          ...INITIAL_DRAFT,
          title: loadedCollected.headline || "",
          summary:
            loadedCollected.shortSummary || loadedCollected.excerpt || "",
          content:
            loadedCollected.content ||
            loadedCollected.excerpt ||
            loadedCollected.shortSummary ||
            "",
          section: loadedCollected.category || "General",
          language: loadedCollected.language || "English",
          languageCode: loadedCollected.languageCode || "",
          sourceInfo: {
            url: loadedCollected.originalUrl || "",
            attribution: `Collected from ${
              loadedCollected.source?.name ||
              loadedCollected.sourceNameSnapshot ||
              "External Source"
            }`,
          },
          aiMetadata: {
            ...INITIAL_DRAFT.aiMetadata,
            isAiGenerated: false,
            requiresHumanVerification: true,
          },
        });
      }
    } catch {
      setAiStatus({ configured: false });
    } finally {
      setLoading(false);
    }
  }, [orgId, articleIdParam, collectedNewsIdParam]);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  useEffect(() => {
    if (!draft.newspaperId) {
      setCategories([]);
      return;
    }
    let active = true;
    fetchNewspaperCategories(draft.newspaperId, { status: "active" })
      .then((res) => {
        if (active) setCategories(res?.data?.categories || []);
      })
      .catch(() => {
        if (active) setCategories([]);
      });
    return () => {
      active = false;
    };
  }, [draft.newspaperId]);

  if (!orgId) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <Sparkles className="mx-auto h-9 w-9 text-slate-300" />
        <h1 className="mt-3 font-serif text-2xl font-bold text-[#0B132B]">
          AI Newsroom
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Create or select an organization to access PRESSORA&apos;s AI Editorial Studio.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-[340px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <LoadingSpinner label="Initializing AI Newsroom..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Global Selectors */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800">
                <Sparkles className="h-3 w-3" />
                AI Newsroom Studio
              </span>
              {aiStatus?.configured ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                  <CheckCircle2 className="h-3 w-3" />
                  Provider Configured
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                  <AlertTriangle className="h-3 w-3" />
                  AI Provider Not Configured
                </span>
              )}
            </div>
            <h1 className="mt-2 font-serif text-3xl font-semibold text-[#0B132B]">
              AI-Powered Newsroom & Copy Desk
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              Source-grounded news drafting, headlines, rewriting, proofing, SEO, multilingual translation, and duplicate screening inside{" "}
              <strong className="text-[#0B132B]">
                {activeOrganization?.name}
              </strong>
              .
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase">
                Newspaper
              </label>
              <select
                aria-label="Workspace newspaper selector"
                value={draft.newspaperId}
                onChange={(e) => {
                  const nextNpId = e.target.value;
                  const chosen = newspapers.find((n) => n.id === nextNpId);
                  setDraft((prev) => ({
                    ...prev,
                    newspaperId: nextNpId,
                    categoryId: "",
                    ...(!prev.savedArticleId && !prev.title && chosen?.language
                      ? {
                          language: chosen.language,
                          languageCode: chosen.languageCode || "",
                        }
                      : {}),
                  }));
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0B132B]"
              >
                <option value="">All / Organization</option>
                {newspapers.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase">
                Category
              </label>
              <select
                aria-label="Workspace category selector"
                value={draft.categoryId}
                onChange={(e) => {
                  const id = e.target.value;
                  const cat = categories.find((c) => c.id === id);
                  setDraft((prev) => ({
                    ...prev,
                    categoryId: id,
                    section: cat ? cat.name : prev.section,
                  }));
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0B132B]"
              >
                <option value="">{draft.section || "General"}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase">
                Language
              </label>
              <select
                aria-label="Workspace language selector"
                value={draft.language}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, language: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0B132B]"
              >
                {buildDynamicLanguageOptions(languagesMeta, WORKSPACE_LANGUAGES, {
                  includeLegacy: [draft.language],
                }).map((lang) => (
                  <option key={lang.code || lang.name} value={lang.name}>
                    {languageLabel(lang) || lang.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {!aiStatus?.configured && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">
                AI Provider Credentials Required for Live Generation
              </p>
              <p className="mt-0.5 text-amber-800">
                Set <code className="font-mono">AI_PROVIDER</code> (openai,
                gemini, anthropic, or openai_compatible) and{" "}
                <code className="font-mono">AI_API_KEY</code> in{" "}
                <code className="font-mono">backend/.env</code>. PRESSORA never
                substitutes fake AI outputs. Manual Article Editing and
                Organization Duplicate Checking remain fully operational.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Main 3-Zone Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Navigation Panel */}
        <nav
          aria-label="AI Newsroom tools"
          className="rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs xl:col-span-3"
        >
          <p className="px-3 pt-1 pb-2 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
            AI Editorial Tools
          </p>
          <ul className="space-y-1">
            {NAV_SECTIONS.map((sec) => {
              const Icon = sec.icon;
              const active = activeTool === sec.id;
              return (
                <li key={sec.id}>
                  <button
                    type="button"
                    onClick={() => setActiveTool(sec.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition ${
                      active
                        ? "bg-[#0B132B] text-white"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{sec.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-3 text-[11px] text-slate-600">
            <div className="flex items-center gap-1.5 font-semibold text-[#0B132B]">
              <SearchCheck className="h-3.5 w-3.5 text-blue-700" />
              <span>Workflow Rule</span>
            </div>
            <p className="mt-1">
              AI articles save as Draft or Submitted and enter human copy review before Edition assignment.
            </p>
            <div className="mt-2 flex items-center gap-1.5 text-slate-500">
              <Newspaper className="h-3.5 w-3.5" />
              <span>Compatible with Phase 7 Editions</span>
            </div>
          </div>
        </nav>

        {/* Center AI Tool Workspace */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs xl:col-span-4">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="font-serif text-xl font-bold text-[#0B132B]">
              {NAV_SECTIONS.find((s) => s.id === activeTool)?.label}
            </h2>
          </div>

          <div className="mt-4">
            {activeTool === "generator" && (
              <AiNewsGeneratorPanel
                draft={draft}
                categories={categories}
                onApplyGenerated={(fields) =>
                  setDraft((prev) => ({ ...prev, ...fields }))
                }
                onHistoryRecorded={() => setHistoryTick((t) => t + 1)}
              />
            )}

            {activeTool === "headlines" && (
              <HeadlineGeneratorPanel
                draft={draft}
                onSelectHeadline={(headline) =>
                  setDraft((prev) => ({ ...prev, title: headline }))
                }
                onHistoryRecorded={() => setHistoryTick((t) => t + 1)}
              />
            )}

            {activeTool === "summarizer" && (
              <NewsSummarizerPanel
                draft={draft}
                onApplySummary={(summary) =>
                  setDraft((prev) => ({ ...prev, summary }))
                }
                onHistoryRecorded={() => setHistoryTick((t) => t + 1)}
              />
            )}

            {activeTool === "rewriter" && (
              <ArticleRewriterPanel
                draft={draft}
                onApplyRewrite={({ title, content }) =>
                  setDraft((prev) => ({
                    ...prev,
                    title: title || prev.title,
                    content,
                  }))
                }
                onHistoryRecorded={() => setHistoryTick((t) => t + 1)}
              />
            )}

            {activeTool === "grammar" && (
              <GrammarCorrectionPanel
                draft={draft}
                onApplyCorrected={(content) =>
                  setDraft((prev) => ({ ...prev, content }))
                }
                onHistoryRecorded={() => setHistoryTick((t) => t + 1)}
              />
            )}

            {activeTool === "seo" && (
              <SeoOptimizerPanel
                draft={draft}
                role={activeRole}
                onApplySeo={(seoMetadata) =>
                  setDraft((prev) => ({ ...prev, seoMetadata }))
                }
                onHistoryRecorded={() => setHistoryTick((t) => t + 1)}
              />
            )}

            {activeTool === "categorize" && (
              <NewsCategorizationPanel
                draft={draft}
                onApplyCategory={({ categoryId, section }) =>
                  setDraft((prev) => ({ ...prev, categoryId, section }))
                }
                onHistoryRecorded={() => setHistoryTick((t) => t + 1)}
              />
            )}

            {activeTool === "translate" && (
              <TranslationStudioPanel
                draft={draft}
                languages={languagesMeta}
                onAttachTranslation={(tr, savedArticle = null) =>
                  setDraft((prev) => {
                    if (savedArticle) {
                      return {
                        ...prev,
                        workflowVersion:
                          savedArticle.workflowVersion ?? prev.workflowVersion,
                        translations: Array.isArray(savedArticle.translations)
                          ? savedArticle.translations
                          : prev.translations,
                      };
                    }
                    const existing = (prev.translations || []).filter(
                      (item) =>
                        item.language.toLowerCase() !==
                        tr.targetLanguage.toLowerCase()
                    );
                    return {
                      ...prev,
                      translations: [
                        ...existing,
                        {
                          language: tr.targetLanguage,
                          languageCode:
                            tr.targetLanguageCode || tr.languageCode || "",
                          title: tr.headline,
                          summary: tr.summary,
                          content: tr.content,
                          seoTitle: tr.seoTitle,
                          seoDescription: tr.seoDescription,
                          status: tr.status || "draft",
                          provider: tr.provider || "",
                          model: tr.model || "",
                        },
                      ],
                    };
                  })
                }
                onHistoryRecorded={() => setHistoryTick((t) => t + 1)}
              />
            )}

            {activeTool === "history" && (
              <AiHistoryPanel role={activeRole} refreshTick={historyTick} />
            )}
          </div>
        </section>

        {/* Right Article Editor & Live Preview */}
        <div className="xl:col-span-5">
          <AiArticleEditorPanel
            draft={draft}
            onChangeDraft={setDraft}
            newspapers={newspapers}
            categories={categories}
            languages={languagesMeta}
            onSaved={() => setHistoryTick((t) => t + 1)}
          />
        </div>
      </div>
    </div>
  );
};

export default AiNewsroomPage;
