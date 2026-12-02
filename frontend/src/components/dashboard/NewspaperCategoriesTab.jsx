import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  Plus,
  Power,
  Tag,
  Trash2,
} from "lucide-react";
import ConfirmDialog from "../common/ConfirmDialog.jsx";
import {
  createNewspaperCategory,
  deleteNewspaperCategory,
  reorderNewspaperCategories,
  updateNewspaperCategory,
} from "../../services/newspaperService.js";

const STARTER_SECTIONS = [
  "Politics",
  "National",
  "International",
  "Business",
  "Sports",
  "Technology",
];

const NewspaperCategoriesTab = ({
  newspaperId,
  categories = [],
  canManage = false,
  onChanged,
}) => {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [editingCat, setEditingCat] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);

  const resetForm = () => {
    setName("");
    setDescription("");
    setEditingCat(null);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError("Category name must be at least 2 characters.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (editingCat) {
        await updateNewspaperCategory(newspaperId, editingCat.id, {
          name: name.trim(),
          description: description.trim(),
        });
        setMessage(`Updated category "${name.trim()}".`);
      } else {
        await createNewspaperCategory(newspaperId, {
          name: name.trim(),
          description: description.trim(),
        });
        setMessage(`Added category "${name.trim()}".`);
      }
      resetForm();
      await onChanged?.();
    } catch (err) {
      setError(err.message || "Unable to save category.");
    } finally {
      setBusy(false);
    }
  };

  const handleQuickAdd = async (sectionName) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await createNewspaperCategory(newspaperId, { name: sectionName });
      setMessage(`Added "${sectionName}" section.`);
      await onChanged?.();
    } catch (err) {
      setError(err.message || "Unable to add section.");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStatus = async (cat) => {
    setBusy(true);
    setError("");
    setMessage("");
    const nextStatus = cat.status === "active" ? "inactive" : "active";
    try {
      await updateNewspaperCategory(newspaperId, cat.id, {
        status: nextStatus,
      });
      setMessage(`Marked "${cat.name}" as ${nextStatus}.`);
      await onChanged?.();
    } catch (err) {
      setError(err.message || "Unable to update category status.");
    } finally {
      setBusy(false);
    }
  };

  const handleMove = async (index, direction) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= categories.length) return;
    const reordered = [...categories];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);

    setBusy(true);
    setError("");
    try {
      await reorderNewspaperCategories(
        newspaperId,
        reordered.map((c) => c.id)
      );
      await onChanged?.();
    } catch (err) {
      setError(err.message || "Unable to reorder categories.");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await deleteNewspaperCategory(newspaperId, deleteTarget.id);
      setMessage(`Deleted category "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await onChanged?.();
    } catch (err) {
      setError(err.message || "Cannot delete category.");
      setDeleteTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const existingNames = new Set(categories.map((c) => c.name.toLowerCase()));
  const missingStarters = STARTER_SECTIONS.filter(
    (s) => !existingNames.has(s.toLowerCase())
  );

  return (
    <div className="space-y-5">
      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800"
        >
          {error}
        </div>
      )}

      {canManage && (
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label
                htmlFor="cat-name"
                className="block text-xs font-semibold text-slate-700"
              >
                {editingCat ? `Edit "${editingCat.name}"` : "New Category / Section *"}
              </label>
              <input
                id="cat-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Politics, Business, Sports"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B]"
              />
            </div>

            <div className="flex-1">
              <label
                htmlFor="cat-description"
                className="block text-xs font-semibold text-slate-700"
              >
                Section Scope (Optional)
              </label>
              <input
                id="cat-description"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Editorial coverage description..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0B132B]"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132043] disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{editingCat ? "Update" : "Add Category"}</span>
              </button>
              {editingCat && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>

          {!editingCat && missingStarters.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500">
                Quick add sections:
              </span>
              {missingStarters.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  disabled={busy}
                  onClick={() => handleQuickAdd(sec)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700"
                >
                  + {sec}
                </button>
              ))}
            </div>
          )}
        </form>
      )}

      {categories.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center">
          <Tag className="mx-auto h-7 w-7 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-[#0B132B]">
            No categories configured yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Add newspaper sections such as Politics, Business, or Technology to organize editions.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[600px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-500 uppercase">
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Slug</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Articles</th>
                {canManage && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {categories.map((cat, idx) => (
                <tr key={cat.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono text-slate-500">
                    #{idx + 1}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#0B132B]">{cat.name}</p>
                    {cat.description && (
                      <p className="text-[11px] text-slate-500">
                        {cat.description}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-500">
                    /{cat.slug}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                        cat.status === "active"
                          ? "bg-emerald-50 text-emerald-800"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {cat.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-700">
                    {cat.articleCount ?? 0}
                  </td>
                  {canManage && (
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busy || idx === 0}
                          onClick={() => handleMove(idx, -1)}
                          aria-label={`Move ${cat.name} up`}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy || idx === categories.length - 1}
                          onClick={() => handleMove(idx, 1)}
                          aria-label={`Move ${cat.name} down`}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setEditingCat(cat);
                            setName(cat.name);
                            setDescription(cat.description || "");
                          }}
                          aria-label={`Edit ${cat.name}`}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggleStatus(cat)}
                          title={
                            cat.status === "active" ? "Deactivate" : "Activate"
                          }
                          aria-label={`Toggle status for ${cat.name}`}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setDeleteTarget(cat)}
                          aria-label={`Delete ${cat.name}`}
                          className="rounded-md border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Category"
        message={
          deleteTarget
            ? `Permanently delete category "${deleteTarget.name}"? Categories referenced by existing articles or editions cannot be deleted.`
            : ""
        }
        confirmLabel="Delete Category"
        destructive
        loading={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};

export default NewspaperCategoriesTab;
