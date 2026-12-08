import { useEffect, useState } from "react";
import { BookmarkPlus, X } from "lucide-react";
import TemplateVisualPreview from "./TemplateVisualPreview.jsx";
import {
  TEMPLATE_CATEGORIES,
  buildTemplatePayloadFromPage,
} from "../../utils/newspaperTemplateHelpers.js";

const SaveAsTemplateModal = ({
  isOpen,
  activePage,
  isSaving = false,
  error = "",
  onClose,
  onSave,
}) => {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Custom");
  const [includeHeaderFooter, setIncludeHeaderFooter] = useState(true);
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setLocalError("");
    const defaultLabel = activePage?.name ? `${activePage.name} Template` : "Custom Page Template";
    setName(defaultLabel);
    setDescription("");
    setCategory("Custom");
    setIncludeHeaderFooter(true);
  }, [isOpen, activePage]);

  if (!isOpen || !activePage) return null;

  const previewPayload = buildTemplatePayloadFromPage({
    page: activePage,
    name: name || "Untitled Template",
    description,
    category,
    includeHeaderFooter,
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    setLocalError("");
    if (!name.trim()) {
      setLocalError("Please enter a template name.");
      return;
    }
    onSave(previewPayload);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-as-template-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <BookmarkPlus className="h-5 w-5 text-[#2A9D8F]" />
            <div>
              <h2 id="save-as-template-title" className="text-lg font-bold text-[#0B132B]">
                Save Page Layout as Template
              </h2>
              <p className="text-xs text-slate-500">
                Preserves grid, margins, styling & zones while stripping edition article assignments.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close save as template modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {(localError || error) && (
          <div className="mx-6 mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">
            {localError || error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 p-6 md:grid-cols-12">
          <div className="space-y-4 md:col-span-7">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Template Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="e.g., Weekend Metro 3-Col"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#2A9D8F] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#2A9D8F] focus:outline-none"
              >
                {TEMPLATE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional notes for editors reusing this template..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#2A9D8F] focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={includeHeaderFooter}
                onChange={(e) => setIncludeHeaderFooter(e.target.checked)}
              />
              Include page masthead, header & footer settings
            </label>
          </div>

          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-4 md:col-span-5">
            <TemplateVisualPreview template={previewPayload} />
            <p className="mt-2.5 text-center text-[11px] text-slate-500">
              {previewPayload.elements.length} reusable zone
              {previewPayload.elements.length === 1 ? "" : "s"} • {previewPayload.pageSize} (
              {previewPayload.orientation})
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="rounded-lg bg-[#2A9D8F] px-5 py-2 text-sm font-semibold text-white hover:bg-[#238276] disabled:opacity-60"
          >
            {isSaving ? "Saving Template..." : "Save Template"}
          </button>
        </div>
      </form>
    </div>
  );
};

export default SaveAsTemplateModal;
