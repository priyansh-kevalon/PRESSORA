import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, FileDown, Printer, AlertTriangle, LayoutTemplate } from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { fetchEditionPrintExportData } from "../services/newspaperPageService.js";
import { resolveMediaUrl } from "../utils/mediaUrl.js";
import {
  MM,
  extractArticleContent,
  getCanvasMetricsMm,
  getPageDimsMm,
  paginateEditionPages,
  sliceSegmentsByWordRange,
} from "../utils/newspaperPrintPagination.js";

const pct = (n) => `${Number(n || 0)}%`;
const safeText = (v) => (v == null ? "" : String(v));

const elementArticle = (el) => {
  const a = el?.article;
  if (!a || typeof a !== "object") return null;
  return a;
};

const ArticleSegments = ({ segments = [], emptyFallback = true }) => {
  if (!segments || segments.length === 0) {
    return emptyFallback ? (
      <span className="pp-muted">No article summary/content available for print preview.</span>
    ) : null;
  }

  return segments.map((seg, idx) =>
    seg.kind === "summary" ? (
      <p key={`sum-${idx}`} className="pp-article-summary">
        {seg.text}
      </p>
    ) : (
      <p key={`p-${idx}`} className="pp-article-para">
        {seg.text}
      </p>
    )
  );
};

const ArticleBlock = ({ el, sliceInfo }) => {
  const article = elementArticle(el);
  const extracted = useMemo(() => extractArticleContent(article), [article]);
  const segments = sliceInfo ? sliceInfo.segments : extracted.segments;
  const isContinuedOnNext = Boolean(sliceInfo?.isContinuedOnNext);

  return (
    <div className="pp-el pp-article">
      <div className="pp-article-kicker">{extracted.kicker || "Article"}</div>
      <h3 className="pp-article-title">
        {extracted.hasArticle ? extracted.title : "Select an approved article"}
      </h3>
      <div className="pp-article-meta">
        {extracted.authorName ? <span>{extracted.authorName}</span> : <span>Unassigned author</span>}
        {extracted.status ? <span className="pp-dot">•</span> : null}
        {extracted.status ? <span>{extracted.status}</span> : null}
        {extracted.language ? <span className="pp-dot">•</span> : null}
        {extracted.language ? <span>{extracted.language}</span> : null}
      </div>
      <div className="pp-article-body">
        <ArticleSegments segments={segments} emptyFallback={!isContinuedOnNext} />
      </div>
      {isContinuedOnNext ? (
        <div className="pp-continued-note">Continued on next page &rarr;</div>
      ) : null}
    </div>
  );
};

