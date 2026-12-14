import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

import env from "../src/config/env.js";
import {
  getPublicAiStatus,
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
    model: "",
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

test("sanitizeProviderErrorDetail redacts secrets including AIza and AQ tokens and truncates", () => {
  const raw =
    'status=INVALID_ARGUMENT | message=bad key AIzaSyDUMMY_SECRET_1234567890 and AQ.Ab8RN6DUMMY_SECRET_TOKEN_12345 Bearer abc.def.ghi "x-goog-api-key":"SECRET"';
  const sanitized = sanitizeProviderErrorDetail(raw, 140);

  assert.equal(sanitized.includes("AIzaSyDUMMY_SECRET_1234567890"), false);
  assert.equal(sanitized.includes("AQ.Ab8RN6DUMMY_SECRET_TOKEN_12345"), false);
  assert.equal(sanitized.includes("abc.def.ghi"), false);
  assert.equal(sanitized.includes("SECRET"), false);
  assert.match(sanitized, /\[REDACTED\]/);
  assert.equal(sanitized.length <= 143, true); // includes trailing ...
});

test("Default Gemini model uses gemini-3.5-flash-lite without thinkingBudget when AI_MODEL is unset", async () => {
  let capturedUrl = "";
  let capturedBody = null;

  global.fetch = async (url, init) => {
    capturedUrl = String(url);
    capturedBody = JSON.parse(init.body);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
        usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 2, totalTokenCount: 3 },
      }),
    };
  };

  assert.equal(getPublicAiStatus(true).model, "gemini-3.5-flash-lite");

  const result = await invokeStructuredAi({
    operationType: "news_generation",
    systemPrompt: "system",
    userPrompt: "user",
    validateOutput: (raw) => raw,
  });

  assert.deepEqual(result.data, { ok: true });
  assert.equal(result.model, "gemini-3.5-flash-lite");
  assert.match(capturedUrl, /models\/gemini-3\.5-flash-lite:generateContent$/);
  assert.equal(capturedBody.generationConfig.responseMimeType, "application/json");
  assert.equal("thinkingConfig" in capturedBody.generationConfig, false);
});

test("Explicit Gemini 2.5 Flash override includes thinkingConfig thinkingBudget 0", async () => {
  env.ai.model = "gemini-2.5-flash";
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
    assert.match(joined, /Gemini provider error \(HTTP 400, model=gemini-3\.5-flash-lite\)/);
    assert.match(joined, /INVALID_ARGUMENT/);
    assert.equal(joined.includes("AIzaSyREALISH_KEY_SHOULD_NOT_LEAK"), false);
  } finally {
    console.error = originalError;
  }
});

test("OpenAI-compatible request path sends Bearer apiKey and remains unchanged (compatibility smoke)", async () => {
  env.ai.provider = "openai";
  env.ai.model = "gpt-4o-mini";
  env.ai.baseUrl = "https://api.openai.com/v1";
  let capturedUrl = "";
  let capturedHeaders = null;
  let capturedBody = null;

  global.fetch = async (url, init) => {
    capturedUrl = String(url);
    capturedHeaders = init.headers;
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
  assert.equal(capturedHeaders.Authorization, `Bearer ${env.ai.apiKey}`);
  assert.equal(capturedBody.model, "gpt-4o-mini");
  assert.deepEqual(capturedBody.response_format, { type: "json_object" });
});

test("Anthropic request path sends x-api-key header cleanly (compatibility smoke)", async () => {
  env.ai.provider = "anthropic";
  env.ai.model = "claude-3-5-sonnet-latest";
  env.ai.baseUrl = "";
  let capturedUrl = "";
  let capturedHeaders = null;

  global.fetch = async (url, init) => {
    capturedUrl = String(url);
    capturedHeaders = init.headers;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        content: [{ text: '{"ok":true}' }],
        usage: { input_tokens: 1, output_tokens: 2 },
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
  assert.equal(capturedUrl, "https://api.anthropic.com/v1/messages");
  assert.equal(capturedHeaders["x-api-key"], env.ai.apiKey);
});

test("Gemini Express Mode AQ key routes to aiplatform publishers endpoint with x-goog-api-key", async () => {
  env.ai.apiKey = "AQ.Ab8RN6DUMMY_EXPRESS_TOKEN_1234567890";
  env.ai.baseUrl = "";
  let capturedUrl = "";
  let capturedHeaders = null;
  let capturedBody = null;

  global.fetch = async (url, init) => {
    capturedUrl = String(url);
    capturedHeaders = init.headers;
    capturedBody = JSON.parse(init.body);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
        usageMetadata: { promptTokenCount: 2, candidatesTokenCount: 3, totalTokenCount: 5 },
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
  assert.equal(
    capturedUrl,
    "https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-3.5-flash-lite:generateContent"
  );
  assert.equal(capturedHeaders["x-goog-api-key"], env.ai.apiKey);
  assert.equal("Authorization" in capturedHeaders, false);
  assert.equal(capturedBody.generationConfig.responseMimeType, "application/json");
});

test("Standard AIza Gemini key uses Generative Language API when baseUrl is unset", async () => {
  env.ai.apiKey = "AIzaSyDUMMY_STANDARD_KEY_1234567890";
  env.ai.baseUrl = "";
  let capturedUrl = "";
  let capturedHeaders = null;

  global.fetch = async (url, init) => {
    capturedUrl = String(url);
    capturedHeaders = init.headers;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
        usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 },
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
  assert.equal(
    capturedUrl,
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"
  );
  assert.equal(capturedHeaders["x-goog-api-key"], env.ai.apiKey);
});

test("Gemini AQ key falls back to Generative Language API when Express endpoint rejects credential", async () => {
  env.ai.apiKey = "AQ.Ab8RN6DUMMY_AISTUDIO_KEY_1234567890";
  env.ai.baseUrl = "";
  const calledUrls = [];

  global.fetch = async (url) => {
    const target = String(url);
    calledUrls.push(target);
    if (target.includes("aiplatform.googleapis.com")) {
      return {
        ok: false,
        status: 400,
        clone() {
          return this;
        },
        json: async () => ({
          error: {
            status: "INVALID_ARGUMENT",
            message: "API key not valid. Please pass a valid API key.",
          },
        }),
        text: async () => "",
      };
    }

    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
        usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 },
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
  assert.deepEqual(calledUrls, [
    "https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-3.5-flash-lite:generateContent",
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
  ]);
});

test("Gemini HTTP 400 invalid credential classifies clearly and redacts AQ token", async () => {
  env.ai.apiKey = "AQ.Ab8RN6BAD_CREDENTIAL_TOKEN_1234567890";
  env.ai.baseUrl = "";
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
        message: `API key not valid. Please pass a valid API key. (${env.ai.apiKey})`,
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
          "AI provider rejected authentication credentials (HTTP 400). Verify AI_API_KEY and AI_PROVIDER."
        );
        assert.equal(err.providerDetail.includes(env.ai.apiKey), false);
        assert.match(err.providerDetail, /\[REDACTED\]/);
        return true;
      }
    );

    const joined = errors.join("\n");
    assert.equal(joined.includes(env.ai.apiKey), false);
    assert.match(joined, /\[REDACTED\]/);
  } finally {
    console.error = originalError;
  }
});
