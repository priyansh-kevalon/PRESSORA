import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, FileDown, Printer, AlertTriangle, LayoutTemplate } from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { fetchEditionPrintExportData } from "../services/newspaperPageService.js";

const MM = {
  A3: { w: 297, h: 420 },
  A4: { w: 210, h: 297 },
  LETTER: { w: 215.9, h: 279.4 },
};

const getPageDimsMm = (page) => {
  const size = page?.pageSize || "A3";
  let w;
  let h;
  if (size === "CUSTOM") {
    const unit = page?.customDimensions?.unit === "px" ? "px" : "mm";
    const cw = Number(page?.customDimensions?.width) || (unit === "px" ? 1123 : 297);
    const ch = Number(page?.customDimensions?.height) || (unit === "px" ? 1587 : 420);
    if (unit === "px") {
      // 96px = 25.4mm
      w = (cw * 25.4) / 96;
      h = (ch * 25.4) / 96;
    } else {
      w = cw;
      h = ch;
    }
  } else {
    const preset = MM[size] || MM.A3;
    w = preset.w;
    h = preset.h;
  }
  if (page?.orientation === "landscape") return { w: h, h: w };
  return { w, h };
};

const pct = (n) => `${Number(n || 0)}%`;
const safeText = (v) => (v == null ? "" : String(v));

const elementArticle = (el) => {
  const a = el?.article;
  if (!a || typeof a !== "object") return null;
  return a;
};

const ArticleBlock = ({ el }) => {
  const article = elementArticle(el);
  const body = safeText(article?.summary || article?.content || "").trim();
  return (
    <div className="pp-el pp-article">
      <div className="pp-article-kicker">{safeText(article?.category?.name || article?.section || "Article")}</div>
      <h3 className="pp-article-title">{safeText(article?.title || "Select an approved article")}</h3>
      <div className="pp-article-meta">
        {article?.author?.fullName ? <span>{article.author.fullName}</span> : <span>Unassigned author</span>}
        {article?.status ? <span className="pp-dot">•</span> : null}
        {article?.status ? <span>{article.status}</span> : null}
      </div>
      <div className="pp-article-body">
        {body ? body : <span className="pp-muted">No article summary/content available for print preview.</span>}
      </div>
    </div>
  );
};

const ImageBlock = ({ el }) => {
  const [broken, setBroken] = useState(false);
  const url = safeText(el?.image?.url).trim();
  return (
    <div className="pp-el pp-image">
      {url && !broken ? (
        <img
          src={url}
          alt={safeText(el?.image?.altText || el?.image?.caption || "Newspaper image")}
          className="pp-image-img"
          onError={() => setBroken(true)}
        />
      ) : (
        <div className="pp-image-fallback">
          <div className="pp-image-fallback-title">Image unavailable</div>
          <div className="pp-image-fallback-sub">{url ? "The image could not be loaded for export." : "No image URL provided."}</div>
        </div>
      )}
      {safeText(el?.image?.caption).trim() ? <div className="pp-image-caption">{el.image.caption}</div> : null}
    </div>
  );
};

const TextBlock = ({ el }) => {
  const t = el?.text?.typography || el?.typography || {};
  return (
    <div
      className="pp-el pp-text"
      style={{
        fontFamily: t.fontFamily || "Arial",
        fontSize: `${Number(t.fontSize || 16)}px`,
        fontWeight: t.fontWeight || "normal",
        color: t.color || "#111827",
        textAlign: t.textAlign || "left",
        lineHeight: t.lineHeight || 1.4,
        whiteSpace: "pre-wrap",
      }}
    >
      {safeText(el?.text?.content || "")}
    </div>
  );
};

