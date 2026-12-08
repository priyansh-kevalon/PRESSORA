import { Copy, Edit3, Layers, LayoutGrid, Printer, Sparkles, X } from "lucide-react";
import TemplateVisualPreview from "./TemplateVisualPreview.jsx";
import { getTemplateZoneSummary } from "../../utils/newspaperTemplateHelpers.js";

const TemplatePreviewModal = ({
  isOpen,
  template,
  canManage = false,
  onClose,
  onDuplicate,
  onEdit,
  onApply,
  applyLabel = "Apply to Designer Page",
}) => {
  if (!isOpen || !template) return null;

  const zoneSummary = getTemplateZoneSummary(template);
  const margins = template.margins || { top: 15, right: 15, bottom: 15, left: 15 };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="template-preview-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  template.isBuiltIn
                    ? "bg-[#0B132B] text-white"
                    : "bg-teal-50 text-teal-800 border border-teal-200"
                }`}
              >
                {template.isBuiltIn ? (
                  <>
                    <Sparkles className="h-3 w-3 text-[#2A9D8F]" /> Built-in Global
                  </>
                ) : (
                  "Organization Template"
                )}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                {template.category}
              </span>
              {Number(template.usageCount || 0) > 0 && (
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                  Used in {template.usageCount} page{template.usageCount === 1 ? "" : "s"}
                </span>
              )}
            </div>
            <h2 id="template-preview-title" className="mt-2 truncate text-xl font-bold text-[#0B132B]">
              {template.name}
            </h2>
            {template.description && (
              <p className="mt-1 text-sm text-slate-600">{template.description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close template preview"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 md:grid-cols-12">
          {/* Left: Scaled Read-Only Preview */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-100/80 p-5 md:col-span-6">
            <TemplateVisualPreview template={template} detailed />
            <p className="mt-3 text-center text-xs text-slate-500">
              Read-only blueprint preview. Applying copies structure without binding live articles.
            </p>
          </div>

          {/* Right: Detailed Specs */}
          <div className="space-y-4 md:col-span-6">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Printer className="h-3.5 w-3.5 text-[#2A9D8F]" /> Page & Print Geometry
              </h3>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Page Size</dt>
                  <dd className="font-semibold text-[#0B132B]">
                    {template.pageSize}
                    {template.pageSize === "CUSTOM" && template.customDimensions
                      ? ` (${template.customDimensions.widthMm}×${template.customDimensions.heightMm}mm)`
                      : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Orientation</dt>
                  <dd className="font-semibold capitalize text-[#0B132B]">{template.orientation}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Column Grid</dt>
                  <dd className="font-semibold text-[#0B132B]">
                    {template.columns?.count || 3} cols • {template.columns?.gap ?? 6}mm gap
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Margins (T / R / B / L)</dt>
                  <dd className="font-semibold text-[#0B132B]">
                    {margins.top} / {margins.right} / {margins.bottom} / {margins.left} mm
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <LayoutGrid className="h-3.5 w-3.5 text-[#2A9D8F]" /> Layout Zones Breakdown
              </h3>
              <div className="mt-3 grid grid-cols-2 gap-2.5 text-sm sm:grid-cols-4">
                <div className="rounded-lg bg-slate-50 p-2.5 text-center">
                  <p className="text-lg font-bold text-[#0B132B]">{zoneSummary.article}</p>
                  <p className="text-xs text-slate-500">Article Zones</p>
                </div>
                <div className="rounded-lg bg-teal-50/70 p-2.5 text-center">
                  <p className="text-lg font-bold text-teal-800">{zoneSummary.image}</p>
                  <p className="text-xs text-teal-700">Image Zones</p>
                </div>
                <div className="rounded-lg bg-amber-50/80 p-2.5 text-center">
                  <p className="text-lg font-bold text-amber-800">{zoneSummary.text}</p>
                  <p className="text-xs text-amber-700">Text Blocks</p>
                </div>
                <div className="rounded-lg bg-slate-100 p-2.5 text-center">
                  <p className="text-lg font-bold text-slate-700">{zoneSummary.shape}</p>
                  <p className="text-xs text-slate-500">Shapes/Rules</p>
                </div>
              </div>
              {template.elements?.length > 0 && (
                <ul className="mt-3 max-h-36 space-y-1.5 overflow-y-auto pr-1 text-xs text-slate-600">
                  {template.elements.map((el, idx) => (
                    <li
                      key={el.zoneId || idx}
                      className="flex items-center justify-between rounded-md border border-slate-100 bg-slate-50/70 px-2.5 py-1.5"
                    >
                      <span className="truncate font-medium text-slate-800">
                        {el.zoneLabel || `${el.type} zone #${idx + 1}`}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-slate-500">
                        {el.type} • {Math.round(el.position?.width || 0)}%×{Math.round(el.position?.height || 0)}%
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Layers className="h-3.5 w-3.5 text-[#2A9D8F]" /> Masthead, Header & Footer
              </h3>
              <ul className="mt-2.5 space-y-1.5">
                <li>
                  <strong className="text-slate-800">Masthead:</strong>{" "}
                  {template.masthead?.enabled
                    ? `"${template.masthead.title || "Enabled"}"`
                    : "Disabled"}
                </li>
                <li>
                  <strong className="text-slate-800">Section Header:</strong>{" "}
                  {template.header?.enabled
                    ? `"${template.header.title || "Enabled"}"${template.header.showDate ? " (with date)" : ""}`
                    : "Disabled"}
                </li>
                <li>
                  <strong className="text-slate-800">Footer:</strong>{" "}
                  {template.footer?.enabled
                    ? `"${template.footer.leftText || "Footer enabled"}"${template.footer.showPageNumber ? " (with page #)" : ""}`
                    : "Disabled"}
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            {canManage && onDuplicate && (
              <button
                type="button"
                onClick={() => onDuplicate(template)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100"
              >
                <Copy className="h-4 w-4 text-slate-600" />
                {template.isBuiltIn ? "Duplicate to Customize" : "Duplicate"}
              </button>
            )}
            {canManage && !template.isBuiltIn && onEdit && (
              <button
                type="button"
                onClick={() => onEdit(template)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-600 bg-teal-50 px-3.5 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-100"
              >
                <Edit3 className="h-4 w-4" />
                Edit Template
              </button>
            )}
            {onApply && (
              <button
                type="button"
                onClick={() => onApply(template)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#162347]"
              >
                {applyLabel}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TemplatePreviewModal;
