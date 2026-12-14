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
  TEMPLATE_CATEGORIES,
  buildEmptyTemplateDraft,
  buildTemplatePayloadFromPage,
  applyTemplateToPageData,
  getTemplateZoneSummary,
} = await import("../src/utils/newspaperTemplateHelpers.js");

let viteServer;
let TemplateVisualPreview;
let TemplatePreviewModal;
let TemplateFormModal;
let SaveAsTemplateModal;
let TemplatePickerModal;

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

  TemplateVisualPreview = (
    await viteServer.ssrLoadModule("/src/components/dashboard/TemplateVisualPreview.jsx")
  ).default;
  TemplatePreviewModal = (
    await viteServer.ssrLoadModule("/src/components/dashboard/TemplatePreviewModal.jsx")
  ).default;
  TemplateFormModal = (
    await viteServer.ssrLoadModule("/src/components/dashboard/TemplateFormModal.jsx")
  ).default;
  SaveAsTemplateModal = (
    await viteServer.ssrLoadModule("/src/components/dashboard/SaveAsTemplateModal.jsx")
  ).default;
  TemplatePickerModal = (
    await viteServer.ssrLoadModule("/src/components/dashboard/TemplatePickerModal.jsx")
  ).default;
});

test.after(async () => {
  await viteServer?.close();
});

test("1. buildTemplatePayloadFromPage strips live article bindings and normalizes fonts cleanly", () => {
  const activePage = {
    pageNumber: 1,
    name: "Page One",
    pageSize: "CUSTOM",
    orientation: "landscape",
    customDimensions: { width: 320, height: 460, unit: "mm" },
    margins: { top: 12, right: 12, bottom: 14, left: 12 },
    columns: { count: 4, gap: 6 },
    masthead: { enabled: true, title: "CHRONICLE", tagline: "Daily", showDivider: true },
    header: { enabled: true, title: "FRONT", subtitle: "", showDate: true },
    footer: { enabled: true, leftText: "Pressora", showPageNumber: true },
    elements: [
      {
        type: "article",
        position: { x: 2, y: 4, width: 50, height: 60 },
        zIndex: 2,
        article: "67a000000000000000000123",
        typography: { fontFamily: "Georgia, serif", fontSize: 16, fontWeight: "700", textAlign: "left" },
      },
      {
        type: "image",
        position: { x: 54, y: 4, width: 44, height: 40 },
        zIndex: 2,
        image: { url: "https://example.com/live-photo.jpg", caption: "City view", altText: "City", fit: "cover", cropPosition: "top" },
      },
    ],
  };

  const payload = buildTemplatePayloadFromPage({
    page: activePage,
    name: "Saved Front Spread",
    category: "Front Page",
  });

  assert.equal(payload.name, "Saved Front Spread");
  assert.equal(payload.category, "Front Page");
  assert.deepEqual(payload.customDimensions, { widthMm: 320, heightMm: 460 });
  assert.equal(payload.elements.length, 2);
  assert.equal(payload.elements[0].article, null);
  assert.equal(payload.elements[0].typography.fontWeight, "bold");
  assert.equal(payload.elements[1].image.url, "");
  assert.equal(payload.elements[1].image.cropPosition, "top");
});

test("2. applyTemplateToPageData supports non-destructive preserve mode for placed articles & images", () => {
  const tpl = {
    _id: "tpl-001",
    name: "Three-Column News",
    pageSize: "A4",
    orientation: "portrait",
    margins: { top: 15, right: 14, bottom: 15, left: 14 },
    columns: { count: 3, gap: 6 },
    masthead: { enabled: false, title: "", tagline: "", showDivider: false },
    header: { enabled: true, title: "METRO", subtitle: "Daily", showDate: true },
    footer: { enabled: true, leftText: "Metro Desk", showPageNumber: true },
    elements: [
      { zoneId: "img1", type: "image", position: { x: 2, y: 2, width: 96, height: 25 }, zIndex: 2 },
      { zoneId: "art1", type: "article", position: { x: 2, y: 30, width: 30, height: 65 }, zIndex: 2 },
      { zoneId: "art2", type: "article", position: { x: 35, y: 30, width: 30, height: 65 }, zIndex: 2 },
    ],
  };

  const existingPage = {
    pageNumber: 1,
    name: "Page 1",
    elements: [
      { type: "article", position: { x: 5, y: 5, width: 40, height: 40 }, article: "art-A" },
      { type: "article", position: { x: 50, y: 5, width: 40, height: 40 }, article: "art-B" },
      { type: "article", position: { x: 5, y: 50, width: 40, height: 40 }, article: "art-C" },
      {
        type: "image",
        position: { x: 50, y: 50, width: 40, height: 40 },
        image: { url: "/media/lead.jpg", caption: "Lead", altText: "Lead", fit: "cover", cropPosition: "center" },
      },
    ],
  };

  const replaced = applyTemplateToPageData({ template: tpl, existingPage, mode: "replace" });
  assert.equal(replaced.templateId, "tpl-001");
  assert.equal(replaced.elements.length, 3);
  assert.equal(replaced.elements[1].article, null);

  const preserved = applyTemplateToPageData({ template: tpl, existingPage, mode: "preserve" });
  // 3 template zones + 1 overflow article (art-C) preserved cleanly
  assert.equal(preserved.elements.length, 4);
  assert.equal(preserved.elements[0].image.url, "/media/lead.jpg");
  assert.equal(preserved.elements[1].article, "art-A");
  assert.equal(preserved.elements[2].article, "art-B");
  assert.equal(preserved.elements[3].article, "art-C");
});

test("3. TemplateVisualPreview & all template modals render cleanly in SSR without runtime errors", () => {
  assert.ok(TEMPLATE_CATEGORIES.includes("Front Page"));
  const draft = { ...buildEmptyTemplateDraft(), _id: "tpl-custom", isBuiltIn: false, usageCount: 2 };
  const summary = getTemplateZoneSummary(draft);
  assert.equal(summary.article, 2);
  assert.equal(summary.image, 1);

  const previewHtml = renderToStaticMarkup(
    React.createElement(TemplateVisualPreview, { template: draft, detailed: true })
  );
  assert.match(previewHtml, /Lead Article Zone/);

  const modalPreviewHtml = renderToStaticMarkup(
    React.createElement(TemplatePreviewModal, {
      isOpen: true,
      template: draft,
      canManage: true,
      onClose: () => {},
      onDuplicate: () => {},
      onEdit: () => {},
      onApply: () => {},
    })
  );
  assert.match(modalPreviewHtml, /Page &amp; Print Geometry/);
  assert.match(modalPreviewHtml, /Used in 2 pages/);

  const formHtml = renderToStaticMarkup(
    React.createElement(TemplateFormModal, {
      isOpen: true,
      initialTemplate: null,
      onClose: () => {},
      onSubmit: () => {},
    })
  );
  assert.match(formHtml, /Create Newspaper Template/);
  assert.match(formHtml, /Layout Zones/);

  const saveAsHtml = renderToStaticMarkup(
    React.createElement(SaveAsTemplateModal, {
      isOpen: true,
      activePage: { name: "Front", pageSize: "A3", orientation: "portrait", elements: [] },
      onClose: () => {},
      onSave: () => {},
    })
  );
  assert.match(saveAsHtml, /Save Page Layout as Template/);

  const pickerHtml = renderToStaticMarkup(
    React.createElement(TemplatePickerModal, {
      isOpen: true,
      templates: [draft],
      hasExistingContent: true,
      onClose: () => {},
      onApplyTemplate: () => {},
    })
  );
  assert.match(pickerHtml, /Choose a Newspaper Page Template/);
});