const ShapeBlock = ({ el }) => {
  const shape = el?.shape || {};
  const type = shape.shapeType || "rectangle";
  const borderWidth = Number(shape.borderWidth ?? 1);
  const borderColor = shape.borderColor || "#111827";
  const fillColor = shape.fillColor || "#E5E7EB";
  if (type === "line") {
    return (
      <div className="pp-el pp-shape pp-shape-line">
        <div style={{ width: "100%", borderTop: `${Math.max(1, borderWidth)}px solid ${borderColor}` }} />
      </div>
    );
  }
  return (
    <div
      className="pp-el pp-shape"
      style={{
        backgroundColor: fillColor,
        border: `${borderWidth}px solid ${borderColor}`,
        borderRadius: type === "circle" ? "9999px" : "0",
      }}
    />
  );
};

const renderElement = (el) => {
  if (el?.type === "article") return <ArticleBlock el={el} />;
  if (el?.type === "image") return <ImageBlock el={el} />;
  if (el?.type === "text") return <TextBlock el={el} />;
  if (el?.type === "shape") return <ShapeBlock el={el} />;
  return null;
};

const PageSheet = ({ page, edition, pageNo, total }) => {
  const dims = getPageDimsMm(page);
  const margins = page?.margins || { top: 10, right: 10, bottom: 10, left: 10 };
  const cols = Math.max(1, Number(page?.columns?.count || 1));
  const gap = Number(page?.columns?.gap || 0);
  const elements = Array.isArray(page?.elements) ? [...page.elements].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0)) : [];

  return (
    <div className="pp-sheet-wrap">
      <div className="pp-sheet-meta no-print">
        <span>Page {page?.pageNumber} • {page?.name || `Page ${page?.pageNumber}`}</span>
        <span>{page?.pageSize}{page?.orientation === "landscape" ? " Landscape" : " Portrait"}</span>
      </div>
      <div
        className="pp-sheet"
        style={{
          width: `${dims.w}mm`,
          minHeight: `${dims.h}mm`,
          paddingTop: `${margins.top}%`,
          paddingRight: `${margins.right}%`,
          paddingBottom: `${margins.bottom}%`,
          paddingLeft: `${margins.left}%`,
        }}
      >
        <div className="pp-page-header">
          <div>
            <div className="pp-brand">{safeText(edition?.newspaper?.name || "PRESSORA")}</div>
            <div className="pp-edition-title">{safeText(edition?.name || "Edition")}</div>
          </div>
          <div className="pp-page-header-right">
            <div>{safeText(edition?.editionCode || "")}</div>
            <div>{edition?.publicationDate ? new Date(edition.publicationDate).toLocaleDateString() : ""}</div>
          </div>
        </div>

        <div className="pp-canvas">
          <div className="pp-columns" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: `${gap}%` }} aria-hidden="true">
            {Array.from({ length: cols }).map((_, i) => <div key={i} className="pp-column-guide" />)}
          </div>
          <div className="pp-elements">
            {elements.map((el, idx) => (
              <div
                key={el?._id || el?.id || `${page?._id}-el-${idx}`}
                className="pp-element"
                style={{
                  left: pct(el?.position?.x),
                  top: pct(el?.position?.y),
                  width: pct(el?.position?.width),
                  height: pct(el?.position?.height),
                  zIndex: Number(el?.zIndex || 1),
                }}
              >
                {renderElement(el)}
              </div>
            ))}
          </div>
        </div>

        <div className="pp-page-footer">
          <span>{safeText(edition?.newspaper?.name || "PRESSORA")} • {safeText(edition?.language || "")}{edition?.region ? ` • ${edition.region}` : ""}</span>
          <span>Page {pageNo} of {total}</span>
        </div>
      </div>
    </div>
  );
};