const ImageBlock = ({ el }) => {
  const [failedUrl, setFailedUrl] = useState(null);
  const rawUrl = safeText(el?.image?.url).trim();
  const resolvedUrl = resolveMediaUrl(rawUrl);
  const broken = !resolvedUrl || failedUrl === resolvedUrl;
  const fit = ["cover", "contain", "fill"].includes(el?.image?.fit) ? el.image.fit : "cover";
  const cropPos = ["center", "top", "bottom", "left", "right"].includes(el?.image?.cropPosition)
    ? el.image.cropPosition
    : "center";
  return (
    <div className="pp-el pp-image">
      {!broken ? (
        <img
          src={resolvedUrl}
          alt={safeText(el?.image?.altText || el?.image?.caption || "Newspaper image")}
          className="pp-image-img"
          style={{ objectFit: fit, objectPosition: cropPos }}
          onError={() => {
            if (failedUrl !== resolvedUrl) {
              setFailedUrl(resolvedUrl);
            }
          }}
        />
      ) : (
        <div className="pp-image-fallback">
          <div className="pp-image-fallback-title">Image unavailable</div>
          <div className="pp-image-fallback-sub">{rawUrl ? "The image could not be loaded for export." : "No image URL provided."}</div>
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

const renderElement = (el, sliceInfo) => {
  if (el?.type === "article") return <ArticleBlock el={el} sliceInfo={sliceInfo} />;
  if (el?.type === "image") return <ImageBlock el={el} />;
  if (el?.type === "text") return <TextBlock el={el} />;
  if (el?.type === "shape") return <ShapeBlock el={el} />;
  return null;
};

/**
 * Helper to create a plain offscreen HTML element inside `rootNode` matching
 * `.pp-el.pp-article` styles for exact word-level pagination measurement.
 */
const buildPrimaryProbe = (rootNode, widthPx, heightPx) => {
  const probe = document.createElement("div");
  probe.className = "pp-el pp-article";
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText = [
    "position:fixed",
    "left:-99999px",
    "top:0",
    "visibility:hidden",
    "pointer-events:none",
    `width:${widthPx}px`,
    `height:${heightPx}px`,
    "box-sizing:border-box",
    "overflow:hidden",
  ].join(";");
  rootNode.appendChild(probe);
  return probe;
};

const populatePrimaryProbe = (probe, extracted, segments, hasContinuation) => {
  probe.textContent = "";

  const kickerEl = document.createElement("div");
  kickerEl.className = "pp-article-kicker";
  kickerEl.textContent = extracted.kicker || "Article";
  probe.appendChild(kickerEl);

  const titleEl = document.createElement("h3");
  titleEl.className = "pp-article-title";
  titleEl.textContent = extracted.hasArticle ? extracted.title : "Select an approved article";
  probe.appendChild(titleEl);

  const metaEl = document.createElement("div");
  metaEl.className = "pp-article-meta";
  metaEl.textContent = [extracted.authorName || "Unassigned author", extracted.status, extracted.language]
    .filter(Boolean)
    .join(" • ");
  probe.appendChild(metaEl);

  const bodyEl = document.createElement("div");
  bodyEl.className = "pp-article-body";
  for (const seg of segments) {
    const p = document.createElement("p");
    p.className = seg.kind === "summary" ? "pp-article-summary" : "pp-article-para";
    p.textContent = seg.text;
    bodyEl.appendChild(p);
  }
  probe.appendChild(bodyEl);

  if (hasContinuation) {
    const noteEl = document.createElement("div");
    noteEl.className = "pp-continued-note";
    noteEl.textContent = "Continued on next page →";
    probe.appendChild(noteEl);
  }

  return bodyEl;
};

const buildContinuationShellProbe = (rootNode, widthPx, heightPx, cols, gapPct) => {
  const shell = document.createElement("div");
  shell.className = "pp-cont-shell";
  shell.setAttribute("aria-hidden", "true");
  shell.style.cssText = [
    "position:fixed",
    "left:-99999px",
    "top:0",
    "visibility:hidden",
    "pointer-events:none",
    `width:${widthPx}px`,
    `height:${heightPx}px`,
    "box-sizing:border-box",
    "overflow:hidden",
  ].join(";");

  const headerEl = document.createElement("div");
  headerEl.className = "pp-cont-header";
  shell.appendChild(headerEl);

  const bodyEl = document.createElement("div");
  bodyEl.className = "pp-cont-body";
  const gapPx = (widthPx * Math.max(0, Number(gapPct) || 0)) / 100;
  bodyEl.style.columnCount = String(Math.max(1, Number(cols) || 1));
  bodyEl.style.columnGap = `${gapPx}px`;
  bodyEl.style.columnFill = "auto";
  shell.appendChild(bodyEl);

  const noteEl = document.createElement("div");
  noteEl.className = "pp-continued-note";
  noteEl.textContent = "Continued on next page →";
  shell.appendChild(noteEl);

  rootNode.appendChild(shell);
  return { shell, headerEl, bodyEl, noteEl };
};

const populateContinuationProbe = (contProbe, extracted, contIdx, segments, hasMore) => {
  const { headerEl, bodyEl, noteEl } = contProbe;
  headerEl.textContent = "";

  const kicker = document.createElement("div");
  kicker.className = "pp-cont-kicker";
  kicker.textContent = `Continued • ${extracted.kicker || "Article"}${contIdx > 1 ? ` (Part ${contIdx + 1})` : ""}`;
  headerEl.appendChild(kicker);

  const title = document.createElement("h3");
  title.className = "pp-cont-title";
  title.textContent = extracted.title;
  headerEl.appendChild(title);

  if (extracted.authorName) {
    const meta = document.createElement("div");
    meta.className = "pp-cont-meta";
    meta.textContent = `By ${extracted.authorName}`;
    headerEl.appendChild(meta);
  }

  noteEl.style.display = hasMore ? "block" : "none";

  bodyEl.textContent = "";
  for (const seg of segments) {
    const p = document.createElement("p");
    p.className = seg.kind === "summary" ? "pp-article-summary" : "pp-article-para";
    p.textContent = seg.text;
    bodyEl.appendChild(p);
  }
};

const binarySearchMaxFit = (lowBound, highBound, fitsFn) => {
  let lo = lowBound;
  let hi = highBound;
  let best = lowBound;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (fitsFn(mid)) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
};

const PrimarySheet = ({ sheet, edition, pageNo, total, sheetIndex }) => {
  const page = sheet.sourcePage;
  const metrics = getCanvasMetricsMm(page);
  const cols = Math.max(1, Number(page?.columns?.count || 1));
  const gap = Number(page?.columns?.gap || 0);
  const pageId = String(page?._id || page?.id || page?.pageNumber);

  return (
    <div className={`pp-sheet-wrap pp-sheet-wrap-${sheetIndex}`}>
      <div className="pp-sheet-meta no-print">
        <span>Page {page?.pageNumber} • {page?.name || `Page ${page?.pageNumber}`}</span>
        <span>{page?.pageSize}{page?.orientation === "landscape" ? " Landscape" : " Portrait"}</span>
      </div>
      <div
        className="pp-sheet"
        style={{
          width: `${metrics.pageW}mm`,
          height: `${metrics.pageH}mm`,
          paddingTop: `${metrics.marginTopMm}mm`,
          paddingRight: `${metrics.marginRightMm}mm`,
          paddingBottom: `${metrics.marginBottomMm}mm`,
          paddingLeft: `${metrics.marginLeftMm}mm`,
        }}
      >
        {page?.masthead?.enabled && (
          <div
            style={{
              textAlign: "center",
              paddingBottom: "3mm",
              marginBottom: "2.5mm",
              borderBottom: page.masthead.showDivider ? "2px solid #0B132B" : "none",
            }}
          >
            <div style={{ fontSize: "18pt", fontWeight: 900, fontFamily: "Georgia, serif", letterSpacing: "0.08em", color: "#0B132B" }}>
              {safeText(page.masthead.title || edition?.newspaper?.name || "PRESSORA")}
            </div>
            {page.masthead.tagline && (
              <div style={{ fontSize: "8pt", color: "#475569", marginTop: "0.8mm" }}>
                {safeText(page.masthead.tagline)}
              </div>
            )}
          </div>
        )}

        <div className="pp-page-header">
          <div>
            <div className="pp-brand">
              {safeText(
                page?.header?.enabled && page.header.title
                  ? page.header.title
                  : edition?.newspaper?.name || "PRESSORA"
              )}
            </div>
            <div className="pp-edition-title">
              {safeText(
                page?.header?.enabled && page.header.subtitle
                  ? page.header.subtitle
                  : edition?.name || "Edition"
              )}
            </div>
          </div>
          <div className="pp-page-header-right">
            <div>{safeText(edition?.editionCode || "")}</div>
            <div>
              {page?.header?.enabled && page.header.showDate === false
                ? ""
                : edition?.publicationDate
                  ? new Date(edition.publicationDate).toLocaleDateString()
                  : ""}
            </div>
          </div>
        </div>

        <div className="pp-canvas" data-pp-canvas-page={pageId}>
          <div
            className="pp-columns"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: `${gap}%` }}
            aria-hidden="true"
          >
            {Array.from({ length: cols }).map((_, i) => <div key={i} className="pp-column-guide" />)}
          </div>
          <div className="pp-elements">
            {(sheet.elements || []).map((el, idx) => {
              const elKey = String(el?._id || el?.id || `el-${idx}`);
              const sliceInfo = sheet.primarySlices?.[elKey] || null;
              return (
                <div
                  key={elKey}
                  className="pp-element"
                  style={{
                    left: pct(el?.position?.x),
                    top: pct(el?.position?.y),
                    width: pct(el?.position?.width),
                    height: pct(el?.position?.height),
                    zIndex: Number(el?.zIndex || 1),
                  }}
                >
                  {renderElement(el, sliceInfo)}
                </div>
              );
            })}
          </div>
        </div>

        <div className="pp-page-footer">
          <span>
            {safeText(
              page?.footer?.enabled && page.footer.leftText
                ? page.footer.leftText
                : `${edition?.newspaper?.name || "PRESSORA"} • ${edition?.language || ""}${edition?.region ? ` • ${edition.region}` : ""}`
            )}
          </span>
          <span>
            {page?.footer?.enabled && page.footer.showPageNumber === false
              ? ""
              : `Page ${pageNo} of ${total}`}
          </span>
        </div>
      </div>
    </div>
  );
};

const ContinuationSheet = ({ sheet, edition, pageNo, total, sheetIndex }) => {
  const page = sheet.sourcePage;
  const metrics = getCanvasMetricsMm(page);
  const cols = Math.max(1, Number(page?.columns?.count || 1));
  const gap = Number(page?.columns?.gap || 0);
  const extracted = sheet.extracted || extractArticleContent(sheet.article);

  return (
    <div className={`pp-sheet-wrap pp-sheet-wrap-${sheetIndex}`}>
      <div className="pp-sheet-meta no-print">
        <span>
          Page {page?.pageNumber} (Cont. {sheet.continuationNumber}) • {extracted.title}
        </span>
        <span>{page?.pageSize}{page?.orientation === "landscape" ? " Landscape" : " Portrait"}</span>
      </div>
      <div
        className="pp-sheet"
        style={{
          width: `${metrics.pageW}mm`,
          height: `${metrics.pageH}mm`,
          paddingTop: `${metrics.marginTopMm}mm`,
          paddingRight: `${metrics.marginRightMm}mm`,
          paddingBottom: `${metrics.marginBottomMm}mm`,
          paddingLeft: `${metrics.marginLeftMm}mm`,
        }}
      >
        <div className="pp-page-header">
          <div>
            <div className="pp-brand">
              {safeText(
                page?.header?.enabled && page.header.title
                  ? page.header.title
                  : edition?.newspaper?.name || "PRESSORA"
              )}
            </div>
            <div className="pp-edition-title">
              {safeText(
                page?.header?.enabled && page.header.subtitle
                  ? page.header.subtitle
                  : edition?.name || "Edition"
              )}
            </div>
          </div>
          <div className="pp-page-header-right">
            <div>{safeText(edition?.editionCode || "")}</div>
            <div>
              {page?.header?.enabled && page.header.showDate === false
                ? ""
                : edition?.publicationDate
                  ? new Date(edition.publicationDate).toLocaleDateString()
                  : ""}
            </div>
          </div>
        </div>

        <div className="pp-canvas pp-cont-canvas">
          <div
            className="pp-columns"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: `${gap}%` }}
            aria-hidden="true"
          >
            {Array.from({ length: cols }).map((_, i) => <div key={i} className="pp-column-guide" />)}
          </div>

          <div className="pp-cont-shell">
            <div className="pp-cont-header">
              <div className="pp-cont-kicker">
                Continued from Page {page?.pageNumber} • {extracted.kicker}
                {sheet.continuationNumber > 1 ? ` (Part ${sheet.continuationNumber + 1})` : ""}
              </div>
              <h3 className="pp-cont-title">{extracted.title}</h3>
              {extracted.authorName ? (
                <div className="pp-cont-meta">By {extracted.authorName}</div>
              ) : null}
            </div>

            <div
              className="pp-cont-body"
              style={{
                columnCount: cols,
                columnGap: `${gap}%`,
                columnFill: "auto",
              }}
            >
              <ArticleSegments segments={sheet.segments} emptyFallback={false} />
            </div>

            {sheet.hasMoreContinuation ? (
              <div className="pp-continued-note">Continued on next page &rarr;</div>
            ) : null}
          </div>
        </div>

        <div className="pp-page-footer">
          <span>
            {safeText(
              page?.footer?.enabled && page.footer.leftText
                ? page.footer.leftText
                : `${edition?.newspaper?.name || "PRESSORA"} • ${edition?.language || ""}${edition?.region ? ` • ${edition.region}` : ""}`
            )}
          </span>
          <span>
            {page?.footer?.enabled && page.footer.showPageNumber === false
              ? ""
              : `Page ${pageNo} of ${total}`}
          </span>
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
  const [refinedSheets, setRefinedSheets] = useState(null);
  const printRootRef = useRef(null);
  const refinedSigRef = useRef("");

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError("");
    fetchEditionPrintExportData(editionId)
      .then((res) => {
        if (!mounted) return;
        setData({
          edition: res?.data?.edition || null,
          pages: Array.isArray(res?.data?.pages) ? res.data.pages : [],
        });
        setRefinedSheets(null);
        refinedSigRef.current = "";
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
  const pages = useMemo(
    () =>
      pageIdFilter
        ? allPages.filter((p) => String(p._id || p.id) === String(pageIdFilter))
        : allPages,
    [allPages, pageIdFilter]
  );

  const pagesSignature = useMemo(
    () =>
      `${editionId}|${pageIdFilter}|${pages
        .map(
          (p) =>
            `${p._id || p.id}:${p.pageSize}:${p.orientation}:${p.updatedAt || ""}:${(p.elements || []).length}`
        )
        .join(",")}`,
    [editionId, pageIdFilter, pages]
  );

  const initialSheets = useMemo(() => paginateEditionPages(pages), [pages]);

  // Browser DOM precision pass: guarantees zero vertical/column clipping across exact box pixels.
  useLayoutEffect(() => {
    const rootNode = printRootRef.current;
    if (!rootNode || pages.length === 0 || refinedSigRef.current === pagesSignature) {
      return;
    }

    const nextSheets = [];
    for (const page of pages) {
      const pageId = String(page?._id || page?.id || page?.pageNumber);
      const canvasEl = rootNode.querySelector(`[data-pp-canvas-page="${CSS.escape(pageId)}"]`);
      if (!canvasEl || canvasEl.clientWidth < 100 || canvasEl.clientHeight < 100) {
        nextSheets.push(...paginateEditionPages([page]));
        continue;
      }

      const canvasW_px = canvasEl.clientWidth;
      const canvasH_px = canvasEl.clientHeight;
      const cols = Math.max(1, Number(page?.columns?.count || 1));
      const gap = Math.max(0, Number(page?.columns?.gap || 0));
      const sortedElements = Array.isArray(page?.elements)
        ? [...page.elements].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0))
        : [];

      const primarySlices = {};
      const overflowQueues = [];

      for (let idx = 0; idx < sortedElements.length; idx += 1) {
        const el = sortedElements[idx];
        if (el?.type !== "article") continue;

        const elKey = String(el._id || el.id || `el-${idx}`);
        const extracted = extractArticleContent(el.article);
        if (!extracted.hasArticle || extracted.totalWords === 0) {
          primarySlices[elKey] = {
            segments: extracted.segments,
            isContinuedOnNext: false,
            endWord: extracted.totalWords,
          };
          continue;
        }

        const elW_px = Math.max(60, (canvasW_px * (Number(el?.position?.width) || 30)) / 100);
        const elH_px = Math.max(40, (canvasH_px * (Number(el?.position?.height) || 30)) / 100);

        const probe = buildPrimaryProbe(rootNode, elW_px, elH_px);
        let fitWords = extracted.totalWords;
        try {
          const fullBodyEl = populatePrimaryProbe(probe, extracted, extracted.segments, false);
          if (
            probe.scrollHeight > probe.clientHeight + 1 ||
            fullBodyEl.scrollHeight > fullBodyEl.clientHeight + 1
          ) {
            fitWords = binarySearchMaxFit(0, extracted.totalWords, (count) => {
              const slice = sliceSegmentsByWordRange(extracted.segments, 0, count);
              const bodyEl = populatePrimaryProbe(
                probe,
                extracted,
                slice,
                count < extracted.totalWords
              );
              return (
                probe.scrollHeight <= probe.clientHeight + 1 &&
                bodyEl.scrollHeight <= bodyEl.clientHeight + 1
              );
            });
          }
        } finally {
          probe.remove();
        }

        if (fitWords >= extracted.totalWords) {
          primarySlices[elKey] = {
            segments: extracted.segments,
            isContinuedOnNext: false,
            endWord: extracted.totalWords,
          };
        } else {
          primarySlices[elKey] = {
            segments: sliceSegmentsByWordRange(extracted.segments, 0, fitWords),
            isContinuedOnNext: true,
            endWord: fitWords,
          };
          overflowQueues.push({
            sourceElementKey: elKey,
            article: el.article,
            extracted,
            startWord: fitWords,
          });
        }
      }

      nextSheets.push({
        sheetKey: `${pageId}-primary`,
        kind: "primary",
        sourcePage: page,
        elements: sortedElements,
        primarySlices,
      });

      if (overflowQueues.length > 0) {
        const contProbe = buildContinuationShellProbe(rootNode, canvasW_px, canvasH_px, cols, gap);
        try {
          for (const overflow of overflowQueues) {
            let cursor = overflow.startWord;
            let contIdx = 1;
            let safety = 0;

            while (cursor < overflow.extracted.totalWords && safety < 40) {
              safety += 1;
              let endWord = binarySearchMaxFit(cursor, overflow.extracted.totalWords, (end) => {
                const segs = sliceSegmentsByWordRange(overflow.extracted.segments, cursor, end);
                const hasMore = end < overflow.extracted.totalWords;
                populateContinuationProbe(contProbe, overflow.extracted, contIdx, segs, hasMore);
                return (
                  contProbe.bodyEl.scrollHeight <= contProbe.bodyEl.clientHeight + 1 &&
                  contProbe.bodyEl.scrollWidth <= contProbe.bodyEl.clientWidth + 1 &&
                  contProbe.shell.scrollHeight <= contProbe.shell.clientHeight + 1
                );
              });
              if (endWord <= cursor) {
                endWord = Math.min(overflow.extracted.totalWords, cursor + 1);
              }
              const contSegments = sliceSegmentsByWordRange(
                overflow.extracted.segments,
                cursor,
                endWord
              );
              const hasMore = endWord < overflow.extracted.totalWords;

              nextSheets.push({
                sheetKey: `${pageId}-cont-${overflow.sourceElementKey}-${contIdx}`,
                kind: "continuation",
                sourcePage: page,
                continuationNumber: contIdx,
                sourceElementKey: overflow.sourceElementKey,
                article: overflow.article,
                extracted: overflow.extracted,
                segments: contSegments,
                startWord: cursor,
                endWord,
                hasMoreContinuation: hasMore,
              });

              cursor = endWord;
              contIdx += 1;
            }
          }
        } finally {
          contProbe.shell.remove();
        }
      }
    }

    refinedSigRef.current = pagesSignature;
    setRefinedSheets(nextSheets);
  }, [pages, pagesSignature]);

  const sheets =
    refinedSheets && refinedSigRef.current === pagesSignature
      ? refinedSheets
      : initialSheets;

  const continuationCount = sheets.filter((s) => s.kind === "continuation").length;

  const pageStyle = useMemo(() => {
    const firstPage = pages[0];
    const firstDims = firstPage ? getPageDimsMm(firstPage) : MM.A3;
    const namedRules = sheets
      .map((s, idx) => {
        const d = getPageDimsMm(s.sourcePage);
        return `@page pp_sheet_${idx} { size: ${d.w}mm ${d.h}mm; margin: 0; }
.pp-sheet-wrap-${idx} { page: pp_sheet_${idx}; }`;
      })
      .join("\n");

    return `@page { size: ${firstDims.w}mm ${firstDims.h}mm; margin: 0; }
${namedRules}
@media print {
  html, body { background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; margin: 0 !important; padding: 0 !important; }
  .no-print { display: none !important; }
  .print-root { padding: 0 !important; background: #fff !important; margin: 0 !important; }
  .pp-sheet-wrap { margin: 0 !important; break-after: page; page-break-after: always; break-inside: avoid; }
  .pp-sheet-wrap:last-child { break-after: auto; page-break-after: auto; }
  .pp-sheet { box-shadow: none !important; border: none !important; margin: 0 !important; }
}`;
  }, [pages, sheets]);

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
    <div ref={printRootRef} className="print-root space-y-5">
      <style>{pageStyle}</style>
      <style>{`
        .pp-sheet-wrap { margin: 0 auto 24px auto; width: fit-content; }
        .pp-sheet-meta { display:flex; justify-content:space-between; gap:12px; margin:0 0 8px 0; font-size:11px; color:#64748b; font-weight:600; }
        .pp-sheet { background:#fff; border:1px solid #cbd5e1; box-shadow:0 10px 30px rgba(15,23,42,.12); margin:0 auto; position:relative; overflow:hidden; display:flex; flex-direction:column; box-sizing:border-box; }
        .pp-page-header { display:flex; justify-content:space-between; gap:16px; align-items:flex-start; border-bottom:2px solid #0B132B; padding-bottom:6px; margin-bottom:8px; flex-shrink:0; }
        .pp-brand { font-size:10px; font-weight:800; letter-spacing:.12em; text-transform:uppercase; color:#2A9D8F; }
        .pp-edition-title { font-family: Georgia, "Times New Roman", serif; font-size:18px; font-weight:700; color:#0B132B; line-height:1.1; margin-top:2px; }
        .pp-page-header-right { text-align:right; font-size:10px; color:#475569; font-weight:600; line-height:1.45; }
        .pp-canvas { position:relative; flex:1; min-height:0; }
        .pp-columns { position:absolute; inset:0; display:grid; pointer-events:none; }
        .pp-column-guide { border-left:1px dashed #e2e8f0; border-right:1px dashed #e2e8f0; }
        .pp-elements { position:absolute; inset:0; }
        .pp-element { position:absolute; box-sizing:border-box; }
        .pp-el { width:100%; height:100%; box-sizing:border-box; overflow:hidden; }
        .pp-article { display:flex; flex-direction:column; padding:6px; background:#fcfcfd; border:1px solid #e5e7eb; }
        .pp-article-kicker { font-size:9px; font-weight:800; text-transform:uppercase; letter-spacing:.08em; color:#2A9D8F; margin-bottom:3px; flex-shrink:0; }
        .pp-article-title { font-family: Georgia, "Times New Roman", serif; font-size:16px; line-height:1.15; font-weight:700; color:#0B132B; margin:0 0 3px 0; flex-shrink:0; }
        .pp-article-meta { font-size:9px; color:#64748b; margin-bottom:5px; display:flex; gap:4px; flex-wrap:wrap; flex-shrink:0; }
        .pp-article-body { flex:1; min-height:0; overflow:hidden; padding-bottom:4px; box-sizing:border-box; font-size:10px; line-height:1.45; color:#1f2937; }
        .pp-article-summary { font-weight:600; color:#111827; margin:0 0 6px 0; font-size:10px; line-height:1.45; }
        .pp-article-para { margin:0 0 6px 0; font-size:10px; line-height:1.45; color:#1f2937; white-space:pre-wrap; }
        .pp-article-para:last-child { margin-bottom:0; }
        .pp-continued-note { margin-top:4px; padding-top:3px; border-top:1px dashed #cbd5e1; font-size:8.5px; font-weight:700; font-style:italic; color:#2A9D8F; text-align:right; flex-shrink:0; }
        .pp-cont-canvas { display:flex; flex-direction:column; }
        .pp-cont-shell { position:relative; z-index:2; display:flex; flex-direction:column; height:100%; min-height:0; background:rgba(255,255,255,0.92); padding:4px; box-sizing:border-box; }
        .pp-cont-header { border-bottom:1px solid #cbd5e1; padding-bottom:5px; margin-bottom:8px; flex-shrink:0; }
        .pp-cont-kicker { font-size:9px; font-weight:800; text-transform:uppercase; letter-spacing:.08em; color:#2A9D8F; }
        .pp-cont-title { font-family: Georgia, "Times New Roman", serif; font-size:15px; line-height:1.2; font-weight:700; color:#0B132B; margin:2px 0 1px 0; }
        .pp-cont-meta { font-size:9px; color:#64748b; }
        .pp-cont-body { flex:1; min-height:0; font-size:10px; line-height:1.45; color:#1f2937; overflow:hidden; }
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
        .pp-page-footer { margin-top:8px; padding-top:5px; border-top:1px solid #cbd5e1; display:flex; justify-content:space-between; gap:12px; font-size:9px; color:#64748b; font-weight:600; flex-shrink:0; }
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
            {continuationCount > 0 && (
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                Auto-paginated (+{continuationCount} continuation page{continuationCount === 1 ? "" : "s"})
              </span>
            )}
          </div>
          <h1 className="mt-2 font-serif text-2xl font-bold text-[#0B132B] sm:text-3xl">{edition?.name || "Edition"} — Print Preview</h1>
          <p className="mt-1 text-xs text-slate-500">
            {edition?.newspaper?.name || "Newspaper"} • {edition?.publicationDate ? new Date(edition.publicationDate).toLocaleDateString() : "No date"} • {pages.length} designed page{pages.length === 1 ? "" : "s"} ({sheets.length} print sheet{sheets.length === 1 ? "" : "s"}) {pageIdFilter ? "(single page)" : "(full edition)"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={pageIdFilter}
            onChange={(e) => {
              const v = e.target.value;
              refinedSigRef.current = "";
              setRefinedSheets(null);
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
            <p className="mt-0.5">Use your browser print dialog and choose <strong>Save as PDF</strong> for PDF export. Complete article bodies automatically flow across continuation sheets with zero clipping while preserving paper size and column layout.</p>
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
        <div className="overflow-auto rounded-2xl border border-slate-200 bg-slate-100 p-4 print:overflow-visible print:rounded-none print:border-0 print:bg-white print:p-0">
          {sheets.map((sheet, idx) =>
            sheet.kind === "continuation" ? (
              <ContinuationSheet
                key={sheet.sheetKey}
                sheet={sheet}
                edition={edition}
                pageNo={idx + 1}
                total={sheets.length}
                sheetIndex={idx}
              />
            ) : (
              <PrimarySheet
                key={sheet.sheetKey}
                sheet={sheet}
                edition={edition}
                pageNo={idx + 1}
                total={sheets.length}
                sheetIndex={idx}
              />
            )
          )}
        </div>
      )}
    </div>
  );
}
