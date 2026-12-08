import { useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import TemplateVisualPreview from "./TemplateVisualPreview.jsx";
import {
  TEMPLATE_CATEGORIES,
  TEMPLATE_ORIENTATIONS,
  TEMPLATE_PAGE_SIZES,
  buildEmptyTemplateDraft,
} from "../../utils/newspaperTemplateHelpers.js";

const DEFAULT_ZONE_TEMPLATES = {
  article: () => ({
    zoneId: `zone-article-${Date.now()}`,
    zoneLabel: "Article Zone",
    type: "article",
    position: { x: 4, y: 8, width: 45, height: 42 },
    zIndex: 2,
    typography: {
      fontFamily: "Georgia, serif",
      fontSize: 13,
      fontWeight: "normal",
      color: "#111827",
      alignment: "left",
      lineHeight: 1.45,
    },
  }),
  image: () => ({
    zoneId: `zone-image-${Date.now()}`,
    zoneLabel: "Photo Zone",
    type: "image",
    position: { x: 52, y: 8, width: 44, height: 34 },
    zIndex: 2,
    image: {
      url: "",
      caption: "Image placeholder",
      altText: "Image placeholder",
      fit: "cover",
      cropPosition: "center",
    },
  }),
  text: () => ({
    zoneId: `zone-text-${Date.now()}`,
    zoneLabel: "Section Callout",
    type: "text",
    position: { x: 4, y: 2, width: 92, height: 7 },
    zIndex: 2,
    text: {
      content: "SECTION HIGHLIGHT",
      typography: {
        fontFamily: "Inter, sans-serif",
        fontSize: 12,
        fontWeight: "bold",
        color: "#0B132B",
        alignment: "left",
        lineHeight: 1.3,
      },
    },
  }),
  shape: () => ({
    zoneId: `zone-shape-${Date.now()}`,
    zoneLabel: "Divider Rule",
    type: "shape",
    position: { x: 2, y: 52, width: 96, height: 1 },
    zIndex: 1,
    shape: {
      shapeType: "line",
      fillColor: "transparent",
      borderColor: "#0f172a",
      borderWidth: 2,
    },
  }),
};

const TemplateFormModal = ({
  isOpen,
  initialTemplate = null,
  isSubmitting = false,
  error = "",
  onClose,
  onSubmit,
}) => {
  const [form, setForm] = useState(buildEmptyTemplateDraft);
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setLocalError("");
    if (initialTemplate) {
      const defaults = buildEmptyTemplateDraft();
      setForm({
        ...defaults,
        ...initialTemplate,
        customDimensions: initialTemplate.customDimensions || { widthMm: 210, heightMm: 297 },
        margins: initialTemplate.margins || defaults.margins,
        columns: initialTemplate.columns || defaults.columns,
        masthead: initialTemplate.masthead || defaults.masthead,
        header: initialTemplate.header || defaults.header,
        footer: initialTemplate.footer || defaults.footer,
        elements: (initialTemplate.elements || []).map((el) => ({
          ...el,
          position: { ...(el.position || { x: 0, y: 0, width: 30, height: 25 }) },
        })),
      });
    } else {
      setForm(buildEmptyTemplateDraft());
    }
  }, [isOpen, initialTemplate]);

  if (!isOpen) return null;

  const isEditing = Boolean(initialTemplate?._id);

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleNestedChange = (group, field, value) => {
    setForm((prev) => ({
      ...prev,
      [group]: {
        ...(prev[group] || {}),
        [field]: value,
      },
    }));
  };

  const handleAddZone = (zoneType) => {
    const builder = DEFAULT_ZONE_TEMPLATES[zoneType];
    if (!builder) return;
    setForm((prev) => ({
      ...prev,
      elements: [...(prev.elements || []), builder()],
    }));
  };

  const handleUpdateZone = (index, updater) => {
    setForm((prev) => ({
      ...prev,
      elements: prev.elements.map((el, idx) => (idx === index ? updater(el) : el)),
    }));
  };

  const handleRemoveZone = (index) => {
    setForm((prev) => ({
      ...prev,
      elements: prev.elements.filter((_, idx) => idx !== index),
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setLocalError("");
    if (!String(form.name || "").trim()) {
      setLocalError("Template name is required.");
      return;
    }

    onSubmit({
      name: form.name.trim(),
      description: String(form.description || "").trim(),
      category: form.category,
      pageSize: form.pageSize,
      orientation: form.orientation,
      customDimensions: form.pageSize === "CUSTOM" ? form.customDimensions : undefined,
      margins: form.margins,
      columns: form.columns,
      masthead: form.masthead,
      header: form.header,
      footer: form.footer,
      elements: form.elements,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="template-form-title"
    >
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="template-form-title" className="text-lg font-bold text-[#0B132B]">
              {isEditing ? "Edit Newspaper Template" : "Create Newspaper Template"}
            </h2>
            <p className="text-xs text-slate-500">
              Configure paper dimensions, columns, margins, chrome, and reusable layout zones.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close template form"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {(localError || error) && (
          <div className="mx-6 mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
            {localError || error}
          </div>
        )}

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 lg:grid-cols-12">
          {/* Left Form Controls */}
          <div className="space-y-5 lg:col-span-8">
            {/* Basic Info */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Template Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => handleFieldChange("name", e.target.value)}
                  placeholder="e.g., Sunday Metro Front Spread"
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#2A9D8F] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => handleFieldChange("description", e.target.value)}
                  placeholder="Describe intended section, balance, and visual cadence..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#2A9D8F] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => handleFieldChange("category", e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#2A9D8F] focus:outline-none"
                >
                  {TEMPLATE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Page Size</label>
                  <select
                    value={form.pageSize}
                    onChange={(e) => handleFieldChange("pageSize", e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#2A9D8F] focus:outline-none"
                  >
                    {TEMPLATE_PAGE_SIZES.map((sz) => (
                      <option key={sz} value={sz}>
                        {sz}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Orientation</label>
                  <select
                    value={form.orientation}
                    onChange={(e) => handleFieldChange("orientation", e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm capitalize focus:border-[#2A9D8F] focus:outline-none"
                  >
                    {TEMPLATE_ORIENTATIONS.map((ori) => (
                      <option key={ori} value={ori}>
                        {ori}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {form.pageSize === "CUSTOM" && (
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Width (mm)</label>
                  <input
                    type="number"
                    min={100}
                    max={1000}
                    value={form.customDimensions?.widthMm ?? 210}
                    onChange={(e) =>
                      handleNestedChange("customDimensions", "widthMm", Number(e.target.value))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Height (mm)</label>
                  <input
                    type="number"
                    min={100}
                    max={1500}
                    value={form.customDimensions?.heightMm ?? 297}
                    onChange={(e) =>
                      handleNestedChange("customDimensions", "heightMm", Number(e.target.value))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            )}

            {/* Columns & Margins */}
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-6">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Columns</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={form.columns?.count ?? 3}
                  onChange={(e) => handleNestedChange("columns", "count", Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Gutter (mm)</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={form.columns?.gap ?? 6}
                  onChange={(e) => handleNestedChange("columns", "gap", Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
              {["top", "right", "bottom", "left"].map((side) => (
                <div key={side}>
                  <label className="mb-1 block text-xs font-semibold capitalize text-slate-600">
                    {side} (mm)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.margins?.[side] ?? 15}
                    onChange={(e) => handleNestedChange("margins", side, Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
              ))}
            </div>

            {/* Masthead, Header & Footer Toggles */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-3">
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(form.masthead?.enabled)}
                    onChange={(e) => handleNestedChange("masthead", "enabled", e.target.checked)}
                  />
                  Enable Masthead
                </label>
                {form.masthead?.enabled && (
                  <>
                    <input
                      type="text"
                      placeholder="Masthead title"
                      value={form.masthead?.title || ""}
                      onChange={(e) => handleNestedChange("masthead", "title", e.target.value)}
                      className="w-full rounded border border-slate-300 px-2.5 py-1 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Tagline"
                      value={form.masthead?.tagline || ""}
                      onChange={(e) => handleNestedChange("masthead", "tagline", e.target.value)}
                      className="w-full rounded border border-slate-300 px-2.5 py-1 text-xs"
                    />
                  </>
                )}
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(form.header?.enabled)}
                    onChange={(e) => handleNestedChange("header", "enabled", e.target.checked)}
                  />
                  Enable Section Header
                </label>
                {form.header?.enabled && (
                  <>
                    <input
                      type="text"
                      placeholder="Section header title"
                      value={form.header?.title || ""}
                      onChange={(e) => handleNestedChange("header", "title", e.target.value)}
                      className="w-full rounded border border-slate-300 px-2.5 py-1 text-xs"
                    />
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
                      <input
                        type="checkbox"
                        checked={Boolean(form.header?.showDate)}
                        onChange={(e) => handleNestedChange("header", "showDate", e.target.checked)}
                      />
                      Show edition date
                    </label>
                  </>
                )}
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(form.footer?.enabled)}
                    onChange={(e) => handleNestedChange("footer", "enabled", e.target.checked)}
                  />
                  Enable Footer
                </label>
                {form.footer?.enabled && (
                  <>
                    <input
                      type="text"
                      placeholder="Footer label"
                      value={form.footer?.leftText || ""}
                      onChange={(e) => handleNestedChange("footer", "leftText", e.target.value)}
                      className="w-full rounded border border-slate-300 px-2.5 py-1 text-xs"
                    />
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
                      <input
                        type="checkbox"
                        checked={Boolean(form.footer?.showPageNumber)}
                        onChange={(e) =>
                          handleNestedChange("footer", "showPageNumber", e.target.checked)
                        }
                      />
                      Show page number
                    </label>
                  </>
                )}
              </div>
            </div>

            {/* Zones Builder */}
            <div className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0B132B]">
                    Layout Zones ({form.elements?.length || 0})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Define reusable article, image, text, and divider placement zones (% of printable area).
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {["article", "image", "text", "shape"].map((zType) => (
                    <button
                      key={zType}
                      type="button"
                      onClick={() => handleAddZone(zType)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold capitalize text-slate-700 hover:bg-slate-50"
                    >
                      <Plus className="h-3.5 w-3.5 text-[#2A9D8F]" />
                      {zType}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 max-h-56 space-y-2.5 overflow-y-auto pr-1">
                {(form.elements || []).map((el, idx) => (
                  <div
                    key={el.zoneId || idx}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-[#0B132B] px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                          {el.type}
                        </span>
                        <input
                          type="text"
                          value={el.zoneLabel || ""}
                          onChange={(e) =>
                            handleUpdateZone(idx, (prev) => ({
                              ...prev,
                              zoneLabel: e.target.value,
                            }))
                          }
                          placeholder="Zone label"
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveZone(idx)}
                        aria-label={`Remove zone ${idx + 1}`}
                        className="rounded p-1 text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-2 grid grid-cols-4 gap-2">
                      {["x", "y", "width", "height"].map((coord) => (
                        <label key={coord} className="block text-[10px] font-semibold uppercase text-slate-500">
                          {coord} %
                          <input
                            type="number"
                            min={coord === "width" || coord === "height" ? 1 : 0}
                            max={100}
                            value={el.position?.[coord] ?? 0}
                            onChange={(e) =>
                              handleUpdateZone(idx, (prev) => ({
                                ...prev,
                                position: {
                                  ...(prev.position || {}),
                                  [coord]: Number(e.target.value),
                                },
                              }))
                            }
                            className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
                          />
                        </label>
                      ))}
                    </div>

                    {el.type === "text" && (
                      <input
                        type="text"
                        placeholder="Placeholder / banner text"
                        value={el.text?.content || ""}
                        onChange={(e) =>
                          handleUpdateZone(idx, (prev) => ({
                            ...prev,
                            text: { ...(prev.text || {}), content: e.target.value },
                          }))
                        }
                        className="mt-2 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Live Preview */}
          <div className="lg:col-span-4">
            <div className="sticky top-0 rounded-xl border border-slate-200 bg-slate-100/80 p-4">
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-600">
                Live Template Blueprint
              </p>
              <TemplateVisualPreview template={form} detailed />
              <div className="mt-3 text-center text-xs text-slate-500">
                {form.pageSize} • {form.orientation} • {form.columns?.count || 3} columns
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-[#0B132B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#162347] disabled:opacity-60"
          >
            {isSubmitting ? "Saving..." : isEditing ? "Save Changes" : "Create Template"}
          </button>
        </div>
      </form>
    </div>
  );
};

export default TemplateFormModal;
