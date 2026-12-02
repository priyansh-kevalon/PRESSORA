import { useState } from "react";
import { X } from "lucide-react";

const SOURCE_TYPE_OPTIONS = [
  { value: "rss", label: "RSS Feed" },
  { value: "atom", label: "Atom Feed" },
  { value: "government", label: "Government / Official Feed" },
  { value: "trusted_website", label: "Trusted News Website" },
  { value: "local", label: "Local / Regional Source" },
  { value: "manual_url", label: "Manual URL Collection" },
  { value: "manual_entry", label: "Manual Desk Entry" },
];

const NewsSourceFormModal = ({
  initialSource = null,
  onClose,
  onSubmit,
  submitting = false,
  error = "",
}) => {
  const isEditing = Boolean(initialSource?._id);
  const [form, setForm] = useState({
    name: initialSource?.name || "",
    sourceType: initialSource?.sourceType || "rss",
    feedUrl: initialSource?.feedUrl || "",
    websiteUrl: initialSource?.websiteUrl || "",
    category: initialSource?.category || "General",
    language: initialSource?.language || "English",
    country: initialSource?.location?.country || "",
    state: initialSource?.location?.state || "",
    city: initialSource?.location?.city || "",
    fetchIntervalMinutes: initialSource?.fetchIntervalMinutes || 60,
    autoFetchEnabled:
      initialSource?.autoFetchEnabled !== undefined
        ? initialSource.autoFetchEnabled
        : true,
    isActive:
      initialSource?.isActive !== undefined ? initialSource.isActive : true,
    description: initialSource?.description || "",
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const locationLabel = [form.city, form.state, form.country]
      .map((s) => s.trim())
      .filter(Boolean)
      .join(", ");

    onSubmit({
      name: form.name.trim(),
      sourceType: form.sourceType,
      feedUrl: form.feedUrl.trim() || undefined,
      websiteUrl: form.websiteUrl.trim() || undefined,
      category: form.category.trim() || "General",
      language: form.language.trim() || "English",
      location: {
        country: form.country.trim(),
        state: form.state.trim(),
        city: form.city.trim(),
        label: locationLabel,
      },
      fetchIntervalMinutes: Number.parseInt(form.fetchIntervalMinutes, 10) || 60,
      autoFetchEnabled: form.autoFetchEnabled,
      isActive: form.isActive,
      description: form.description.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B132B]/60 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#0B132B]">
              {isEditing ? "Edit News Source" : "Add News Source"}
            </h2>
            <p className="text-xs text-slate-500">
              Configure RSS/Atom feeds or editorial intake sources. New sources
              start as Pending reliability verification.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0B132B]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Source Name *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={160}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g., Press Information Bureau (PIB)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Source Type *
              </label>
              <select
                value={form.sourceType}
                onChange={(e) =>
                  setForm({ ...form, sourceType: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                {SOURCE_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                RSS / Atom Feed URL{" "}
                {(form.sourceType === "rss" || form.sourceType === "atom") &&
                  "*"}
              </label>
              <input
                type="url"
                required={
                  form.sourceType === "rss" || form.sourceType === "atom"
                }
                value={form.feedUrl}
                onChange={(e) => setForm({ ...form, feedUrl: e.target.value })}
                placeholder="https://example.org/rss.xml"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Official Website URL
              </label>
              <input
                type="url"
                value={form.websiteUrl}
                onChange={(e) =>
                  setForm({ ...form, websiteUrl: e.target.value })
                }
                placeholder="https://example.org"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Default Category
              </label>
              <input
                type="text"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="Politics, Business, Local"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Language
              </label>
              <select
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value="English">English</option>
                <option value="Gujarati">Gujarati</option>
                <option value="Hindi">Hindi</option>
                <option value="Marathi">Marathi</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Fetch Interval (min)
              </label>
              <input
                type="number"
                min={5}
                max={10080}
                value={form.fetchIntervalMinutes}
                onChange={(e) =>
                  setForm({ ...form, fetchIntervalMinutes: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                City
              </label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="Ahmedabad"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                State / Region
              </label>
              <input
                type="text"
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                placeholder="Gujarat"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Country
              </label>
              <input
                type="text"
                value={form.country}
                onChange={(e) => setForm({ ...form, country: e.target.value })}
                placeholder="India"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Editorial Description / Beat Notes
            </label>
            <textarea
              rows={2}
              maxLength={1000}
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              placeholder="Official press releases and municipal notifications..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={form.autoFetchEnabled}
                onChange={(e) =>
                  setForm({ ...form, autoFetchEnabled: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              Enable Scheduled Auto-Fetch
            </label>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) =>
                  setForm({ ...form, isActive: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              Source Active
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#0B132B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#132043] disabled:opacity-50"
            >
              {submitting
                ? "Saving..."
                : isEditing
                  ? "Save Changes"
                  : "Create Source"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default NewsSourceFormModal;
