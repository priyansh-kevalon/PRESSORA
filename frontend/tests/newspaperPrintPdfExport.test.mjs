import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

const {
  countWordsInSegments,
  extractArticleContent,
  getCanvasMetricsMm,
  getPageDimsMm,
  paginateEditionPages,
  sliceSegmentsByWordRange,
} = await import("../src/utils/newspaperPrintPagination.js");

const buildLongArticle = (paragraphCount = 14) => {
  const paragraphs = Array.from({ length: paragraphCount }, (_, idx) => {
    const marker = `PARA_MARKER_${String(idx + 1).padStart(2, "0")}`;
    return `${marker}: National infrastructure modernization accelerated across twelve regional corridors as engineering teams completed signal upgrades, grid storage integration, and freight capacity benchmarking during the fourth quarter fiscal audit.`;
  });
  return {
    _id: "art-long-1",
    title: "National Rail & Clean Grid Modernization Complete Assessment",
    section: "Infrastructure",
    status: "Approved",
    language: "English",
    author: { fullName: "Priya Staff Reporter" },
    summary:
      "SUMMARY_MARKER: Independent engineering and financial audit details full corridor deployment metrics.",
    content: paragraphs.join("\n\n"),
  };
};

test("1. extractArticleContent preserves headline, summary, and full multi-paragraph body content without short-circuiting", () => {
  const longArt = buildLongArticle(12);
  const extracted = extractArticleContent(longArt);

  assert.equal(extracted.hasArticle, true);
  assert.equal(extracted.title, longArt.title);
  assert.equal(extracted.summary, longArt.summary);
  assert.equal(extracted.paragraphs.length, 12);
  assert.equal(extracted.segments.length, 13);
  assert.equal(extracted.segments[0].kind, "summary");
  assert.match(extracted.segments[12].text, /PARA_MARKER_12/);

  // Duplicate summary == content does not duplicate paragraphs
  const dupExtracted = extractArticleContent({
    title: "Brief Item",
    summary: "Same summary text",
    content: "Same summary text",
  });
  assert.equal(dupExtracted.segments.length, 1);
});

test("2. getPageDimsMm & getCanvasMetricsMm preserve A3/A4, portrait/landscape, and proportional margins", () => {
  assert.deepEqual(getPageDimsMm({ pageSize: "A3", orientation: "portrait" }), { w: 297, h: 420 });
  assert.deepEqual(getPageDimsMm({ pageSize: "A3", orientation: "landscape" }), { w: 420, h: 297 });
  assert.deepEqual(getPageDimsMm({ pageSize: "A4", orientation: "portrait" }), { w: 210, h: 297 });
  assert.deepEqual(getPageDimsMm({ pageSize: "A4", orientation: "landscape" }), { w: 297, h: 210 });

  const metrics = getCanvasMetricsMm({
    pageSize: "A4",
    orientation: "landscape",
    margins: { top: 10, right: 5, bottom: 10, left: 5 },
  });
  assert.equal(metrics.pageW, 297);
  assert.equal(metrics.pageH, 210);
  assert.equal(Math.round(metrics.marginLeftMm * 10), 149);
  assert.equal(Math.round(metrics.marginTopMm * 10), 210);
});

