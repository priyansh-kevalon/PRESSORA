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
  buildAiArticleSavePayload,
  buildTranslationPatchPayload,
  persistAiEditorDraft,
} = await import("../src/utils/bharatMeta.js");

test("1. buildAiArticleSavePayload includes status & derived languageCode for new AI drafts", () => {
  const payload = buildAiArticleSavePayload({
    title: "ગુજરાત ટેક સમાચાર",
    summary: "સારાંશ.",
    content: "સમાચાર વિગત.",
    language: "Gujarati",
    translations: [{ language: "Hindi", title: "हिन्दी", content: "हिन्दी पाठ" }],
  });

  assert.equal(payload.language, "Gujarati");
  assert.equal(payload.languageCode, "gu");
  assert.equal(payload.status, "Draft");
  assert.equal(payload.translations.length, 1);
  assert.equal("expectedVersion" in payload, false);
});

test("2. buildAiArticleSavePayload omits workflow status and includes expectedVersion when updating saved AI articles", () => {
  const payload = buildAiArticleSavePayload(
    {
      savedArticleId: "65f0c1a2b3d4e5f601234567",
      savedStatus: "Draft",
      workflowVersion: 3,
      title: "Updated Hindi Draft",
      content: "Content body.",
      language: "Hindi",
      translations: [
        { language: "Gujarati", title: "ગુજરાતી", content: "સામગ્રી" },
        { language: "Urdu", title: "اردو", content: "مواد" },
      ],
    },
    { targetStatus: "Submitted" }
  );

  assert.equal("status" in payload, false);
  assert.equal(payload.expectedVersion, 3);
  assert.equal(payload.language, "Hindi");
  assert.equal(payload.languageCode, "hi");
  assert.equal(payload.translations.length, 2);
});

test("3. AiArticleEditorPanel updates button labels and editorial workflow actions cleanly by savedStatus", async () => {
  const vite = await createViteServer({
    root: frontendRoot,
    configFile: false,
    cacheDir: null,
    plugins: [reactPlugin()],
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
  });

  try {
    const AiArticleEditorPanel = (
      await vite.ssrLoadModule("/src/components/dashboard/AiArticleEditorPanel.jsx")
    ).default;

    const unsavedHtml = renderToStaticMarkup(
      React.createElement(AiArticleEditorPanel, {
        draft: {
          title: "Unsaved Draft",
          content: "Story body.",
          language: "English",
        },
        onChangeDraft: () => {},
      })
    );
    assert.match(unsavedHtml, /Save Draft/);
    assert.match(unsavedHtml, /Submit for Editorial Review/);

    const savedDraftHtml = renderToStaticMarkup(
      React.createElement(AiArticleEditorPanel, {
        draft: {
          savedArticleId: "65f0c1a2b3d4e5f601234567",
          savedStatus: "Draft",
          workflowVersion: 1,
          title: "Saved Draft",
          content: "Story body.",
          language: "Gujarati",
        },
        onChangeDraft: () => {},
      })
    );
    assert.match(savedDraftHtml, /Save Changes/);
    assert.match(savedDraftHtml, /Submit for Editorial Review/);

    const submittedHtml = renderToStaticMarkup(
      React.createElement(AiArticleEditorPanel, {
        draft: {
          savedArticleId: "65f0c1a2b3d4e5f601234567",
          savedStatus: "Submitted",
          workflowVersion: 2,
          title: "Submitted Draft",
          content: "Story body.",
          language: "Gujarati",
        },
        onChangeDraft: () => {},
      })
    );
    assert.match(submittedHtml, /Save Changes/);
    assert.doesNotMatch(submittedHtml, /Submit for Editorial Review/);
  } finally {
    await vite.close();
  }
});

test("4. buildTranslationPatchPayload sends expectedVersion and languageCode cleanly", () => {
  const patchPayload = buildTranslationPatchPayload(
    {
      targetLanguage: "Urdu",
      targetLanguageCode: "ur",
      headline: "اردو عنوان",
      summary: "خلاصہ",
      content: "اردو مضمون۔",
      status: "draft",
      provider: "openai",
      model: "gpt-4o-mini",
    },
    {
      savedArticleId: "65f0c1a2b3d4e5f601234567",
      workflowVersion: 4,
    }
  );

  assert.equal(patchPayload.expectedVersion, 4);
  assert.equal(patchPayload.translation.language, "Urdu");
  assert.equal(patchPayload.translation.languageCode, "ur");
  assert.equal(patchPayload.translation.title, "اردو عنوان");
});

test("5. Failed canonical submit after successful PATCH preserves incremented workflowVersion for retry without 409 conflict", async () => {
  let state = {
    savedArticleId: "65f0c1a2b3d4e5f601234567",
    savedStatus: "Draft",
    workflowVersion: 1,
    title: "Draft Title",
    content: "Body text.",
    language: "Gujarati",
    languageCode: "gu",
    translations: [],
  };

  let dbVersion = 1;
  let shouldFailSubmit = true;

  const mockUpdateAiArticle = async (_id, payload) => {
    if (payload.expectedVersion !== dbVersion) {
      throw new Error(`409 Stale workflowVersion: expected ${dbVersion}, got ${payload.expectedVersion}`);
    }
    dbVersion += 1;
    return {
      data: {
        article: {
          id: state.savedArticleId,
          status: state.savedStatus,
          workflowVersion: dbVersion,
          language: payload.language,
          languageCode: payload.languageCode,
          translations: payload.translations,
        },
      },
    };
  };

  const mockSubmitWorkflowArticle = async (_id, { expectedVersion }) => {
    if (expectedVersion !== dbVersion) {
      throw new Error(`409 Stale submit version`);
    }
    if (shouldFailSubmit) {
      throw new Error("Simulated transient submit error");
    }
    dbVersion += 1;
    return {
      data: {
        article: {
          id: state.savedArticleId,
          status: "Submitted",
          workflowVersion: dbVersion,
          language: state.language,
          languageCode: state.languageCode,
          translations: state.translations,
        },
      },
    };
  };

  const onSyncSaved = (saved, payload) => {
    state = {
      ...state,
      savedArticleId: saved.id,
      savedStatus: saved.status,
      workflowVersion: saved.workflowVersion,
      languageCode: saved.languageCode ?? payload.languageCode,
      translations: saved.translations,
    };
  };

  // First attempt: PATCH succeeds (dbVersion -> 2), then submit rejects
  await assert.rejects(
    () =>
      persistAiEditorDraft({
        draft: state,
        targetStatus: "Submitted",
        updateAiArticle: mockUpdateAiArticle,
        submitWorkflowArticle: mockSubmitWorkflowArticle,
        onSyncSaved,
      }),
    /Simulated transient submit error/
  );

  // Critical Major Fix assertion: draft.workflowVersion is already updated to 2 (not stale 1!)
  assert.equal(state.workflowVersion, 2);
  assert.equal(state.savedStatus, "Draft");

  // Retry succeeds cleanly without 409 conflict
  shouldFailSubmit = false;
  const retried = await persistAiEditorDraft({
    draft: state,
    targetStatus: "Submitted",
    updateAiArticle: mockUpdateAiArticle,
    submitWorkflowArticle: mockSubmitWorkflowArticle,
    onSyncSaved,
  });

  assert.equal(retried.status, "Submitted");
  assert.equal(state.savedStatus, "Submitted");
  assert.equal(state.workflowVersion, 4);
});
