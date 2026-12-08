import { FileText, Image as ImageIcon, Square, Type } from "lucide-react";
import { getTemplateAspectRatio } from "../../utils/newspaperTemplateHelpers.js";

/**
 * Scaled miniature or detailed preview of a NewspaperTemplate layout.
 * Read-only: shows paper proportions, margins, column grid, masthead/header/footer,
 * and distinct zone types (article, image, text, shape).
 */
const TemplateVisualPreview = ({ template, detailed = false, className = "" }) => {
  const aspectRatio = getTemplateAspectRatio(template);
  const colsCount = Math.max(1, Math.min(12, Number(template?.columns?.count || 3)));
  const margins = template?.margins || { top: 15, right: 15, bottom: 15, left: 15 };
  const padX = Math.min(Math.max(Math.round((margins.left || 15) / 5), 2), 8);
  const padY = Math.min(Math.max(Math.round((margins.top || 15) / 5), 2), 8);
  const elements = template?.elements || [];

  return (
    <div
      className={`relative mx-auto flex flex-col overflow-hidden rounded border border-slate-300 bg-white shadow-sm ${
        detailed ? "max-h-[520px] w-full max-w-[380px]" : "max-h-[210px] w-full"
      } ${className}`}
      style={{ aspectRatio }}
    >
      {/* Paper margin & printable frame */}
      <div
        className="relative flex h-full w-full flex-col justify-between bg-[#fffdf9]"
        style={{ padding: `${padY}% ${padX}%` }}
      >
        {/* Top Masthead / Header chrome */}
        <div className="shrink-0 space-y-0.5">
          {template?.masthead?.enabled && (
            <div className="border-b-2 border-slate-900 pb-0.5 text-center">
              <p
                className={`truncate font-serif font-black tracking-wider text-slate-900 ${
                  detailed ? "text-xs" : "text-[7px]"
                }`}
              >
                {template.masthead.title || "MASTHEAD"}
              </p>
              {detailed && template.masthead.tagline && (
                <p className="truncate text-[9px] text-slate-500">{template.masthead.tagline}</p>
              )}
            </div>
          )}

          {template?.header?.enabled && (
            <div className="flex items-center justify-between border-b border-slate-300 pb-0.5 text-slate-700">
              <span className={`truncate font-bold uppercase tracking-wide ${detailed ? "text-[10px]" : "text-[6px]"}`}>
                {template.header.title || "SECTION"}
              </span>
              {template.header.showDate && (
                <span className={`${detailed ? "text-[9px]" : "text-[5px]"} text-slate-400`}>
                  EDITION DATE
                </span>
              )}
            </div>
          )}
        </div>

        {/* Column guides + Zone Elements Canvas */}
        <div className="relative my-1 flex-1 overflow-hidden border border-dashed border-slate-200/90 bg-white/70">
          {/* Background Column Grid Overlay */}
          <div
            className="pointer-events-none absolute inset-0 grid opacity-35"
            style={{
              gridTemplateColumns: `repeat(${colsCount}, minmax(0, 1fr))`,
              gap: `${Math.max(2, Number(template?.columns?.gap || 6) / 2)}px`,
            }}
          >
            {Array.from({ length: colsCount }).map((_, idx) => (
              <div key={idx} className="h-full border-x border-slate-200/80 bg-slate-50/40" />
            ))}
          </div>

          {/* Zone Blocks */}
          {elements.map((el, idx) => {
            const pos = el.position || { x: 0, y: 0, width: 30, height: 25 };
            const baseStyle = {
              left: `${pos.x}%`,
              top: `${pos.y}%`,
              width: `${pos.width}%`,
              height: `${pos.height}%`,
              zIndex: el.zIndex || 1,
            };

            if (el.type === "shape") {
              const isLine = el.shape?.shapeType === "line";
              return (
                <div
                  key={el.zoneId || idx}
                  style={{
                    ...baseStyle,
                    backgroundColor: isLine ? el.shape?.borderColor || "#0f172a" : el.shape?.fillColor || "#f8fafc",
                    borderColor: el.shape?.borderColor || "#cbd5e1",
                    borderWidth: isLine ? 0 : `${el.shape?.borderWidth ?? 1}px`,
                    borderStyle: isLine ? "none" : "solid",
                    borderRadius: el.shape?.shapeType === "circle" ? "9999px" : "2px",
                  }}
                  className="absolute"
                  title={el.zoneLabel || "Shape zone"}
                />
              );
            }

            if (el.type === "image") {
              return (
                <div
                  key={el.zoneId || idx}
                  style={baseStyle}
                  className="absolute flex flex-col items-center justify-center overflow-hidden rounded-[2px] border border-teal-500/60 bg-teal-50/90 p-0.5 text-teal-800"
                  title={el.zoneLabel || "Image zone"}
                >
                  <ImageIcon className={detailed ? "h-4 w-4 text-teal-600" : "h-2.5 w-2.5 text-teal-600"} />
                  {detailed && (
                    <span className="mt-0.5 line-clamp-1 text-center text-[9px] font-semibold">
                      {el.zoneLabel || el.image?.caption || "Image"}
                    </span>
                  )}
                </div>
              );
            }

            if (el.type === "text") {
              return (
                <div
                  key={el.zoneId || idx}
                  style={baseStyle}
                  className="absolute flex items-center overflow-hidden rounded-[2px] border border-amber-400/70 bg-amber-50/90 px-1 text-amber-900"
                  title={el.zoneLabel || "Text block"}
                >
                  {detailed ? (
                    <span className="line-clamp-2 text-[9px] font-medium leading-tight">
                      <Type className="mr-1 inline h-2.5 w-2.5 text-amber-600" />
                      {el.text?.content || el.zoneLabel || "Text Zone"}
                    </span>
                  ) : (
                    <div className="h-1 w-4/5 rounded-full bg-amber-500/60" />
                  )}
                </div>
              );
            }

            // Default: Article zone
            return (
              <div
                key={el.zoneId || idx}
                style={baseStyle}
                className="absolute flex flex-col justify-start overflow-hidden rounded-[2px] border border-[#0B132B]/25 bg-slate-100/90 p-1 text-slate-800"
                title={el.zoneLabel || "Article zone"}
              >
                {detailed ? (
                  <>
                    <div className="flex items-center gap-1 text-[9px] font-bold text-[#0B132B]">
                      <FileText className="h-2.5 w-2.5 shrink-0 text-[#2A9D8F]" />
                      <span className="truncate">{el.zoneLabel || "Article Zone"}</span>
                    </div>
                    <div className="mt-1 space-y-0.5 opacity-60">
                      <div className="h-1 w-full rounded bg-slate-400" />
                      <div className="h-1 w-5/6 rounded bg-slate-300" />
                      <div className="h-1 w-4/6 rounded bg-slate-300" />
                    </div>
                  </>
                ) : (
                  <div className="space-y-0.5">
                    <div className="h-1 w-4/5 rounded bg-[#0B132B]/65" />
                    <div className="h-0.5 w-full rounded bg-slate-400/60" />
                    <div className="h-0.5 w-3/4 rounded bg-slate-300/70" />
                  </div>
                )}
              </div>
            );
          })}

          {elements.length === 0 && (
            <div className="flex h-full items-center justify-center text-[10px] text-slate-400">
              <Square className="mr-1 h-3 w-3" /> Blank Grid
            </div>
          )}
        </div>

        {/* Footer chrome */}
        {template?.footer?.enabled && (
          <div className="flex shrink-0 items-center justify-between border-t border-slate-300 pt-0.5 text-slate-500">
            <span className={`truncate ${detailed ? "text-[9px]" : "text-[5px]"}`}>
              {template.footer.leftText || "Pressora"}
            </span>
            {template.footer.showPageNumber && (
              <span className={detailed ? "text-[9px]" : "text-[5px]"}>Page 1</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default TemplateVisualPreview;