test("3. paginateEditionPages flows 100% of long multi-paragraph articles across continuation sheets for both 30% and 80% heights", () => {
  const longArt = buildLongArticle(18);
  const extracted = extractArticleContent(longArt);

  const makePage = (heightPct) => ({
    _id: `page-${heightPct}`,
    pageNumber: 1,
    name: "Lead News",
    pageSize: "A4",
    orientation: "portrait",
    margins: { top: 10, right: 10, bottom: 10, left: 10 },
    columns: { count: 2, gap: 4 },
    elements: [
      {
        _id: `el-art-${heightPct}`,
        type: "article",
        position: { x: 5, y: 5, width: 45, height: heightPct },
        zIndex: 1,
        article: longArt,
      },
      {
        _id: "el-shape-1",
        type: "shape",
        position: { x: 5, y: 90, width: 45, height: 5 },
        zIndex: 2,
        shape: { shapeType: "rectangle" },
      },
    ],
  });

  const sheets30 = paginateEditionPages([makePage(30)]);
  const sheets80 = paginateEditionPages([makePage(80)]);

  // Primary slice at 80% holds strictly more words than at 30%
  const primary30Words = countWordsInSegments(sheets30[0].primarySlices[`el-art-30`].segments);
  const primary80Words = countWordsInSegments(sheets80[0].primarySlices[`el-art-80`].segments);
  assert(primary80Words > primary30Words, `Expected 80% (${primary80Words}) > 30% (${primary30Words})`);

  // Every word across all sheets equals original total word count (zero missing words)
  const reconstructWords = (sheets, key) => {
    const allSegs = [
      ...sheets[0].primarySlices[key].segments,
      ...sheets.slice(1).flatMap((s) => s.segments),
    ];
    return allSegs.map((s) => s.text).join(" ");
  };

  const originalJoined = extracted.segments.map((s) => s.text).join(" ");
  assert.equal(reconstructWords(sheets30, "el-art-30"), originalJoined);
  assert.equal(reconstructWords(sheets80, "el-art-80"), originalJoined);
  assert(sheets30.length >= 2, "Expected 30% frame to generate continuation sheet(s)");
  assert.match(reconstructWords(sheets30, "el-art-30"), /PARA_MARKER_18/);

  // Continuation sheets preserve pageSize, orientation, margins, columns
  for (const cont of sheets30.slice(1)) {
    assert.equal(cont.kind, "continuation");
    assert.equal(cont.sourcePage.pageSize, "A4");
    assert.equal(cont.sourcePage.orientation, "portrait");
    assert.deepEqual(cont.sourcePage.columns, { count: 2, gap: 4 });
  }
});

test("4. Short articles fit on primary sheet without generating unnecessary continuation sheets", () => {
  const shortArt = buildLongArticle(1);
  const sheets = paginateEditionPages([
    {
      _id: "page-short",
      pageNumber: 1,
      pageSize: "A3",
      orientation: "portrait",
      margins: { top: 10, right: 10, bottom: 10, left: 10 },
      columns: { count: 4, gap: 5 },
      elements: [
        {
          _id: "el-short",
          type: "article",
          position: { x: 5, y: 5, width: 45, height: 40 },
          zIndex: 1,
          article: shortArt,
        },
      ],
    },
  ]);

  assert.equal(sheets.length, 1);
  assert.equal(sheets[0].kind, "primary");
  assert.equal(sheets[0].primarySlices["el-short"].isContinuedOnNext, false);
});

test("5. Print Preview & Designer remove restrictive clamping and isolate print chrome", () => {
  const printSource = fs.readFileSync(
    path.join(frontendRoot, "src/pages/EditionPrintPreviewPage.jsx"),
    "utf8"
  );
  const designerSource = fs.readFileSync(
    path.join(frontendRoot, "src/pages/NewspaperPageDesignerPage.jsx"),
    "utf8"
  );
  const layoutSource = fs.readFileSync(
    path.join(frontendRoot, "src/components/dashboard/DashboardLayout.jsx"),
    "utf8"
  );

  // Never short-circuits on `summary || content` in Print Preview
  assert.doesNotMatch(printSource, /article\?\.summary\s*\|\|\s*article\?\.content/);
  assert.match(printSource, /extractArticleContent/);
  assert.match(printSource, /paginateEditionPages/);

  // Designer does not lock article text to 8-line clamp when resizing height to 80%
  assert.doesNotMatch(designerSource, /-webkit-line-clamp:8/);
  assert.doesNotMatch(designerSource, /-webkit-line-clamp:3/);

  // Print chrome hidden
  assert.match(layoutSource, /print:block/);
  assert.match(layoutSource, /print:p-0/);

  // Slice helper handles partial ranges cleanly
  const sliced = sliceSegmentsByWordRange(
    [{ kind: "summary", text: "One two three" }, { kind: "paragraph", text: "Four five six" }],
    2,
    5
  );
  assert.equal(sliced.map((s) => s.text).join(" "), "three Four five");
});
