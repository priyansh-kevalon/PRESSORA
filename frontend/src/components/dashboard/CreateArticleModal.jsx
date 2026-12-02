import { useEffect, useState } from "react";
import { FilePlus2, Loader2, X } from "lucide-react";
import { createDashboardArticle } from "../../services/dashboardService.js";
import {
  fetchNewspaperCategories,
  fetchNewspapers,
} from "../../services/newspaperService.js";
import { useOrganization } from "../../hooks/useOrganization.js";

const SECTIONS = ["General", "World", "Markets", "Policy", "Technology", "Culture"];
const LANGUAGES = ["English", "Spanish", "French", "German", "Hindi", "Arabic"];

const CreateArticleModal = ({ open, onClose, onCreated }) => {
  const { activeOrganization } = useOrganization();
  const [title, setTitle] = useState("");
  const [section, setSection] = useState("General");
  const [language, setLanguage] = useState("English");
  const [newspaperId, setNewspaperId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");
  const [status, setStatus] = useState("Draft");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [newspapers, setNewspapers] = useState([]);
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    if (!open || !activeOrganization?.id) return;
    let active = true;
    fetchNewspapers({ limit: 50 })
      .then((res) => {
        if (!active) return;
        const list = (res?.data?.newspapers || []).filter(
          (n) => n.status !== "Archived"
        );
        setNewspapers(list);
      })
      .catch(() => {
        if (active) setNewspapers([]);
      });
    return () => {
      active = false;
    };
  }, [open, activeOrganization?.id]);

  useEffect(() => {
    if (!newspaperId) {
      setCategories([]);
      setCategoryId("");
      return;
    }
    let active = true;
    fetchNewspaperCategories(newspaperId, { status: "active" })
      .then((res) => {
        if (!active) return;
        const list = res?.data?.categories || [];
        setCategories(list);
        setCategoryId("");
      })
      .catch(() => {
        if (active) setCategories([]);
      });
    return () => {
      active = false;
    };
  }, [newspaperId]);

  if (!open) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (title.trim().length < 3) {
      setError("Article headline must be at least 3 characters.");
      return;
    }

    const selectedCat = categories.find((c) => c.id === categoryId);

    setSubmitting(true);
    try {
      const response = await createDashboardArticle({
        title: title.trim(),
        section: selectedCat ? selectedCat.name : section,
        language,
        ...(newspaperId && { newspaperId }),
        ...(categoryId && { categoryId }),
        summary: summary.trim(),
        content: content.trim(),
        status,
      });
      setTitle("");
      setSummary("");
      setContent("");
      setStatus("Draft");
      setNewspaperId("");
      setCategoryId("");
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
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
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

          {newspapers.length > 0 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="article-newspaper"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Newspaper (Optional)
                </label>
                <select
                  id="article-newspaper"
                  value={newspaperId}
                  onChange={(e) => setNewspaperId(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B]"
                >
                  <option value="">Organization-wide</option>
                  {newspapers.map((np) => (
                    <option key={np.id} value={np.id}>
                      {np.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="article-category"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Newspaper Category
                </label>
                <select
                  id="article-category"
                  disabled={!newspaperId || categories.length === 0}
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B] disabled:bg-slate-50"
                >
                  <option value="">
                    {categories.length === 0
                      ? "No categories for selection"
                      : "Select category..."}
                  </option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {!categoryId && (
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
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B]"
                >
                  {SECTIONS.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label
                htmlFor="article-language"
                className="block text-xs font-semibold text-slate-700"
              >
                Language
              </label>
              <select
                id="article-language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B]"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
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
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B]"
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
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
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
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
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
