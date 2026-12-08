import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, LayoutTemplate, Search, Sparkles, X } from "lucide-react";
import TemplateVisualPreview from "./TemplateVisualPreview.jsx";
import { TEMPLATE_CATEGORIES } from "../../utils/newspaperTemplateHelpers.js";

/**
 * Interactive template selector for NewspaperPageDesignerPage.
 * Never silently overwrites existing page elements: when the active page already
 * contains blocks, prompts for explicit choice: Preserve Placed Articles & Images vs Replace Entire Layout.
 */
const TemplatePickerModal = ({
  isOpen,
  templates = [],
  isLoading = false,
  hasExistingContent = false,
  onClose,
  onApplyTemplate,
}) => {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [previewTarget, setPreviewTarget] = useState(null);
  const [pendingConfirmTemplate, setPendingConfirmTemplate] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setSearch("");
    setCategory("All");
    setPreviewTarget(null);
    setPendingConfirmTemplate(null);
  }, [isOpen]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (category !== "All" && tpl.category !== category) return false;
      if (!q) return true;
      return (
        String(tpl.name || "").toLowerCase().includes(q) ||
        String(tpl.description || "").toLowerCase().includes(q) ||
        String(tpl.category || "").toLowerCase().includes(q)
      );
    });
  }, [templates, search, category]);

  if (!isOpen) return null;

  const handleChooseTemplate = (tpl) => {
    if (hasExistingContent) {
      setPendingConfirmTemplate(tpl);
      return;
    }
    onApplyTemplate(tpl, "replace");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="template-picker-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <LayoutTemplate className="h-5 w-5 text-[#2A9D8F]" />
            <div>
              <h2 id="template-picker-title" className="text-lg font-bold text-[#0B132B]">
                Choose a Newspaper Page Template
              </h2>
              <p className="text-xs text-slate-500">
                Select a built-in newsroom layout or one of your organization’s custom templates.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close template picker"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Non-destructive Conflict Banner */}
        {pendingConfirmTemplate && (
          <div className="mx-6 mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div className="flex-1">
                <h3 className="text-sm font-bold text-amber-950">
                  Existing page elements detected before applying &ldquo;{pendingConfirmTemplate.name}&rdquo;
                </h3>
                <p className="mt-1 text-xs text-amber-900">
                  Your current page already contains layout blocks or placed stories. Choose how to apply this template without unintended loss:
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onApplyTemplate(pendingConfirmTemplate, "preserve")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#162347]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#2A9D8F]" />
                    Apply &amp; Preserve Placed Articles / Images
                  </button>
                  <button
                    type="button"
                    onClick={() => onApplyTemplate(pendingConfirmTemplate, "replace")}
                    className="rounded-lg border border-amber-400 bg-white px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    Replace Entire Layout
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingConfirmTemplate(null)}
                    className="rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-amber-100"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-6 py-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search templates by name or category..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-[#2A9D8F] focus:outline-none"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#2A9D8F] focus:outline-none"
          >
            <option value="All">All Categories</option>
            {TEMPLATE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        {/* Grid + Inline Preview Pane */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-6 lg:grid-cols-12">
          <div className={`${previewTarget ? "lg:col-span-7" : "lg:col-span-12"}`}>
            {isLoading ? (
              <div className="py-12 text-center text-sm text-slate-500">Loading templates...</div>
            ) : filtered.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 py-12 text-center text-sm text-slate-500">
                No templates match your current filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                {filtered.map((tpl) => (
                  <div
                    key={tpl._id}
                    className={`flex flex-col rounded-xl border p-3 transition ${
                      previewTarget?._id === tpl._id
                        ? "border-[#2A9D8F] bg-teal-50/30 shadow-sm"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="rounded-lg bg-slate-100 p-2.5">
                      <TemplateVisualPreview template={tpl} />
                    </div>
                    <div className="mt-2.5 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-[#2A9D8F]">
                          {tpl.category}
                        </span>
                        {tpl.isBuiltIn && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-[#0B132B] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            <Sparkles className="h-2.5 w-2.5 text-[#2A9D8F]" /> Built-in
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 truncate text-sm font-bold text-[#0B132B]">{tpl.name}</h3>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {tpl.pageSize} • {tpl.orientation} • {tpl.columns?.count || 3} cols
                      </p>
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewTarget(tpl)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => handleChooseTemplate(tpl)}
                        className="flex-1 rounded-lg bg-[#0B132B] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#162347]"
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {previewTarget && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 lg:col-span-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0B132B]">{previewTarget.name}</h3>
                <button
                  type="button"
                  onClick={() => setPreviewTarget(null)}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  Hide preview
                </button>
              </div>
              <p className="mt-1 text-xs text-slate-600">{previewTarget.description}</p>
              <div className="mt-3">
                <TemplateVisualPreview template={previewTarget} detailed />
              </div>
              <button
                type="button"
                onClick={() => handleChooseTemplate(previewTarget)}
                className="mt-4 w-full rounded-lg bg-[#2A9D8F] px-4 py-2 text-sm font-semibold text-white hover:bg-[#238276]"
              >
                Use This Template
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TemplatePickerModal;