export default function EditionPrintPreviewPage() {
  const { editionId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const pageIdFilter = searchParams.get("pageId") || "";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState({ edition: null, pages: [] });

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError("");
    // Always load full edition page list for selector; filter client-side for preview.
    fetchEditionPrintExportData(editionId)
      .then((res) => {
        if (!mounted) return;
        setData({
          edition: res?.data?.edition || null,
          pages: Array.isArray(res?.data?.pages) ? res.data.pages : [],
        });
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err?.message || "Unable to load print export data.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => { mounted = false; };
  }, [editionId]);

  const edition = data.edition;
  const allPages = data.pages;
  const pages = pageIdFilter ? allPages.filter((p) => String(p._id || p.id) === String(pageIdFilter)) : allPages;

  const pageStyle = useMemo(() => {
    // Use first page size for @page; individual sheets still render by exact dimensions.
    const p = pages[0];
    const dims = p ? getPageDimsMm(p) : MM.A3;
    return `@page { size: ${dims.w}mm ${dims.h}mm; margin: 0; }
@media print {
  html, body { background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .no-print { display: none !important; }
  .print-root { padding: 0 !important; background: #fff !important; }
  .pp-sheet-wrap { margin: 0 !important; break-after: page; page-break-after: always; }
  .pp-sheet-wrap:last-child { break-after: auto; page-break-after: auto; }
  .pp-sheet { box-shadow: none !important; border: none !important; margin: 0 !important; }
}`;
  }, [pages]);

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return <div className="p-8"><LoadingSpinner label="Loading print preview..." /></div>;
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Link to={`/dashboard/editions/${editionId}`} className="no-print inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-[#0B132B]">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Edition
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">{error}</div>
      </div>
    );
  }

  return (
    <div className="print-root space-y-5">
      <style>{pageStyle}</style>
      <style>{`
        .pp-sheet-wrap { margin: 0 auto 24px auto; width: fit-content; max-width: 100%; }
        .pp-sheet-meta { display:flex; justify-content:space-between; gap:12px; margin:0 0 8px 0; font-size:11px; color:#64748b; font-weight:600; }
        .pp-sheet { background:#fff; border:1px solid #cbd5e1; box-shadow:0 10px 30px rgba(15,23,42,.12); margin:0 auto; position:relative; overflow:hidden; display:flex; flex-direction:column; }
        .pp-page-header { display:flex; justify-content:space-between; gap:16px; align-items:flex-start; border-bottom:2px solid #0B132B; padding-bottom:8px; margin-bottom:10px; }
        .pp-brand { font-size:11px; font-weight:800; letter-spacing:.12em; text-transform:uppercase; color:#2A9D8F; }
        .pp-edition-title { font-family: Georgia, "Times New Roman", serif; font-size:20px; font-weight:700; color:#0B132B; line-height:1.1; margin-top:2px; }
        .pp-page-header-right { text-align:right; font-size:10px; color:#475569; font-weight:600; line-height:1.5; }
        .pp-canvas { position:relative; flex:1; min-height:180mm; }
        .pp-columns { position:absolute; inset:0; display:grid; pointer-events:none; }
        .pp-column-guide { border-left:1px dashed #e2e8f0; border-right:1px dashed #e2e8f0; }
        .pp-elements { position:absolute; inset:0; }
        .pp-element { position:absolute; box-sizing:border-box; }
        .pp-el { width:100%; height:100%; box-sizing:border-box; overflow:hidden; }
        .pp-article { padding:6px; background:#fcfcfd; border:1px solid #e5e7eb; }
        .pp-article-kicker { font-size:9px; font-weight:800; text-transform:uppercase; letter-spacing:.08em; color:#2A9D8F; margin-bottom:4px; }
        .pp-article-title { font-family: Georgia, "Times New Roman", serif; font-size:18px; line-height:1.15; font-weight:700; color:#0B132B; margin:0 0 4px 0; }
        .pp-article-meta { font-size:9px; color:#64748b; margin-bottom:6px; display:flex; gap:4px; flex-wrap:wrap; }
        .pp-article-body { font-size:10px; line-height:1.45; color:#1f2937; white-space:pre-wrap; }
        .pp-muted { color:#94a3b8; }
        .pp-dot { color:#94a3b8; }
        .pp-image { display:flex; flex-direction:column; background:#f8fafc; border:1px solid #e5e7eb; }
        .pp-image-img { width:100%; height:100%; object-fit:cover; flex:1; min-height:0; }
        .pp-image-fallback { flex:1; min-height:40px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; background:#f1f5f9; color:#64748b; padding:8px; text-align:center; }
        .pp-image-fallback-title { font-size:11px; font-weight:700; }
        .pp-image-fallback-sub { font-size:9px; }
        .pp-image-caption { font-size:9px; color:#475569; padding:4px 6px; border-top:1px solid #e5e7eb; background:#fff; }
        .pp-text { padding:4px; background:transparent; }
        .pp-shape { }
        .pp-shape-line { display:flex; align-items:center; background:transparent !important; border:none !important; }
        .pp-page-footer { margin-top:10px; padding-top:6px; border-top:1px solid #cbd5e1; display:flex; justify-content:space-between; gap:12px; font-size:9px; color:#64748b; font-weight:600; }
        @media screen and (max-width: 900px) {
          .pp-sheet { width: 100% !important; min-height: 70vw; }
        }
      `}</style>

      <div className="no-print flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <Link to={`/dashboard/editions/${editionId}`} className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-[#0B132B]">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Edition
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B132B] px-3 py-1 text-[11px] font-semibold text-white">
              <Printer className="h-3.5 w-3.5" /> Print / Export
            </span>
            {edition?.editionCode && <span className="rounded-full border border-slate-300 bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700">{edition.editionCode}</span>}
          </div>
          <h1 className="mt-2 font-serif text-2xl font-bold text-[#0B132B] sm:text-3xl">{edition?.name || "Edition"} — Print Preview</h1>
          <p className="mt-1 text-xs text-slate-500">
            {edition?.newspaper?.name || "Newspaper"} • {edition?.publicationDate ? new Date(edition.publicationDate).toLocaleDateString() : "No date"} • {pages.length} page{pages.length === 1 ? "" : "s"} in preview{pageIdFilter ? " (single page)" : " (full edition)"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={pageIdFilter}
            onChange={(e) => {
              const v = e.target.value;
              if (v) setSearchParams({ pageId: v });
              else setSearchParams({});
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-medium text-slate-700"
          >
            <option value="">All pages (full edition)</option>
            {allPages.map((p) => (
              <option key={p._id || p.id} value={p._id || p.id}>
                Page {p.pageNumber} — {p.name || `Page ${p.pageNumber}`}
              </option>
            ))}
          </select>
          <button type="button" onClick={handlePrint} className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#162247]">
            <FileDown className="h-4 w-4" /> Export / Save as PDF
          </button>
          <button type="button" onClick={handlePrint} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <Printer className="h-4 w-4" /> Print
          </button>
        </div>
      </div>

      <div className="no-print rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Print-ready export</p>
            <p className="mt-0.5">Use your browser print dialog and choose <strong>Save as PDF</strong> for PDF export. Set paper size to match the page (A3/A4/Letter/Custom), disable headers/footers if desired, and enable background graphics for best results.</p>
          </div>
        </div>
      </div>

      {pages.length === 0 ? (
        <div className="no-print rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <LayoutTemplate className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-700">No pages to export</p>
          <p className="mt-1 text-xs text-slate-500">Create newspaper pages in the Page Designer first, then return here to export.</p>
          <Link to={`/dashboard/editions/${editionId}/pages`} className="mt-4 inline-flex rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white">Open Page Designer</Link>
        </div>
      ) : (
        <div className="overflow-auto rounded-2xl border border-slate-200 bg-slate-100 p-4 print:border-0 print:bg-white print:p-0">
          {pages.map((p, idx) => (
            <PageSheet key={p._id || p.id || idx} page={p} edition={edition} pageNo={idx + 1} total={pages.length} />
          ))}
        </div>
      )}
    </div>
  );
}
