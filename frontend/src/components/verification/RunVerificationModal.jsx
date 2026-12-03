import { useEffect, useState } from "react";
import { Loader2, Play, Plus, Trash2, X } from "lucide-react";
import { fetchRecentArticles } from "../../services/dashboardService.js";
import { runArticleVerification } from "../../services/verificationService.js";

const RunVerificationModal = ({
  open,
  onClose,
  organizationId,
  onCompleted,
}) => {
  const [articles, setArticles] = useState([]);
  const [loadingArticles, setLoadingArticles] = useState(false);
  const [selectedArticleId, setSelectedArticleId] = useState("");
  const [triggerMode, setTriggerMode] = useState("sync");
  const [urlInput, setUrlInput] = useState("");
  const [editorUrls, setEditorUrls] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) {
      setSelectedArticleId("");
      setTriggerMode("sync");
      setUrlInput("");
      setEditorUrls([]);
      setError("");
      setSubmitting(false);
      return;
    }
    if (!organizationId) return;
    let active = true;
    setLoadingArticles(true);
    setError("");
    fetchRecentArticles({ organizationId, limit: 50 })
      .then((res) => {
        if (!active) return;
        const list = res?.data?.articles || [];
        setArticles(list);
        setSelectedArticleId((prev) =>
          prev && list.some((a) => a.id === prev) ? prev : list[0]?.id || ""
        );
      })
      .catch((err) => {
        if (active) setError(err?.message || "Unable to load organization articles.");
      })
      .finally(() => {
        if (active) setLoadingArticles(false);
      });
    return () => {
      active = false;
    };
  }, [open, organizationId]);

  if (!open) return null;

  const handleAddUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (editorUrls.includes(trimmed)) {
      setUrlInput("");
      return;
    }
    setEditorUrls((prev) => [...prev, trimmed].slice(0, 10));
    setUrlInput("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!selectedArticleId) {
      setError("Select an article to run verification.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const res = await runArticleVerification(selectedArticleId, {
        triggerMode,
        editorUrls,
      });
      onCompleted?.(res?.data, res?.message);
      onClose();
    } catch (err) {
      setError(err?.message || "Verification run failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="run-verification-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-blue-700 uppercase">
              Verification Runner
            </p>
            <h2
              id="run-verification-title"
              className="mt-1 font-serif text-xl font-semibold text-[#0B132B]"
            >
              Run Article Verification
            </h2>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close run verification modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="verification-article-select"
              className="block text-xs font-semibold text-[#0B132B]"
            >
              Article
            </label>
            {loadingArticles ? (
              <p className="mt-1.5 text-xs text-slate-500">Loading articles...</p>
            ) : (
              <select
                id="verification-article-select"
                value={selectedArticleId}
                onChange={(e) => setSelectedArticleId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
              >
                {articles.length === 0 && (
                  <option value="">No eligible articles available</option>
                )}
                {articles.map((art) => (
                  <option key={art.id} value={art.id}>
                    {art.title} ({art.status})
                  </option>
                ))}
              </select>
            )}
            <p className="mt-1 text-[11px] text-slate-500">
              Journalists may run verification only on their own editable Draft or
              Submitted articles.
            </p>
          </div>

          <div>
            <label
              htmlFor="verification-trigger-mode"
              className="block text-xs font-semibold text-[#0B132B]"
            >
              Execution Mode
            </label>
            <select
              id="verification-trigger-mode"
              value={triggerMode}
              onChange={(e) => setTriggerMode(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
            >
              <option value="sync">Synchronous (immediate workbench load)</option>
              <option value="async">Queued background job</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="verification-editor-url"
              className="block text-xs font-semibold text-[#0B132B]"
            >
              Optional Editor Reference URLs (grounding sources)
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="verification-editor-url"
                type="url"
                maxLength={600}
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://official-agency.gov/release"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddUrl}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </div>
            {editorUrls.length > 0 && (
              <ul className="mt-2 space-y-1">
                {editorUrls.map((u) => (
                  <li
                    key={u}
                    className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-700"
                  >
                    <span className="truncate">{u}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditorUrls((prev) => prev.filter((item) => item !== u))
                      }
                      aria-label={`Remove ${u}`}
                      className="ml-2 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedArticleId}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#132043] disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span>{submitting ? "Running..." : "Start Verification"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default RunVerificationModal;
