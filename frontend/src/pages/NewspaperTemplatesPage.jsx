import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Copy,
  Edit3,
  Eye,
  LayoutTemplate,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import ConfirmDialog from "../components/common/ConfirmDialog.jsx";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import TemplateFormModal from "../components/dashboard/TemplateFormModal.jsx";
import TemplatePreviewModal from "../components/dashboard/TemplatePreviewModal.jsx";
import TemplateVisualPreview from "../components/dashboard/TemplateVisualPreview.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import { fetchEditions } from "../services/editionService.js";
import {
  createNewspaperTemplate,
  deleteNewspaperTemplate,
  duplicateNewspaperTemplate,
  fetchNewspaperTemplates,
  updateNewspaperTemplate,
} from "../services/newspaperTemplateService.js";
import {
  TEMPLATE_CATEGORIES,
  TEMPLATE_ORIENTATIONS,
  TEMPLATE_PAGE_SIZES,
} from "../utils/newspaperTemplateHelpers.js";
import { PERMISSIONS, hasRolePermission } from "../utils/permissions.js";

const SORT_OPTIONS = [
  { value: "builtInFirst", label: "Built-in First" },
  { value: "customFirst", label: "Custom First" },
  { value: "nameAsc", label: "Name (A–Z)" },
  { value: "nameDesc", label: "Name (Z–A)" },
  { value: "newest", label: "Newest First" },
  { value: "mostUsed", label: "Most Used" },
];

