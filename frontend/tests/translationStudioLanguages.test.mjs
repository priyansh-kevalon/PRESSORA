import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import reactPlugin from "@vitejs/plugin-react";
import { createServer as createViteServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = path.resolve(__dirname, "..");

const {
  FALLBACK_LANGUAGES,
  buildDynamicLanguageOptions,
  filterLanguageOptions,
  languageLabel,
  resolveLanguageMetadata,
} = await import("../src/utils/bharatMeta.js");

let viteServer;
let TranslationStudioPanel;
let AiArticleEditorPanel;
let fetchLanguages;
let authApiClient;

test.before(async () => {
  const mockRouterPlugin = {
    name: "mock-router-ssr-translation-studio",
    enforce: "pre",
    resolveId(id) {
      if (id === "react-router-dom") return "/__mock-router-dom-translation.js";
      return null;
    },
    load(id) {
      if (id === "/__mock-router-dom-translation.js") {
        return `
          import React from "react";
          export const Link = ({ to, children, ...props }) => React.createElement("a", { href: to, ...props }, children);
          export const useNavigate = () => () => {};
          export const useSearchParams = () => [new URLSearchParams(), () => {}];
        `;
      }
      return null;
    },
  };

  viteServer = await createViteServer({
    root: FRONTEND_ROOT,
    configFile: false,
    cacheDir: null,
    plugins: [mockRouterPlugin, reactPlugin()],
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    ssr: { noExternal: ["react-router-dom"] },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
  });

  ({ fetchLanguages } = await viteServer.ssrLoadModule("/src/services/metaService.js"));
  ({ authApiClient } = await viteServer.ssrLoadModule("/src/services/apiClient.js"));

  const panels = await viteServer.ssrLoadModule(
    "/src/components/dashboard/AiNewsroomPanels.jsx"
  );
  TranslationStudioPanel = panels.TranslationStudioPanel;
  AiArticleEditorPanel = (
    await viteServer.ssrLoadModule(
      "/src/components/dashboard/AiArticleEditorPanel.jsx"
    )
  ).default;

  // Ensure AiNewsroomPage compiles cleanly with updated props
  await viteServer.ssrLoadModule("/src/pages/AiNewsroomPage.jsx");
});

test.after(async () => {
  await viteServer?.close();
});

test("1. Complete fallback catalog includes all 27 backend languages (21 Indian + 6 international)", () => {
  assert.equal(FALLBACK_LANGUAGES.length, 27);
  const indian = FALLBACK_LANGUAGES.filter((l) => l.isIndian);
  const intl = FALLBACK_LANGUAGES.filter((l) => !l.isIndian);
  assert.equal(indian.length, 21);
  assert.equal(intl.length, 6);

  const codes = new Set(FALLBACK_LANGUAGES.map((l) => l.code));
  for (const requiredCode of [
    "hi", "gu", "mr", "bn", "ta", "te", "kn", "ml", "pa", "or", "as", "ur",
    "sa", "ks", "kok", "mni", "ne", "brx", "doi", "mai", "sat",
    "en", "es", "fr", "de", "ar", "pt",
  ]) {
    assert.ok(codes.has(requiredCode), `Missing language code: ${requiredCode}`);
  }

  assert.equal(resolveLanguageMetadata("ur").direction, "rtl");
  assert.equal(resolveLanguageMetadata("ar").direction, "rtl");
  assert.equal(resolveLanguageMetadata("gu").direction, "ltr");
});

test("2. Dynamic catalog normalizes BCP-47 variants, prevents duplicates & preserves legacy entries", () => {
  const dynamicWithDupes = [
    { code: "hi", name: "Hindi", nativeName: "हिन्दी", script: "Devanagari", direction: "ltr", isIndian: true },
    { code: "hi-IN", name: "Hindi (India)", nativeName: "हिन्दी", script: "Devanagari", direction: "ltr", isIndian: true },
    { code: "gu_IN", name: "Gujarati", nativeName: "ગુજરાતી", script: "Gujarati", direction: "ltr", isIndian: true },
    { code: "mr", name: "Marathi", nativeName: "मराठी", script: "Devanagari", direction: "ltr", isIndian: true },
    { code: "en", name: "English", nativeName: "English", script: "Latin", direction: "ltr", isIndian: false },
  ];

  const merged = buildDynamicLanguageOptions(dynamicWithDupes, FALLBACK_LANGUAGES, {
    includeLegacy: ["Gujarati", "Custom Regional Dialect"],
  });

  // hi and hi-IN must collapse to one entry; Gujarati must not duplicate; legacy value preserved
  assert.equal(merged.filter((l) => l.code === "hi").length, 1);
  assert.equal(merged.filter((l) => l.code === "gu").length, 1);
  assert.ok(merged.some((l) => l.name === "Custom Regional Dialect"));

  // Searching filters while always preserving selected source & target values
  const filtered = filterLanguageOptions(FALLBACK_LANGUAGES, "اردو", ["English", "Gujarati"]);
  const filteredNames = filtered.map((l) => l.name);
  assert.ok(filteredNames.includes("Urdu"));
  assert.ok(filteredNames.includes("English"));
  assert.ok(filteredNames.includes("Gujarati"));
  assert.equal(filteredNames.includes("Spanish"), false);
});

test("3. TranslationStudioPanel renders all 27 dynamic languages with native names & RTL support", () => {
  const html = renderToStaticMarkup(
    React.createElement(TranslationStudioPanel, {
      languages: FALLBACK_LANGUAGES,
      draft: {
        title: "Regional Grid Modernization",
        summary: "Summary text",
        content: "Detailed paragraph content for translation.",
        language: "hi-IN",
        seoMetadata: {},
        translations: [
          {
            language: "Urdu",
            title: "علاقائی گرڈ کی جدید کاری",
            status: "draft",
          },
        ],
      },
      onAttachTranslation: () => {},
      onHistoryRecorded: () => {},
    })
  );

  assert.match(html, /Available Languages \(27\)/);
  // Key Indian languages & native names
  for (const needle of [
    "Gujarati (ગુજરાતી)",
    "Hindi (हिन्दी)",
    "Marathi (मराठी)",
    "Bengali (বাংলা)",
    "Tamil (தமிழ்)",
    "Telugu (తెలుగు)",
    "Kannada (ಕನ್ನಡ)",
    "Malayalam (മലയാളം)",
    "Odia (ଓଡ଼ିଆ)",
    "Santali (ᱥᱟᱱᱛᱟᱲᱤ)",
    "Urdu (اردو)",
    "Portuguese (Português)",
  ]) {
    assert.ok(html.includes(needle), `Missing language option in HTML: ${needle}`);
  }

  // BCP-47 draft language "hi-IN" synchronizes to Source Language "Hindi"
  assert.match(html, /HI · Devanagari · LTR/);
  // Attached Urdu translation carries RTL direction attribute
  assert.match(html, /dir="rtl"/);
  assert.match(html, /Translate Article Package/);
});

test("4. TranslationStudioPanel falls back cleanly to 27 languages when API/prop is empty & AiArticleEditorPanel renders all 27", async () => {
  const originalGet = authApiClient.get;
  authApiClient.get = async (url) => {
    if (url === "/meta/languages") {
      throw new Error("Simulated network outage");
    }
    return { data: {} };
  };

  try {
    await assert.rejects(() => fetchLanguages(), /Simulated network outage/);

    const fallbackHtml = renderToStaticMarkup(
      React.createElement(TranslationStudioPanel, {
        languages: [],
        draft: {
          title: "Fallback Check",
          content: "Body",
          language: "English",
          translations: [],
        },
        onAttachTranslation: () => {},
      })
    );

    assert.match(fallbackHtml, /Available Languages \(27\)/);
    assert.match(fallbackHtml, /Maithili \(मैथिली\)/);
    assert.match(fallbackHtml, /Arabic \(العربية\)/);

    const editorHtml = renderToStaticMarkup(
      React.createElement(AiArticleEditorPanel, {
        draft: {
          title: "Odia Story",
          language: "Odia",
          section: "General",
          seoMetadata: {},
          featuredImage: {},
          aiMetadata: {},
          translations: [],
        },
        languages: FALLBACK_LANGUAGES,
        onChangeDraft: () => {},
        newspapers: [],
        categories: [],
      })
    );
    assert.match(editorHtml, /Odia \(ଓଡ଼ିଆ\)/);
    assert.equal(languageLabel(resolveLanguageMetadata("brx")), "Bodo (बड़ो)");
  } finally {
    authApiClient.get = originalGet;
  }
});
