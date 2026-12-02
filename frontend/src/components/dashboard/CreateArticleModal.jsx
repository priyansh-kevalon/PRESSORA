import { useState } from "react";
import { FilePlus2, Loader2, X } from "lucide-react";
import { createDashboardArticle } from "../../services/dashboardService.js";

const SECTIONS = ["General", "World", "Markets", "Policy", "Technology", "Culture"];

const CreateArticleModal = ({ open, onClose, onCreated }) => {
  const [title, setTitle] = useState("");
  const [section, setSection] = useState("General");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");
  const [status, setStatus] = useState("Draft");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (title.trim().length < 3) {
      setError("Article headline must be at least 3 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await createDashboardArticle({
        title: title.trim(),
        section,
        summary: summary.trim(),
        content: content.trim(),
        status,
      });
      setTitle("");
      setSummary("");
      setContent("");
      setStatus("Draft");
      onCreated?.(response?.data?.article);
      onClose();
    } catch (err) {
      setError(err.message || "Failed to create article.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-article-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="create-article-title"
                className="font-serif text-xl font-semibold text-[#0B132B]"
              >
                Create Newsroom Article
              </h2>
              <p className="text-xs text-slate-500">
                Saved directly to the active organization in MongoDB
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="article-title"
              className="block text-xs font-semibold text-slate-700"
            >
              Headline *
            </label>
            <input
              id="article-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Central Banks Outline Cross-Border Liquidity Protocol"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="article-section"
                className="block text-xs font-semibold text-slate-700"
              >
                Section
              </label>
              <select
                id="article-section"
                value={section}
                onChange={(e) => setSection(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
              >
                {SECTIONS.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="article-status"
                className="block text-xs font-semibold text-slate-700"
              >
                Initial Status
              </label>
              <select
                id="article-status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
              >
                <option value="Draft">Draft</option>
                <option value="Submitted">Submit for Editorial Review</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="article-summary"
              className="block text-xs font-semibold text-slate-700"
            >
              Deck / Summary
            </label>
            <input
              id="article-summary"
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Concise two-line editorial summary for copy desk review..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="article-content"
              className="block text-xs font-semibold text-slate-700"
            >
              Story Copy
            </label>
            <textarea
              id="article-content"
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Draft body copy..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#132043] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{submitting ? "Saving..." : "Save Article"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateArticleModal;