const NewspaperTemplatesPage = () => {
  const navigate = useNavigate();
  const { activeOrganization, activeRole, loading: isOrgLoading } = useOrganization();
  const canManage = hasRolePermission(activeRole, PERMISSIONS.EDITIONS_MANAGE);
  const activeOrganizationId = activeOrganization?.id || "";

  const [templates, setTemplates] = useState([]);
  const [editions, setEditions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  // Filters
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [pageSize, setPageSize] = useState("All");
  const [orientation, setOrientation] = useState("All");
  const [sort, setSort] = useState("builtInFirst");

  // Modals
  const [previewTarget, setPreviewTarget] = useState(null);
  const [formTarget, setFormTarget] = useState(null); // null | {} (create) | template (edit)
  const [formOpen, setFormOpen] = useState(false);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [applyModalTemplate, setApplyModalTemplate] = useState(null);
  const [selectedEditionId, setSelectedEditionId] = useState("");

  const loadData = useCallback(async () => {
    if (isOrgLoading) {
      setLoading(true);
      return;
    }

    if (!activeOrganizationId) {
      setTemplates([]);
      setEditions([]);
      setError("");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const [tplList, editionRes] = await Promise.all([
        fetchNewspaperTemplates({
          search,
          category,
          pageSize,
          orientation,
          sort,
        }),
        fetchEditions({ limit: 50 }).catch(() => null),
      ]);
      setTemplates(tplList);
      const loadedEditions = editionRes?.data?.editions || [];
      setEditions(loadedEditions);
      if (loadedEditions.length > 0) {
        setSelectedEditionId((prev) => prev || loadedEditions[0].id || loadedEditions[0]._id);
      }
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load newspaper templates.");
    } finally {
      setLoading(false);
    }
  }, [isOrgLoading, activeOrganizationId, search, category, pageSize, orientation, sort]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const stats = useMemo(() => {
    const builtInCount = templates.filter((t) => t.isBuiltIn).length;
    const customCount = templates.length - builtInCount;
    const activePages = templates.reduce((sum, t) => sum + Number(t.usageCount || 0), 0);
    return { total: templates.length, builtInCount, customCount, activePages };
  }, [templates]);

  const handleOpenCreate = () => {
    setFormError("");
    setFormTarget(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (tpl) => {
    setPreviewTarget(null);
    setFormError("");
    setFormTarget(tpl);
    setFormOpen(true);
  };

  const handleSubmitForm = async (payload) => {
    setFormSubmitting(true);
    setFormError("");
    try {
      if (formTarget?._id) {
        await updateNewspaperTemplate(formTarget._id, payload);
        setFeedback(`Updated template "${payload.name}".`);
      } else {
        await createNewspaperTemplate(payload);
        setFeedback(`Created custom template "${payload.name}".`);
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err?.response?.data?.message || "Unable to save newspaper template.");
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleDuplicate = async (tpl) => {
    setError("");
    setFeedback("");
    try {
      const copy = await duplicateNewspaperTemplate(tpl._id, {
        name: `${tpl.name} (Copy)`,
      });
      setPreviewTarget(null);
      setFeedback(`Created editable copy "${copy.name}".`);
      await loadData();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to duplicate template.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError("");
    try {
      await deleteNewspaperTemplate(deleteTarget._id);
      setFeedback(`Deleted template "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to delete template.");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleLaunchEditionWithTemplate = () => {
    if (!applyModalTemplate || !selectedEditionId) return;
    navigate(`/dashboard/editions/${selectedEditionId}/pages?templateId=${applyModalTemplate._id}`);
    setApplyModalTemplate(null);
  };

  const noActiveOrganization = !isOrgLoading && !activeOrganizationId;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#2A9D8F]">
            Print Layout System
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-[#0B132B] sm:text-3xl">
            Newspaper Templates
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Browse built-in broadsheet &amp; magazine blueprints or build reusable templates for{" "}
            <span className="font-semibold text-[#0B132B]">
              {activeOrganization?.name || "your newsroom"}
            </span>
            .
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0B132B] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#162347]"
          >
            <Plus className="h-4 w-4 text-[#2A9D8F]" />
            Create Template
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Total Templates</p>
          <p className="mt-1 text-2xl font-bold text-[#0B132B]">{stats.total}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Built-in Global</p>
          <p className="mt-1 text-2xl font-bold text-[#0B132B]">{stats.builtInCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Custom Organization</p>
          <p className="mt-1 text-2xl font-bold text-[#2A9D8F]">{stats.customCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Linked Edition Pages</p>
          <p className="mt-1 text-2xl font-bold text-slate-800">{stats.activePages}</p>
        </div>
      </div>

      {/* Feedback / Error Banners */}
      {feedback && (
        <div className="flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback("")}
            className="text-xs font-bold text-teal-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          <span>{error}</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => loadData()}
              className="text-xs font-bold text-rose-700 hover:underline"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => setError("")}
              className="text-xs font-bold text-rose-700 hover:underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Search, Filter & Sort Controls */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs md:grid-cols-12">
        <div className="relative md:col-span-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates by name or category..."
            aria-label="Search templates"
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-[#2A9D8F] focus:outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by category"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#2A9D8F] focus:outline-none"
          >
            <option value="All">All Categories</option>
            {TEMPLATE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            value={pageSize}
            onChange={(e) => setPageSize(e.target.value)}
            aria-label="Filter by page size"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#2A9D8F] focus:outline-none"
          >
            <option value="All">All Page Sizes</option>
            {TEMPLATE_PAGE_SIZES.map((sz) => (
              <option key={sz} value={sz}>
                {sz}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            value={orientation}
            onChange={(e) => setOrientation(e.target.value)}
            aria-label="Filter by orientation"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm capitalize focus:border-[#2A9D8F] focus:outline-none"
          >
            <option value="All">All Orientations</option>
            {TEMPLATE_ORIENTATIONS.map((ori) => (
              <option key={ori} value={ori}>
                {ori}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Sort templates"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#2A9D8F] focus:outline-none"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Templates Grid */}
      {loading ? (
        <div className="flex min-h-[280px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <LoadingSpinner label="Loading newspaper templates..." />
        </div>
      ) : noActiveOrganization ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <LayoutTemplate className="h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-base font-bold text-[#0B132B]">No active organization selected</h2>
          <p className="mt-1 max-w-md text-sm text-slate-500">
            Select an organization to load newspaper templates for that newsroom.
          </p>
        </div>
      ) : templates.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <LayoutTemplate className="h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-base font-bold text-[#0B132B]">No templates matched</h2>
          <p className="mt-1 max-w-md text-sm text-slate-500">
            Adjust your search or category filter, or create a fresh custom print template.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((tpl) => (
            <article
              key={tpl._id}
              data-testid={`template-card-${tpl.slug || tpl._id}`}
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:border-slate-300 hover:shadow-md"
            >
              {/* Scaled Layout Wireframe */}
              <div className="relative border-b border-slate-200 bg-slate-100/80 p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      tpl.isBuiltIn
                        ? "bg-[#0B132B] text-white"
                        : "border border-teal-200 bg-teal-50 text-teal-800"
                    }`}
                  >
                    {tpl.isBuiltIn ? (
                      <>
                        <Sparkles className="h-3 w-3 text-[#2A9D8F]" /> Built-in
                      </>
                    ) : (
                      "Custom Org"
                    )}
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 shadow-2xs">
                    {tpl.category}
                  </span>
                </div>

                <TemplateVisualPreview template={tpl} />
              </div>

              {/* Card Details */}
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-serif text-lg font-bold text-[#0B132B]">{tpl.name}</h2>
                  {Number(tpl.usageCount || 0) > 0 && (
                    <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                      {tpl.usageCount} page{tpl.usageCount === 1 ? "" : "s"}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 line-clamp-2 flex-1 text-xs leading-relaxed text-slate-600">
                  {tpl.description || "Configurable newspaper page blueprint."}
                </p>

                <div className="mt-4 flex flex-wrap gap-1.5 text-[11px] font-medium text-slate-600">
                  <span className="rounded-md bg-slate-100 px-2 py-1">{tpl.pageSize}</span>
                  <span className="rounded-md bg-slate-100 px-2 py-1 capitalize">
                    {tpl.orientation}
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-1">
                    {tpl.columns?.count || 3} cols
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-1">
                    {tpl.elements?.length || 0} zones
                  </span>
                </div>

                {/* Actions */}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5">
                  <button
                    type="button"
                    onClick={() => setPreviewTarget(tpl)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Preview
                  </button>

                  {canManage && editions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setApplyModalTemplate(tpl)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0B132B] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#162347]"
                    >
                      <Wand2 className="h-3.5 w-3.5 text-[#2A9D8F]" />
                      Use
                    </button>
                  )}

                  {canManage && (
                    <button
                      type="button"
                      onClick={() => handleDuplicate(tpl)}
                      title={tpl.isBuiltIn ? "Duplicate built-in to customize" : "Duplicate template"}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Duplicate
                    </button>
                  )}

                  {canManage && !tpl.isBuiltIn && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(tpl)}
                        aria-label={`Edit ${tpl.name}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(tpl)}
                        aria-label={`Delete ${tpl.name}`}
                        className="ml-auto inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Preview Modal */}
      <TemplatePreviewModal
        isOpen={Boolean(previewTarget)}
        template={previewTarget}
        canManage={canManage}
        onClose={() => setPreviewTarget(null)}
        onDuplicate={handleDuplicate}
        onEdit={handleOpenEdit}
        onApply={
          canManage && editions.length > 0
            ? (tpl) => {
                setPreviewTarget(null);
                setApplyModalTemplate(tpl);
              }
            : undefined
        }
        applyLabel="Apply to an Edition"
      />

      {/* Create / Edit Form Modal */}
      <TemplateFormModal
        isOpen={formOpen}
        initialTemplate={formTarget}
        isSubmitting={formSubmitting}
        error={formError}
        onClose={() => setFormOpen(false)}
        onSubmit={handleSubmitForm}
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Newspaper Template?"
        message={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.name}"? Templates currently in use by edition pages cannot be deleted.`
            : ""
        }
        confirmLabel="Delete Template"
        tone="danger"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* Quick Apply to Edition Modal */}
      {applyModalTemplate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="apply-edition-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h2 id="apply-edition-modal-title" className="font-serif text-lg font-bold text-[#0B132B]">
              Apply &ldquo;{applyModalTemplate.name}&rdquo; to Edition
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Select the edition whose Page Designer you want to open with this template ready.
            </p>
            <div className="mt-4">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Target Edition
              </label>
              <select
                value={selectedEditionId}
                onChange={(e) => setSelectedEditionId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#2A9D8F] focus:outline-none"
              >
                {editions.map((ed) => {
                  const editionId = ed.id || ed._id;
                  return (
                    <option key={editionId} value={editionId}>
                      {ed.name} ({ed.status})
                    </option>
                  );
                })}
              </select>
            </div>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setApplyModalTemplate(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleLaunchEditionWithTemplate}
                className="rounded-lg bg-[#0B132B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#162347]"
              >
                Open Page Designer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default NewspaperTemplatesPage;
