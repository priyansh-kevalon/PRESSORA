import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import reactPlugin from "@vitejs/plugin-react";
import { createServer as createViteServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

const createSsrServer = async (define = {}) =>
  createViteServer({
    root: frontendRoot,
    configFile: false,
    cacheDir: null,
    plugins: [reactPlugin()],
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    define: {
      "import.meta.env.VITE_API_BASE_URL": JSON.stringify("/api/v1"),
      "import.meta.env.VITE_AUTH_API_BASE_URL": JSON.stringify(""),
      ...define,
    },
  });

test("1. resolveMediaUrl handles backend paths, Cloudinary HTTPS, data/blob URLs, and invalid inputs", async () => {
  const splitVite = await createSsrServer({
    "import.meta.env.VITE_BACKEND_ORIGIN": JSON.stringify(
      "https://pressora-backend.onrender.com///"
    ),
  });
  try {
    const { resolveMediaUrl, isBackendMediaPath } = await splitVite.ssrLoadModule(
      "/src/utils/mediaUrl.js?t=split"
    );

    assert.equal(isBackendMediaPath("/api/media/files/abc.png"), true);
    assert.equal(isBackendMediaPath("arbitrary/path.png"), false);
    assert.equal(isBackendMediaPath("https://res.cloudinary.com/demo/image/upload/a.png"), false);

    // Relative /api/media/files/... resolves cleanly with no duplicate or trailing slashes
    assert.equal(
      resolveMediaUrl("/api/media/files/69402cd0-bcad-4024-8f9c-ebf512a0fd83.jpg"),
      "https://pressora-backend.onrender.com/api/media/files/69402cd0-bcad-4024-8f9c-ebf512a0fd83.jpg"
    );
    assert.equal(
      resolveMediaUrl("///api/media//files/logo.png"),
      "https://pressora-backend.onrender.com/api/media/files/logo.png"
    );
    assert.equal(
      resolveMediaUrl("api/media/files/logo.png"),
      "https://pressora-backend.onrender.com/api/media/files/logo.png"
    );

    // Absolute Cloudinary HTTPS URL remains unchanged
    const cloudUrl =
      "https://res.cloudinary.com/pressora/image/upload/v1700000000/pressora/sample.png";
    assert.equal(resolveMediaUrl(cloudUrl), cloudUrl);

    // data:image/* and blob: URLs remain unchanged
    const dataUrl = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";
    const blobUrl = "blob:http://localhost:5173/550e8400-e29b-41d4-a716-446655440000";
    assert.equal(resolveMediaUrl(dataUrl), dataUrl);
    assert.equal(resolveMediaUrl(blobUrl), blobUrl);

    // Empty, null, invalid, dangerous, or arbitrary paths return "" (never prefixed with backendOrigin)
    assert.equal(resolveMediaUrl(""), "");
    assert.equal(resolveMediaUrl("   "), "");
    assert.equal(resolveMediaUrl(null), "");
    assert.equal(resolveMediaUrl(undefined), "");
    assert.equal(resolveMediaUrl(42), "");
    assert.equal(resolveMediaUrl("//evil.example.com/x.png"), "");
    assert.equal(resolveMediaUrl("javascript:alert(1)"), "");
    assert.equal(resolveMediaUrl("data:text/html,<script>alert(1)</script>"), "");
    assert.equal(resolveMediaUrl("ftp://example.com/image.png"), "");
    assert.equal(resolveMediaUrl("https://"), "");
    assert.equal(resolveMediaUrl("/arbitrary/relative/path.png"), "");
    assert.equal(resolveMediaUrl("random-string"), "");
  } finally {
    await splitVite.close();
  }

  const sameOriginVite = await createSsrServer({
    "import.meta.env.VITE_BACKEND_ORIGIN": JSON.stringify(""),
  });
  try {
    const { resolveMediaUrl } = await sameOriginVite.ssrLoadModule(
      "/src/utils/mediaUrl.js?t=same"
    );
    assert.equal(
      resolveMediaUrl("/api/media/files/local-dev.webp"),
      "/api/media/files/local-dev.webp"
    );
  } finally {
    await sameOriginVite.close();
  }
});

test("2. SafeMediaImage renders resolved images, missing-image fallbacks, and prevents onError retry loops", async () => {
  const vite = await createSsrServer({
    "import.meta.env.VITE_BACKEND_ORIGIN": JSON.stringify(
      "https://pressora-backend.onrender.com"
    ),
  });
  try {
    const SafeMediaImage = (
      await vite.ssrLoadModule("/src/components/common/SafeMediaImage.jsx")
    ).default;

    const cloudUrl = "https://res.cloudinary.com/demo/image/upload/v1/hero.jpg";
    const cloudHtml = renderToStaticMarkup(
      React.createElement(SafeMediaImage, {
        src: cloudUrl,
        alt: "Cloud hero",
      })
    );
    assert.match(cloudHtml, new RegExp(`src="${cloudUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`));

    const legacyHtml = renderToStaticMarkup(
      React.createElement(SafeMediaImage, {
        src: "/api/media/files/legacy-id.png",
        alt: "Legacy media",
      })
    );
    assert.match(
      legacyHtml,
      /src="https:\/\/pressora-backend\.onrender\.com\/api\/media\/files\/legacy-id\.png"/
    );

    const missingHtml = renderToStaticMarkup(
      React.createElement(SafeMediaImage, {
        src: "",
        alt: "Missing photo",
        fallbackLabel: "Featured image unavailable",
      })
    );
    assert.doesNotMatch(missingHtml, /<img\b/i);
    assert.match(missingHtml, /Featured image unavailable/);

    const invalidHtml = renderToStaticMarkup(
      React.createElement(SafeMediaImage, {
        src: "javascript:alert(1)",
        alt: "Invalid",
        fallback: React.createElement("span", null, "Custom Fallback"),
      })
    );
    assert.doesNotMatch(invalidHtml, /<img\b/i);
    assert.match(invalidHtml, /Custom Fallback/);

    // Verify SafeMediaImage guards against onError retry loops in source
    const safeImgSrc = fs.readFileSync(
      path.join(frontendRoot, "src/components/common/SafeMediaImage.jsx"),
      "utf8"
    );
    assert.match(safeImgSrc, /setFailedSrc\(resolvedSrc\)/);
    assert.match(safeImgSrc, /failedSrc !== resolvedSrc/);
  } finally {
    await vite.close();
  }
});

test("3. Frontend consumers render resolved Cloudinary & legacy URLs and fallbacks across Article, Dashboard, Designer & Print Preview", async () => {
  const vite = await createSsrServer({
    "import.meta.env.VITE_BACKEND_ORIGIN": JSON.stringify(
      "https://pressora-backend.onrender.com"
    ),
  });
  try {
    const AiArticleEditorPanel = (
      await vite.ssrLoadModule("/src/components/dashboard/AiArticleEditorPanel.jsx")
    ).default;
    const NewspaperDesignerCanvas = (
      await vite.ssrLoadModule("/src/components/dashboard/NewspaperDesignerCanvas.jsx")
    ).default;
    const UserAvatar = (
      await vite.ssrLoadModule("/src/components/common/UserAvatar.jsx")
    ).default;

    const cloudUrl = "https://res.cloudinary.com/demo/image/upload/v1/frontpage.jpg";
    const legacyUrl = "/api/media/files/550e8400-e29b-41d4-a716-446655440000.png";

    // AI Article Editor renders resolved legacy & Cloudinary URLs + fallback on invalid URL
    const articleHtml = renderToStaticMarkup(
      React.createElement(AiArticleEditorPanel, {
        draft: {
          title: "Cloud Featured Image Story",
          summary: "Summary text",
          content: "Body text",
          language: "English",
          section: "General",
          featuredImage: { url: legacyUrl, caption: "Press Photo", altText: "Press" },
        },
        onChangeDraft: () => {},
      })
    );
    assert.match(
      articleHtml,
      /src="https:\/\/pressora-backend\.onrender\.com\/api\/media\/files\/550e8400-e29b-41d4-a716-446655440000\.png"/
    );

    const cloudArticleHtml = renderToStaticMarkup(
      React.createElement(AiArticleEditorPanel, {
        draft: {
          title: "Cloud Featured Image Story",
          summary: "Summary text",
          content: "Body text",
          language: "English",
          section: "General",
          featuredImage: { url: cloudUrl, caption: "Cloud Photo", altText: "Cloud" },
        },
        onChangeDraft: () => {},
      })
    );
    assert.match(cloudArticleHtml, /https:\/\/res\.cloudinary\.com\/demo\/image\/upload\/v1\/frontpage\.jpg/);

    // Designer Canvas resolves relative media URL and keeps Cloudinary URL
    const canvasHtml = renderToStaticMarkup(
      React.createElement(NewspaperDesignerCanvas, {
        activePage: {
          pageSize: "A3",
          orientation: "portrait",
          columns: 3,
          columnGutterMm: 6,
          margins: { top: 12, right: 12, bottom: 12, left: 12 },
          elements: [
            {
              _cid: "img-1",
              type: "image",
              position: { x: 5, y: 10, width: 40, height: 25 },
              zIndex: 1,
              image: { url: legacyUrl, altText: "Legacy frame" },
            },
            {
              _cid: "img-2",
              type: "image",
              position: { x: 50, y: 10, width: 40, height: 25 },
              zIndex: 2,
              image: { url: cloudUrl, altText: "Cloud frame" },
            },
            {
              _cid: "img-3",
              type: "image",
              position: { x: 5, y: 40, width: 40, height: 25 },
              zIndex: 3,
              image: { url: "javascript:bad()", altText: "Bad frame" },
            },
          ],
        },
        canvasAspect: 297 / 420,
        canEdit: true,
        selectedElementId: "",
        onSelectElement: () => {},
        onChangeElements: () => {},
      })
    );
    assert.match(
      canvasHtml,
      /https:\/\/pressora-backend\.onrender\.com\/api\/media\/files\/550e8400-e29b-41d4-a716-446655440000\.png/
    );
    assert.match(
      canvasHtml,
      /https:\/\/res\.cloudinary\.com\/demo\/image\/upload\/v1\/frontpage\.jpg/
    );
    assert.match(canvasHtml, /Image unavailable/);

    // UserAvatar resolves relative URL and falls back to initials when invalid
    const avatarResolvedHtml = renderToStaticMarkup(
      React.createElement(UserAvatar, { name: "Asha Mehta", src: legacyUrl })
    );
    assert.match(
      avatarResolvedHtml,
      /https:\/\/pressora-backend\.onrender\.com\/api\/media\/files\/550e8400-e29b-41d4-a716-446655440000\.png/
    );

    const avatarFallbackHtml = renderToStaticMarkup(
      React.createElement(UserAvatar, { name: "Asha Mehta", src: "not-a-valid-path" })
    );
    assert.doesNotMatch(avatarFallbackHtml, /<img\b/i);
    assert.match(avatarFallbackHtml, /AM/);

    // Static check that EditionPrintPreviewPage, MediaAssetPicker, AdminDashboardWorkspace, NewspapersPage, NewspaperDetailsPage use resolveMediaUrl/SafeMediaImage
    const consumerFiles = [
      "src/pages/MediaLibraryPage.jsx",
      "src/components/dashboard/MediaAssetPicker.jsx",
      "src/components/dashboard/CreateArticleModal.jsx",
      "src/components/dashboard/AdminDashboardWorkspace.jsx",
      "src/pages/NewspapersPage.jsx",
      "src/pages/NewspaperDetailsPage.jsx",
      "src/components/dashboard/NewspaperFormWizard.jsx",
      "src/pages/EditionPrintPreviewPage.jsx",
      "src/pages/OrganizationSettingsPage.jsx",
    ];
    for (const relPath of consumerFiles) {
      const content = fs.readFileSync(path.join(frontendRoot, relPath), "utf8");
      assert.ok(
        content.includes("SafeMediaImage") || content.includes("resolveMediaUrl"),
        `${relPath} should use shared mediaUrl resolution or SafeMediaImage`
      );
    }

    // Verify EditionPrintPreviewPage protects ImageBlock against onError retry loop
    const printSrc = fs.readFileSync(
      path.join(frontendRoot, "src/pages/EditionPrintPreviewPage.jsx"),
      "utf8"
    );
    assert.match(printSrc, /resolveMediaUrl\(rawUrl\)/);
    assert.match(printSrc, /if\s*\(failedUrl !== resolvedUrl\)\s*\{\s*setFailedUrl\(resolvedUrl\);/);

    // Verify MediaAssetPicker preserves raw asset.url when passing back to callers (works for both Cloudinary & legacy)
    const pickerSrc = fs.readFileSync(
      path.join(frontendRoot, "src/components/dashboard/MediaAssetPicker.jsx"),
      "utf8"
    );
    assert.match(pickerSrc, /url:\s*asset\.url/);
  } finally {
    await vite.close();
  }
});
