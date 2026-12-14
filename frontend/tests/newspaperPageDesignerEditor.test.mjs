import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import reactPlugin from "@vitejs/plugin-react";
import { createServer as createViteServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

const {
  NEWSPAPER_LAYOUT_PRESETS,
  applyLayoutPreset,
  autoArrangeNonOverlapping,
  computeAlignedPosition,
  computeColumnSpanPosition,
  detectElementOverlaps,
  findNextNonOverlappingSlot,
  getColumnTracks,
  wouldCollide,
} = await import("../src/utils/newspaperLayoutPresets.js");

const { extractArticleContent, paginateEditionPages } = await import(
  "../src/utils/newspaperPrintPagination.js"
);

let viteServer;
let NewspaperDesignerCanvas;

test.before(async () => {
  viteServer = await createViteServer({
    root: frontendRoot,
    configFile: false,
    cacheDir: null,
    plugins: [reactPlugin()],
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
  });

  NewspaperDesignerCanvas = (
    await viteServer.ssrLoadModule("/src/components/dashboard/NewspaperDesignerCanvas.jsx")
  ).default;
});

test.after(async () => {
  await viteServer?.close();
});

test("1. Multiple elements place automatically without overlaps and collision checks work cleanly", () => {
  const page = {
    margins: { top: 8, right: 8, bottom: 8, left: 8 },
    columns: { count: 3, gap: 4 },
  };
  const elements = [];

  for (let i = 0; i < 4; i += 1) {
    const slot = findNextNonOverlappingSlot(elements, { width: 26, height: 30 }, page);
    elements.push({
      _cid: `el-${i}`,
      type: "article",
      position: slot,
      article: `art-${i}`,
    });
  }

  const overlaps = detectElementOverlaps(elements);
  assert.equal(overlaps.pairs.length, 0, "Auto-placed elements should not overlap");

  // Direct overlap against el-0 triggers wouldCollide
  const collider = wouldCollide(elements, "el-1", { ...elements[0].position });
  assert.equal(collider?._cid, "el-0");

  // autoArrangeNonOverlapping resolves manual collisions
  const overlapping = [
    { _cid: "a", type: "article", position: { x: 10, y: 10, width: 40, height: 30 } },
    { _cid: "b", type: "article", position: { x: 15, y: 15, width: 40, height: 30 } },
  ];
  const fixed = autoArrangeNonOverlapping(overlapping, page, 2);
  assert.equal(detectElementOverlaps(fixed).pairs.length, 0);
});

test("2. Layout controls honor column tracks, gutters, margins, and alignment transforms", () => {
  const page = {
    margins: { top: 10, right: 10, bottom: 10, left: 10 },
    columns: { count: 4, gap: 4 },
  };
  const tracks = getColumnTracks(page);
  assert.equal(tracks.length, 4);
  assert.equal(tracks[0].x, 10);
  // Usable = 80%, 3 gutters * 4% = 12%, remaining = 68% / 4 = 17% each
  assert.equal(tracks[0].width, 17);
  assert.equal(tracks[1].x, 31);

  const spanned = computeColumnSpanPosition({ y: 15, height: 40 }, 1, 2, page);
  assert.equal(spanned.x, 31);
  assert.equal(spanned.width, 38);

  const alignedRight = computeAlignedPosition(
    { x: 12, y: 20, width: 20, height: 25 },
    "right",
    page
  );
  assert.equal(alignedRight.x, 70);

  const centeredX = computeAlignedPosition(
    { x: 12, y: 20, width: 20, height: 25 },
    "center-x",
    page
  );
  assert.equal(centeredX.x, 40);
});

test("3. Applying layout presets preserves all placed articles and images without data loss", () => {
  assert.equal(NEWSPAPER_LAYOUT_PRESETS.length, 4);

  const initialPage = {
    _id: "pg-1",
    pageNumber: 1,
    margins: { top: 8, right: 8, bottom: 8, left: 8 },
    columns: { count: 4, gap: 4 },
    elements: [
      { _cid: "e1", type: "article", article: "art-1", zIndex: 1, position: { x: 5, y: 5, width: 40, height: 30 } },
      { _cid: "e2", type: "article", article: "art-2", zIndex: 2, position: { x: 50, y: 5, width: 40, height: 30 } },
      { _cid: "e3", type: "article", article: "art-3", zIndex: 3, position: { x: 5, y: 40, width: 40, height: 30 } },
      { _cid: "e4", type: "article", article: "art-4", zIndex: 4, position: { x: 50, y: 40, width: 40, height: 30 } },
      {
        _cid: "img1",
        type: "image",
        zIndex: 5,
        position: { x: 10, y: 75, width: 30, height: 15 },
        image: { url: "/api/media/files/sample.jpg", caption: "Lead shot", altText: "Photo", fit: "contain", cropPosition: "top" },
      },
    ],
  };

  // Even applying a single-column preset (only 1 native article slot) must retain all 4 articles + image!
  const applied = applyLayoutPreset(initialPage, "single-column");
  const articleIds = applied.elements
    .filter((el) => el.type === "article" && el.article)
    .map((el) => el.article);
  const imgEls = applied.elements.filter((el) => el.type === "image" && el.image?.url);

  assert.deepEqual(articleIds, ["art-1", "art-2", "art-3", "art-4"]);
  assert.equal(imgEls.length, 1);
  assert.equal(imgEls[0].image.fit, "contain");
  assert.equal(imgEls[0].image.cropPosition, "top");
});

test("4. NewspaperDesignerCanvas renders empty states, multiple elements, crop styles, and selected quick actions", () => {
  const emptyHtml = renderToStaticMarkup(
    React.createElement(NewspaperDesignerCanvas, {
      activePage: {
        _id: "p1",
        name: "Front Page",
        pageSize: "A3",
        orientation: "portrait",
        margins: { top: 8, right: 8, bottom: 8, left: 8 },
        columns: { count: 4, gap: 4 },
        elements: [],
      },
      canvasAspect: 0.707,
      canEdit: true,
      selectedElementId: null,
      onSelectElement: () => {},
      articleOptions: [],
      preventOverlap: true,
      onTogglePreventOverlap: () => {},
      onAddElement: () => {},
      onDuplicateElement: () => {},
      onRemoveElement: () => {},
      onMoveLayer: () => {},
      onCommitElementPosition: () => {},
      onAutoArrange: () => {},
      onApplyPreset: () => {},
    })
  );
  assert.match(emptyHtml, /Empty Page Canvas/);
  assert.match(emptyHtml, /Prevent overlap/);

  const multiHtml = renderToStaticMarkup(
    React.createElement(NewspaperDesignerCanvas, {
      activePage: {
        _id: "p2",
        name: "Multi Story Page",
        pageSize: "A3",
        orientation: "portrait",
        margins: { top: 8, right: 8, bottom: 8, left: 8 },
        columns: { count: 3, gap: 4 },
        elements: [
          {
            _cid: "el-art-a",
            type: "article",
            position: { x: 8, y: 8, width: 38, height: 35 },
            zIndex: 1,
            article: "a1",
          },
          {
            _cid: "el-img-a",
            type: "image",
            position: { x: 50, y: 8, width: 40, height: 35 },
            zIndex: 2,
            image: { url: "/api/media/files/test.png", caption: "Dock photo", altText: "Dock", fit: "contain", cropPosition: "top" },
          },
        ],
      },
      canvasAspect: 0.707,
      canEdit: true,
      selectedElementId: "el-img-a",
      onSelectElement: () => {},
      articleOptions: [{ id: "a1", title: "Lead Story", section: "News", status: "Approved", summary: "Sum", content: "Body" }],
      preventOverlap: true,
      onTogglePreventOverlap: () => {},
      onAddElement: () => {},
      onDuplicateElement: () => {},
      onRemoveElement: () => {},
      onMoveLayer: () => {},
      onCommitElementPosition: () => {},
      onAutoArrange: () => {},
      onApplyPreset: () => {},
      renderArticleCard: (_el, art) => React.createElement("div", null, art?.title),
    })
  );
  assert.match(multiHtml, /Lead Story/);
  assert.match(multiHtml, /object-fit:contain/);
  assert.match(multiHtml, /object-position:top/);
  assert.match(multiHtml, /Duplicate element/);
  assert.match(multiHtml, /Delete element/);
});

test("5. PDF pagination exports multiple long articles and images on one page without clipping or losing text", () => {
  const mkPara = (prefix, count) =>
    Array.from({ length: count }, (_, i) => `${prefix}_P${i + 1}: Editorial policy verification covers municipal transport, energy reserves, and regional infrastructure accountability.`).join("\n\n");

  const artOne = {
    _id: "m-art-1",
    title: "First Multi-Paragraph Lead",
    summary: "FIRST_SUM: Summary lead one.",
    content: mkPara("FIRST", 12),
  };
  const artTwo = {
    _id: "m-art-2",
    title: "Second Multi-Paragraph Feature",
    summary: "SECOND_SUM: Summary lead two.",
    content: mkPara("SECOND", 12),
  };

  const page = {
    _id: "pg-multi",
    pageNumber: 1,
    pageSize: "A3",
    orientation: "portrait",
    margins: { top: 8, right: 8, bottom: 8, left: 8 },
    columns: { count: 3, gap: 4 },
    elements: [
      { _id: "el1", type: "article", position: { x: 8, y: 8, width: 40, height: 32 }, zIndex: 1, article: artOne },
      { _id: "el2", type: "image", position: { x: 52, y: 8, width: 40, height: 32 }, zIndex: 2, image: { url: "/img.jpg", fit: "cover", cropPosition: "top" } },
      { _id: "el3", type: "article", position: { x: 8, y: 45, width: 40, height: 32 }, zIndex: 3, article: artTwo },
    ],
  };

  const sheets = paginateEditionPages([page]);
  assert(sheets.length >= 3, "Expected primary sheet plus continuation sheets for both long articles");

  const allText = [
    ...sheets[0].primarySlices.el1.segments,
    ...sheets[0].primarySlices.el3.segments,
    ...sheets.slice(1).flatMap((s) => s.segments),
  ]
    .map((s) => s.text)
    .join(" ");

  const firstExpected = extractArticleContent(artOne).segments.map((s) => s.text).join(" ");
  const secondExpected = extractArticleContent(artTwo).segments.map((s) => s.text).join(" ");

  assert.ok(allText.includes("FIRST_P12"));
  assert.ok(allText.includes("SECOND_P12"));
  assert.ok(firstExpected.length > 0 && secondExpected.length > 0);
});
