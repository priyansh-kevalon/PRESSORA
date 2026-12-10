import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  Image as ImageIcon,
  LayoutGrid,
  Sparkles,
  Square,
  Trash2,
  Type,
  Wand2,
} from "lucide-react";
import {
  NEWSPAPER_LAYOUT_PRESETS,
  detectElementOverlaps,
  getColumnTracks,
  getPrintableBounds,
  wouldCollide,
} from "../../utils/newspaperLayoutPresets.js";
import SafeMediaImage from "../common/SafeMediaImage.jsx";

const DEFAULT_TYPO = {
  fontFamily: "Arial",
  fontSize: 16,
  fontWeight: "normal",
  color: "#111827",
  textAlign: "left",
  lineHeight: 1.4,
};

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const round1 = (n) => Math.round(Number(n || 0) * 10) / 10;

const HANDLE_CURSORS = {
  nw: "nwse-resize",
  ne: "nesw-resize",
  se: "nwse-resize",
  sw: "nesw-resize",
};

const HANDLE_POSITIONS = {
  nw: "-top-1.5 -left-1.5",
  ne: "-top-1.5 -right-1.5",
  se: "-bottom-1.5 -right-1.5",
  sw: "-bottom-1.5 -left-1.5",
};

const NewspaperDesignerCanvas = ({
  activePage,
  canvasAspect,
  canEdit,
  selectedElementId,
  onSelectElement,
  articleOptions,
  preventOverlap,
  onTogglePreventOverlap,
  onAddElement,
  onDuplicateElement,
  onRemoveElement,
  onMoveLayer,
  onCommitElementPosition,
  onAutoArrange,
  onApplyPreset,
  onCollisionBlocked,
  renderArticleCard,
}) => {
  const canvasRef = useRef(null);
  const [interaction, setInteraction] = useState(null);
  const [selectedPresetId, setSelectedPresetId] = useState("");

  const elements = activePage?.elements || [];
  const bounds = activePage ? getPrintableBounds(activePage) : null;
  const columnTracks = activePage ? getColumnTracks(activePage) : [];
  const { collidingIds } = detectElementOverlaps(elements);

  useEffect(() => {
    if (!interaction) return undefined;

    const handleMouseMove = (event) => {
      const canvasEl = canvasRef.current;
      if (!canvasEl) return;
      const rect = canvasEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const dxPct = ((event.clientX - interaction.startClientX) / rect.width) * 100;
      const dyPct = ((event.clientY - interaction.startClientY) / rect.height) * 100;
      const orig = interaction.origPosition;

      let nextPos = { ...orig };

      if (interaction.mode === "drag") {
        nextPos.x = round1(clamp(orig.x + dxPct, 0, 100 - orig.width));
        nextPos.y = round1(clamp(orig.y + dyPct, 0, 100 - orig.height));
      } else {
        const dir = interaction.handle;
        let left = orig.x;
        let top = orig.y;
        let right = orig.x + orig.width;
        let bottom = orig.y + orig.height;
        const minSize = 4;

        if (dir.includes("w")) {
          left = clamp(orig.x + dxPct, 0, right - minSize);
        }
        if (dir.includes("e")) {
          right = clamp(orig.x + orig.width + dxPct, left + minSize, 100);
        }
        if (dir.includes("n")) {
          top = clamp(orig.y + dyPct, 0, bottom - minSize);
        }
        if (dir.includes("s")) {
          bottom = clamp(orig.y + orig.height + dyPct, top + minSize, 100);
        }

        nextPos = {
          x: round1(left),
          y: round1(top),
          width: round1(Math.max(minSize, right - left)),
          height: round1(Math.max(minSize, bottom - top)),
        };
      }

      setInteraction((prev) => (prev ? { ...prev, previewPos: nextPos } : null));
    };

    const handleMouseUp = () => {
      if (interaction.previewPos) {
        const moved =
          Math.abs(interaction.previewPos.x - interaction.origPosition.x) >= 0.2 ||
          Math.abs(interaction.previewPos.y - interaction.origPosition.y) >= 0.2 ||
          Math.abs(interaction.previewPos.width - interaction.origPosition.width) >= 0.2 ||
          Math.abs(interaction.previewPos.height - interaction.origPosition.height) >= 0.2;

        if (moved) {
          const hit = preventOverlap
            ? wouldCollide(elements, interaction.cid, interaction.previewPos)
            : null;
          if (hit) {
            onCollisionBlocked?.(
              "Element overlap prevented. Disable 'Prevent Overlap' to intentionally overlap blocks."
            );
          } else {
            onCommitElementPosition(interaction.cid, interaction.previewPos);
          }
        }
      }
      setInteraction(null);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [
    elements,
    interaction,
    onCollisionBlocked,
    onCommitElementPosition,
    preventOverlap,
  ]);

  const startDrag = (event, el) => {
    if (!canEdit || event.button !== 0) return;
    event.stopPropagation();
    onSelectElement(el._cid);
    setInteraction({
      mode: "drag",
      cid: el._cid,
      startClientX: event.clientX,
      startClientY: event.clientY,
      origPosition: { ...el.position },
      previewPos: { ...el.position },
    });
  };

  const startResize = (event, el, handle) => {
    if (!canEdit || event.button !== 0) return;
    event.stopPropagation();
    onSelectElement(el._cid);
    setInteraction({
      mode: "resize",
      handle,
      cid: el._cid,
      startClientX: event.clientX,
      startClientY: event.clientY,
      origPosition: { ...el.position },
      previewPos: { ...el.position },
    });
  };

  const handleApplySelectedPreset = (presetId) => {
    setSelectedPresetId(presetId);
    if (!presetId) return;
    onApplyPreset?.(presetId);
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-[#0B132B]">Canvas</h2>
          <p className="text-[11px] text-slate-500">
            {activePage
              ? `${activePage.name} • ${activePage.orientation} • ${activePage.pageSize} • ${activePage.columns?.count || 1} cols`
              : "Select or create a page to begin"}
          </p>
        </div>

        {activePage && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => onAddElement("article")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-white disabled:opacity-40"
            >
              <FileText className="h-3.5 w-3.5 text-blue-700" />
              Article
            </button>
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => onAddElement("image")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-white disabled:opacity-40"
            >
              <ImageIcon className="h-3.5 w-3.5 text-emerald-700" />
              Image
            </button>
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => onAddElement("text")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-white disabled:opacity-40"
            >
              <Type className="h-3.5 w-3.5 text-indigo-700" />
              Text
            </button>
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => onAddElement("shape")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-white disabled:opacity-40"
            >
              <Square className="h-3.5 w-3.5 text-amber-700" />
              Shape
            </button>
          </div>
        )}
      </div>

      {/* Layout Toolbar: Presets, Overlap Guard, Clean Spacing */}
      {activePage && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 font-semibold text-[#0B132B]">
              <LayoutGrid className="h-3.5 w-3.5 text-[#2A9D8F]" />
              Preset:
            </span>
            <select
              aria-label="Apply layout preset"
              disabled={!canEdit}
              value={selectedPresetId}
              onChange={(e) => handleApplySelectedPreset(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 outline-none focus:border-[#2A9D8F] disabled:opacity-50"
            >
              <option value="">Choose layout preset...</option>
              {NEWSPAPER_LAYOUT_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={preventOverlap}
                onChange={(e) => onTogglePreventOverlap(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-[#0B132B]"
              />
              <span>Prevent overlap</span>
            </label>

            {collidingIds.size > 0 && (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                  <AlertTriangle className="h-3 w-3" />
                  Overlap detected
                </span>
                {canEdit && (
                  <button
                    type="button"
                    onClick={onAutoArrange}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0B132B] px-2 py-1 text-[10px] font-semibold text-white hover:bg-[#132043]"
                  >
                    <Wand2 className="h-3 w-3" />
                    Auto-space
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {!activePage ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
          <Sparkles className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-700">No page selected</p>
          <p className="mt-1 text-xs text-slate-500">
            Create a page from the left panel, then add article, image, text, and shape elements.
          </p>
        </div>
      ) : (
        <div className="mt-4 overflow-auto rounded-xl bg-slate-100 p-4">
          <div className="mx-auto w-full max-w-[860px]">
            <div
              ref={canvasRef}
              data-testid="designer-canvas"
              className="relative mx-auto w-full select-none overflow-hidden rounded-sm border border-slate-300 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.12)]"
              style={{ aspectRatio: `${canvasAspect}` }}
              onClick={() => onSelectElement(null)}
            >
              {/* Margin guides */}
              {bounds && (
                <div
                  className="pointer-events-none absolute border border-dashed border-sky-200"
                  style={{
                    left: `${bounds.left}%`,
                    top: `${bounds.top}%`,
                    right: `${bounds.right}%`,
                    bottom: `${bounds.bottom}%`,
                  }}
                />
              )}

              {/* Exact Column + Gutter Tracks */}
              {columnTracks.map((track) => (
                <div
                  key={`col-track-${track.index}`}
                  className="pointer-events-none absolute border-x border-dashed border-slate-200/80"
                  style={{
                    left: `${track.x}%`,
                    width: `${track.width}%`,
                    top: `${bounds?.top || 0}%`,
                    bottom: `${bounds?.bottom || 0}%`,
                  }}
                />
              ))}

              {/* Empty page state inside canvas */}
              {elements.length === 0 && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                  <div className="max-w-xs rounded-2xl border border-dashed border-slate-300 bg-white/95 p-5 text-center shadow-2xs">
                    <LayoutGrid className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-xs font-semibold text-[#0B132B]">
                      Empty Page Canvas
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Add one or more articles, images, or notes above, or choose a newspaper layout preset to begin.
                    </p>
                  </div>
                </div>
              )}

              {elements.map((el) => {
                const selected = el._cid === selectedElementId;
                const isDraggingThis = interaction?.cid === el._cid;
                const effectivePos =
                  isDraggingThis && interaction?.previewPos
                    ? interaction.previewPos
                    : el.position;
                const isColliding = collidingIds.has(el._cid);

                const commonStyle = {
                  left: `${effectivePos.x}%`,
                  top: `${effectivePos.y}%`,
                  width: `${effectivePos.width}%`,
                  height: `${effectivePos.height}%`,
                  zIndex: selected ? Math.max(el.zIndex || 1, 50) : el.zIndex || 1,
                  backgroundColor:
                    el.type === "shape"
                      ? el.shape?.shapeType === "line"
                        ? "transparent"
                        : el.shape?.fillColor || "#E5E7EB"
                      : el.type === "text"
                        ? "rgba(255,255,255,0.92)"
                        : el.type === "article"
                          ? "#F8FAFC"
                          : "#F1F5F9",
                  border:
                    el.type === "shape"
                      ? el.shape?.shapeType === "line"
                        ? "none"
                        : `${el.shape?.borderWidth ?? 1}px solid ${el.shape?.borderColor || "#111827"}`
                      : "1px solid rgba(148,163,184,0.7)",
                  borderRadius:
                    el.type === "shape" && el.shape?.shapeType === "circle"
                      ? "9999px"
                      : "2px",
                };

                const wrapperClass = `absolute ${
                  canEdit ? "cursor-move" : "cursor-pointer"
                } ${
                  selected
                    ? "ring-2 ring-[#2A9D8F] ring-offset-1 shadow-md"
                    : isColliding
                      ? "ring-2 ring-amber-400"
                      : "ring-1 ring-slate-300/70 hover:ring-slate-400"
                }`;

                let innerContent = null;
                if (el.type === "shape") {
                  innerContent =
                    el.shape?.shapeType === "line" ? (
                      <div
                        className="absolute top-1/2 left-0 right-0 border-t"
                        style={{
                          borderColor: el.shape?.borderColor || "#111827",
                          borderTopWidth: `${Math.max(1, el.shape?.borderWidth || 1)}px`,
                        }}
                      />
                    ) : null;
                } else if (el.type === "image") {
                  innerContent = (
                    <>
                      {el.image?.url ? (
                        <SafeMediaImage
                          src={el.image.url}
                          alt={el.image?.altText || "Page image"}
                          className="h-full w-full pointer-events-none"
                          style={{
                            objectFit: el.image?.fit || "cover",
                            objectPosition: el.image?.cropPosition || "center",
                          }}
                          fallback={
                            <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-slate-50 text-slate-400">
                              <ImageIcon className="h-5 w-5" />
                              <span className="text-[10px] font-medium">
                                Image unavailable
                              </span>
                            </div>
                          }
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-slate-400">
                          <ImageIcon className="h-5 w-5" />
                          <span className="text-[10px] font-medium">Select image</span>
                        </div>
                      )}
                      {el.image?.caption && (
                        <div className="absolute inset-x-0 bottom-0 bg-white/90 px-1 py-0.5 text-[8px] text-slate-600 truncate">
                          {el.image.caption}
                        </div>
                      )}
                    </>
                  );
                } else if (el.type === "text") {
                  const t = { ...DEFAULT_TYPO, ...(el.text?.typography || {}) };
                  innerContent = (
                    <div
                      className="h-full w-full overflow-hidden p-2"
                      style={{
                        fontFamily: t.fontFamily,
                        fontSize: `${t.fontSize}px`,
                        fontWeight: t.fontWeight,
                        color: t.color,
                        textAlign: t.textAlign,
                        lineHeight: t.lineHeight,
                        whiteSpace: "pre-wrap",
                      }}
                    >
                      {el.text?.content || "Text block"}
                    </div>
                  );
                } else {
                  const art = articleOptions.find((a) => a.id === el.article);
                  innerContent = renderArticleCard ? renderArticleCard(el, art) : null;
                }

                return (
                  <div
                    key={el._cid}
                    data-el-cid={el._cid}
                    onMouseDown={(e) => startDrag(e, el)}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectElement(el._cid);
                    }}
                    className={wrapperClass}
                    style={commonStyle}
                    title={`${el.type} element`}
                  >
                    <div className="h-full w-full overflow-hidden">{innerContent}</div>

                    {/* Floating Quick Action Toolbar when selected */}
                    {selected && canEdit && (
                      <div
                        className={`absolute ${effectivePos.y < 6 ? "top-1 right-1" : "-top-7 right-0"} z-50 flex items-center gap-0.5 rounded-md border border-slate-200 bg-white px-1 py-0.5 shadow-md`}
                        onMouseDown={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onMoveLayer(el._cid, "up");
                          }}
                          className="rounded p-1 text-slate-600 hover:bg-slate-100"
                          title="Bring forward"
                        >
                          <ChevronUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onMoveLayer(el._cid, "down");
                          }}
                          className="rounded p-1 text-slate-600 hover:bg-slate-100"
                          title="Send backward"
                        >
                          <ChevronDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDuplicateElement(el._cid);
                          }}
                          className="rounded p-1 text-slate-600 hover:bg-slate-100"
                          title="Duplicate element"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveElement(el._cid);
                          }}
                          className="rounded p-1 text-rose-600 hover:bg-rose-50"
                          title="Delete element"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}

                    {/* 4 Corner Resize Handles when selected */}
                    {selected &&
                      canEdit &&
                      ["nw", "ne", "se", "sw"].map((dir) => (
                        <span
                          key={dir}
                          role="presentation"
                          onMouseDown={(e) => startResize(e, el, dir)}
                          style={{ cursor: HANDLE_CURSORS[dir] }}
                          className={`absolute z-50 h-2.5 w-2.5 rounded-xs border border-white bg-[#2A9D8F] shadow ${HANDLE_POSITIONS[dir]}`}
                        />
                      ))}
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-center text-[11px] text-slate-500">
              Drag elements to move, drag corners to resize, or use Inspector controls for exact positioning and column alignment.
            </p>
          </div>
        </div>
      )}
    </section>
  );
};

export default NewspaperDesignerCanvas;
