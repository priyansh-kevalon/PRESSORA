export const MM = Object.freeze({
  A3: { w: 297, h: 420 },
  A4: { w: 210, h: 297 },
  LETTER: { w: 215.9, h: 279.4 },
});

const safeText = (value) => (value == null ? "" : String(value));

/**
 * Returns physical page dimensions in millimeters for a saved NewspaperPage.
 */
export const getPageDimsMm = (page) => {
  const size = page?.pageSize || "A3";
  let w;
  let h;

  if (size === "CUSTOM") {
    const unit = page?.customDimensions?.unit === "px" ? "px" : "mm";
    const cw =
      Number(page?.customDimensions?.width) || (unit === "px" ? 1123 : 297);
    const ch =
      Number(page?.customDimensions?.height) || (unit === "px" ? 1587 : 420);
    if (unit === "px") {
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

  if (page?.orientation === "landscape") {
    return { w: h, h: w };
  }
  return { w, h };
};

/**
 * Computes exact margin padding in mm and printable canvas size in mm.
 */
export const getCanvasMetricsMm = (page) => {
  const dims = getPageDimsMm(page);
  const m = page?.margins || { top: 10, right: 10, bottom: 10, left: 10 };

  const marginTopMm = dims.h * (Math.min(40, Math.max(0, Number(m.top) || 0)) / 100);
  const marginBottomMm = dims.h * (Math.min(40, Math.max(0, Number(m.bottom) || 0)) / 100);
  const marginLeftMm = dims.w * (Math.min(40, Math.max(0, Number(m.left) || 0)) / 100);
  const marginRightMm = dims.w * (Math.min(40, Math.max(0, Number(m.right) || 0)) / 100);

  // Masthead header (~15mm) and page footer (~9mm) inside the printable region.
  const reservedHeaderFooterMm = 24;
  const canvasW = Math.max(40, dims.w - marginLeftMm - marginRightMm);
  const canvasH = Math.max(
    40,
    dims.h - marginTopMm - marginBottomMm - reservedHeaderFooterMm
  );

  return {
    pageW: dims.w,
    pageH: dims.h,
    marginTopMm,
    marginRightMm,
    marginBottomMm,
    marginLeftMm,
    canvasW,
    canvasH,
  };
};

/**
 * Extracts headline, metadata, summary, and full multi-paragraph body copy
 * without dropping `content` when `summary` is also present.
 */
export const extractArticleContent = (article) => {
  if (!article || typeof article !== "object") {
    return {
      hasArticle: false,
      kicker: "Article",
      title: "Select an approved article",
      authorName: "",
      status: "",
      language: "",
      summary: "",
      paragraphs: [],
      segments: [],
      totalWords: 0,
    };
  }

  const title = safeText(article.title || "Untitled article").trim();
  const kicker = safeText(
    article.category?.name || article.section || "Article"
  ).trim();
  const authorName = safeText(article.author?.fullName || "").trim();
  const status = safeText(article.status || "").trim();
  const language = safeText(article.language || "").trim();
  const summary = safeText(article.summary || "").trim();
  const rawContent = safeText(article.content || "").trim();
  const storyContent = rawContent && rawContent !== summary ? rawContent : "";

  const paragraphs = storyContent
    ? storyContent
        .split(/\r?\n\s*\r?\n|\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
    : [];

  const segments = [];
  if (summary) {
    segments.push({ kind: "summary", text: summary });
  }
  for (const para of paragraphs) {
    segments.push({ kind: "paragraph", text: para });
  }

  const totalWords = countWordsInSegments(segments);

  return {
    hasArticle: true,
    kicker,
    title,
    authorName,
    status,
    language,
    summary,
    paragraphs,
    segments,
    totalWords,
  };
};

/**
 * Splits a segment into word tokens while keeping word counts exact.
 */
const splitWords = (text) =>
  safeText(text)
    .trim()
    .split(/\s+/)
    .filter(Boolean);

export const countWordsInSegments = (segments = []) =>
  segments.reduce((sum, seg) => sum + splitWords(seg?.text).length, 0);

/**
 * Slices structured article segments by global word indices `[startWord, endWord)`
 * so multi-page continuations preserve paragraph and lead summary styling boundaries.
 */
export const sliceSegmentsByWordRange = (
  segments = [],
  startWord = 0,
  endWord = Number.POSITIVE_INFINITY
) => {
  const safeStart = Math.max(0, startWord);
  const safeEnd = Math.max(safeStart, endWord);
  const result = [];
  let cursor = 0;

  for (const seg of segments) {
    const words = splitWords(seg?.text);
    const segLen = words.length;
    if (segLen === 0) continue;

    const segStart = cursor;
    const segEnd = cursor + segLen;
    cursor = segEnd;

    if (segEnd <= safeStart || segStart >= safeEnd) {
      continue;
    }

    const localFrom = Math.max(0, safeStart - segStart);
    const localTo = Math.min(segLen, safeEnd - segStart);
    const sliceText = words.slice(localFrom, localTo).join(" ");
    if (sliceText) {
      result.push({
        kind: seg.kind || "paragraph",
        text: sliceText,
        continuedFromPrevious: localFrom > 0,
      });
    }
  }

  return result;
};

/**
 * Deterministic conservative estimate of how many body words fit in a rectangular box (mm)
 * at standard 10pt (`~3.53mm`) print body copy and 1.45 line height.
 */
export const estimateMaxWordsForBox = ({
  widthMm,
  heightMm,
  reserveHeaderMm = 0,
  columnsCount = 1,
  columnGapPct = 0,
}) => {
  const cols = Math.max(1, Number(columnsCount) || 1);
  const gapRatio = Math.min(0.4, Math.max(0, Number(columnGapPct) || 0) / 100);
  const effectiveColWidthMm =
    cols > 1
      ? Math.max(20, (widthMm * (1 - gapRatio * (cols - 1))) / cols)
      : Math.max(20, widthMm - 4);

  const usableHeightMm = Math.max(8, heightMm - reserveHeaderMm - 4);
  // 10pt text height ~3.53mm * 1.45 lineHeight ~= 5.12mm per line.
  const lineHeightMm = 5.15;
  const linesPerCol = Math.max(1, Math.floor(usableHeightMm / lineHeightMm));
  const totalLines = linesPerCol * cols;

  // Average ~1.8mm per character at 10pt sans/serif, ~6 chars per word (~11mm per word).
  const charsPerLine = Math.max(12, Math.floor(effectiveColWidthMm / 1.85));
  const wordsPerLine = Math.max(2, Math.floor(charsPerLine / 6.2));

  return Math.max(12, totalLines * wordsPerLine);
};

/**
 * Generates paginated print sheets from saved NewspaperPage objects.
 * Each overflowing article spills excess content sequentially into continuation
 * sheets carrying identical page dimensions, orientation, margins, columns, and gutters.
 */
export const paginateEditionPages = (pages = []) => {
  const sheets = [];

  for (const page of pages || []) {
    const metrics = getCanvasMetricsMm(page);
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

      const elW_mm = (metrics.canvasW * (Number(el?.position?.width) || 30)) / 100;
      const elH_mm = (metrics.canvasH * (Number(el?.position?.height) || 30)) / 100;

      // Account for kicker + headline + byline (~24mm minimum header inside primary frame).
      const headlineLines = Math.max(
        1,
        Math.ceil(extracted.title.length / Math.max(12, Math.floor(elW_mm / 3.4)))
      );
      const headerMm = Math.min(elH_mm * 0.65, 14 + headlineLines * 7.2);

      const primaryCapWords = estimateMaxWordsForBox({
        widthMm: elW_mm,
        heightMm: elH_mm,
        reserveHeaderMm: headerMm,
        columnsCount: 1,
      });

      if (extracted.totalWords <= primaryCapWords) {
        primarySlices[elKey] = {
          segments: extracted.segments,
          isContinuedOnNext: false,
          endWord: extracted.totalWords,
        };
      } else {
        primarySlices[elKey] = {
          segments: sliceSegmentsByWordRange(
            extracted.segments,
            0,
            primaryCapWords
          ),
          isContinuedOnNext: true,
          endWord: primaryCapWords,
        };
        overflowQueues.push({
          sourceElementKey: elKey,
          article: el.article,
          extracted,
          startWord: primaryCapWords,
        });
      }
    }

    // Primary sheet preserves every element's exact coordinates, sizes, layers & guides.
    sheets.push({
      sheetKey: `${String(page?._id || page?.id || page?.pageNumber)}-primary`,
      kind: "primary",
      sourcePage: page,
      elements: sortedElements,
      primarySlices,
    });

    // Continuation sheets flow overflowing article segments across the page's column grid.
    const contCapWords = estimateMaxWordsForBox({
      widthMm: metrics.canvasW,
      heightMm: metrics.canvasH,
      reserveHeaderMm: 18,
      columnsCount: cols,
      columnGapPct: gap,
    });

    for (const overflow of overflowQueues) {
      let cursorWord = overflow.startWord;
      let contIndex = 1;

      while (cursorWord < overflow.extracted.totalWords) {
        const nextWord = Math.min(
          overflow.extracted.totalWords,
          cursorWord + contCapWords
        );
        const contSegments = sliceSegmentsByWordRange(
          overflow.extracted.segments,
          cursorWord,
          nextWord
        );
        const hasMore = nextWord < overflow.extracted.totalWords;

        sheets.push({
          sheetKey: `${String(page?._id || page?.id || page?.pageNumber)}-cont-${overflow.sourceElementKey}-${contIndex}`,
          kind: "continuation",
          sourcePage: page,
          continuationNumber: contIndex,
          sourceElementKey: overflow.sourceElementKey,
          article: overflow.article,
          extracted: overflow.extracted,
          segments: contSegments,
          startWord: cursorWord,
          endWord: nextWord,
          hasMoreContinuation: hasMore,
        });

        if (nextWord <= cursorWord) break;
        cursorWord = nextWord;
        contIndex += 1;
      }
    }
  }

  return sheets;
};
