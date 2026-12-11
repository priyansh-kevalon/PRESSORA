import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import env from "../src/config/env.js";
import {
  invokeStructuredAi,
  sanitizeProviderErrorDetail,
  setAiProviderTransportForTesting,
} from "../src/services/ai/aiProvider.js";

const originalAi = { ...env.ai };
const originalFetch = global.fetch;

beforeEach(() => {
  setAiProviderTransportForTesting(null);
  env.ai = {
    ...originalAi,
    provider: "gemini",
    apiKey: "test-gemini-key",
    model: "gemini-2.5-flash",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    timeoutMs: 5000,
    maxRetries: 0,
    maxOutputTokens: 4096,
  };
});

afterEach(() => {
  setAiProviderTransportForTesting(null);
  env.ai = { ...originalAi };
  global.fetch = originalFetch;
});

test("sanitizeProviderErrorDetail redacts secrets and truncates", () => {
  const raw =
    'status=INVALID_ARGUMENT | message=bad key AIzaSyDUMMY_SECRET_1234567890 Bearer abc.def.ghi "x-goog-api-key":"SECRET"';
  const sanitized = sanitizeProviderErrorDetail(raw, 80);

  assert.equal(sanitized.includes("AIzaSyDUMMY_SECRET_1234567890"), false);
  assert.equal(sanitized.includes("abc.def.ghi"), false);
  assert.equal(sanitized.includes("SECRET"), false);
  assert.match(sanitized, /\[REDACTED\]/);
  assert.equal(sanitized.length <= 83, true); // includes trailing ...
});

test("Gemini 2.5 Flash JSON request includes thinkingConfig thinkingBudget 0", async () => {
  let capturedUrl = "";
  let capturedInit = null;

  global.fetch = async (url, init) => {
    capturedUrl = String(url);
    capturedInit = init;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
        usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 2, totalTokenCount: 3 },
      }),
    };
  };

  const result = await invokeStructuredAi({
    operationType: "news_generation",
    systemPrompt: "system",
    userPrompt: "user",
    validateOutput: (raw) => raw,
  });

  assert.deepEqual(result.data, { ok: true });
  assert.match(capturedUrl, /models\/gemini-2\.5-flash:generateContent$/);
  assert.equal(capturedInit.method, "POST");

  const body = JSON.parse(capturedInit.body);
  assert.equal(body.generationConfig.responseMimeType, "application/json");
  assert.deepEqual(body.generationConfig.thinkingConfig, { thinkingBudget: 0 });
  assert.equal(typeof body.generationConfig.temperature, "number");
  assert.equal(typeof body.generationConfig.maxOutputTokens, "number");
  assert.equal(body.systemInstruction.parts[0].text, "system");
  assert.equal(body.contents[0].parts[0].text, "user");
});

test("Gemini non-2.5-flash model does not add thinkingConfig by default", async () => {
  env.ai.model = "gemini-1.5-flash";
  let capturedBody = null;

  global.fetch = async (_url, init) => {
    capturedBody = JSON.parse(init.body);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
        usageMetadata: { promptTokenCount: 0, candidatesTokenCount: 0, totalTokenCount: 0 },
      }),
    };
  };

  await invokeStructuredAi({
    operationType: "news_generation",
    systemPrompt: "system",
    userPrompt: "user",
    validateOutput: (raw) => raw,
  });

  assert.equal(capturedBody.generationConfig.responseMimeType, "application/json");
  assert.equal("thinkingConfig" in capturedBody.generationConfig, false);
});

test("Gemini HTTP 400 returns safe generic error and logs sanitized provider detail", async () => {
  const errors = [];
  const originalError = console.error;
  console.error = (...args) => errors.push(args.join(" "));

  global.fetch = async () => ({
    ok: false,
    status: 400,
    clone() {
      return this;
    },
    json: async () => ({
      error: {
        status: "INVALID_ARGUMENT",
        message: "Bad request for AIzaSyREALISH_KEY_SHOULD_NOT_LEAK",
      },
    }),
    text: async () => "",
  });

  try {
    await assert.rejects(
      () =>
        invokeStructuredAi({
          operationType: "news_generation",
          systemPrompt: "system",
          userPrompt: "user",
          validateOutput: (raw) => raw,
        }),
      (err) => {
        assert.equal(err.statusCode, 502);
        assert.equal(
          err.message,
          "AI provider rejected the request payload or model configuration (HTTP 400)."
        );
        assert.equal(err.message.includes("AIza"), false);
        assert.match(String(err.providerDetail || ""), /INVALID_ARGUMENT/);
        assert.equal(String(err.providerDetail || "").includes("AIzaSyREALISH_KEY_SHOULD_NOT_LEAK"), false);
        return true;
      }
    );

    const joined = errors.join("\n");
    assert.match(joined, /Gemini provider error \(HTTP 400, model=gemini-2.5-flash\)/);
    assert.match(joined, /INVALID_ARGUMENT/);
    assert.equal(joined.includes("AIzaSyREALISH_KEY_SHOULD_NOT_LEAK"), false);
  } finally {
    console.error = originalError;
  }
});

test("OpenAI-compatible request path remains unchanged (compatibility smoke)", async () => {
  env.ai.provider = "openai";
  env.ai.model = "gpt-4o-mini";
  env.ai.baseUrl = "https://api.openai.com/v1";
  let capturedUrl = "";
  let capturedBody = null;

  global.fetch = async (url, init) => {
    capturedUrl = String(url);
    capturedBody = JSON.parse(init.body);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: '{"ok":true}' } }],
        usage: { prompt_tokens: 1, completion_tokens: 2, total_tokens: 3 },
      }),
    };
  };

  const result = await invokeStructuredAi({
    operationType: "news_generation",
    systemPrompt: "system",
    userPrompt: "user",
    validateOutput: (raw) => raw,
  });

  assert.deepEqual(result.data, { ok: true });
  assert.equal(capturedUrl, "https://api.openai.com/v1/chat/completions");
  assert.equal(capturedBody.model, "gpt-4o-mini");
  assert.deepEqual(capturedBody.response_format, { type: "json_object" });
});
