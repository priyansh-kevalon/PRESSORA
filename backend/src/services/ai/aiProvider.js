import env from "../../config/env.js";
import ApiError from "../../utils/ApiError.js";

const DEFAULT_MODELS = Object.freeze({
  openai: "gpt-4o-mini",
  openai_compatible: "gpt-4o-mini",
  gemini: "gemini-3.5-flash-lite",
  anthropic: "claude-3-5-sonnet-latest",
});

const GEMINI_DEVELOPER_BASE_URL =
  "https://generativelanguage.googleapis.com/v1beta";
const GEMINI_VERTEX_EXPRESS_BASE_URL =
  "https://aiplatform.googleapis.com/v1/publishers/google";

const SUPPORTED_PROVIDERS = new Set(Object.keys(DEFAULT_MODELS));

const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

let testTransportOverride = null;

/**
 * Allows automated integration tests to inject a deterministic transport
 * without ever hardcoding fake production AI outputs.
 */
export const setAiProviderTransportForTesting = (fn) => {
  testTransportOverride = typeof fn === "function" ? fn : null;
};

export const stripUnsafeHtmlAndCode = (input = "") =>
  String(input || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/javascript:/gi, "")
    .replace(/\son\w+\s*=/gi, " ")
    .trim();

export const getAiConfig = () => {
  const provider = env.ai.provider;
  const apiKey = env.ai.apiKey;
  const model = env.ai.model || DEFAULT_MODELS[provider] || "";

  let configurationIssue = "";
  if (!provider && !apiKey) {
    configurationIssue = "AI_PROVIDER and AI_API_KEY are not set.";
  } else if (!provider) {
    configurationIssue = "AI_PROVIDER is not set.";
  } else if (!SUPPORTED_PROVIDERS.has(provider)) {
    configurationIssue = `Unsupported AI_PROVIDER "${provider}". Supported: ${Array.from(
      SUPPORTED_PROVIDERS
    ).join(", ")}.`;
  } else if (!apiKey) {
    configurationIssue = `AI_API_KEY is missing for provider "${provider}".`;
  } else if (
    env.ai.baseUrl &&
    !/^https?:\/\/.+/i.test(env.ai.baseUrl)
  ) {
    configurationIssue =
      "AI_API_BASE_URL must begin with http:// or https://.";
  }

  const configured = !configurationIssue;
  const maxOutputTokens = Math.min(
    Math.max(Number.parseInt(env.ai.maxOutputTokens || "4096", 10) || 4096, 512),
    16384
  );

  return {
    configured,
    configurationIssue,
    provider,
    model,
    baseUrl: env.ai.baseUrl,
    timeoutMs: env.ai.timeoutMs,
    maxRetries: env.ai.maxRetries,
    maxOutputTokens,
  };
};

export const getPublicAiStatus = (isAdmin = false) => {
  const cfg = getAiConfig();
  return {
    configured: cfg.configured,
    supportedProviders: Array.from(SUPPORTED_PROVIDERS),
    ...(isAdmin && {
      provider: cfg.provider || null,
      model: cfg.model || null,
      timeoutMs: cfg.timeoutMs,
      maxRetries: cfg.maxRetries,
      ...(cfg.configurationIssue && {
        configurationIssue: cfg.configurationIssue,
      }),
    }),
  };
};

const SENSITIVE_ERROR_PATTERNS = [
  /AIza[0-9A-Za-z\-_]{10,}/g, // Google AI Studio API key-like tokens
  /AQ\.[0-9A-Za-z\-_.]{10,}/g, // Google AQ authorization / Express Mode tokens
  /sk-[A-Za-z0-9]{10,}/g, // OpenAI-style keys
  /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
  /"x-goog-api-key"\s*:\s*"[^"]*"/gi,
  /"apiKey"\s*:\s*"[^"]*"/gi,
  /"authorization"\s*:\s*"[^"]*"/gi,
];

export const sanitizeProviderErrorDetail = (value, maxLength = 500) => {
  let text = typeof value === "string" ? value : "";
  if (!text && value && typeof value === "object") {
    try {
      text = JSON.stringify(value);
    } catch {
      text = "";
    }
  }
  text = String(text || "")
    .replace(/\s+/g, " ")
    .trim();
  for (const pattern of SENSITIVE_ERROR_PATTERNS) {
    text = text.replace(pattern, "[REDACTED]");
  }
  if (text.length > maxLength) {
    text = `${text.slice(0, maxLength)}...`;
  }
  return text;
};

const extractGeminiErrorDetail = (body) => {
  if (!body || typeof body !== "object") {
    return sanitizeProviderErrorDetail(body);
  }

  const err = body.error || {};
  const parts = [
    err.status ? `status=${String(err.status)}` : "",
    err.message ? `message=${String(err.message)}` : "",
  ].filter(Boolean);

  return sanitizeProviderErrorDetail(parts.join(" | ") || body);
};

const isInvalidCredentialDetail = (safeDetail = "") =>
  /API_KEY_INVALID|API key not valid|invalid api key|PERMISSION_DENIED|UNAUTHENTICATED|ACCESS_TOKEN_TYPE_UNSUPPORTED/i.test(
    String(safeDetail || "")
  );

const buildProviderHttpError = (status, safeDetail = "") => {
  if (status === 401 || status === 403) {
    const err = new ApiError(
      502,
      `AI provider rejected authentication credentials (HTTP ${status}). Verify AI_API_KEY and AI_PROVIDER.`
    );
    err.httpStatus = status;
    if (safeDetail) err.providerDetail = safeDetail;
    return err;
  }

  if (status === 404) {
    const err = new ApiError(
      502,
      "Configured AI model or endpoint was not found by provider (HTTP 404). Verify AI_MODEL and AI_API_BASE_URL."
    );
    err.httpStatus = status;
    if (safeDetail) err.providerDetail = safeDetail;
    return err;
  }

  if (status === 400) {
    const message = isInvalidCredentialDetail(safeDetail)
      ? "AI provider rejected authentication credentials (HTTP 400). Verify AI_API_KEY and AI_PROVIDER."
      : "AI provider rejected the request payload or model configuration (HTTP 400).";
    const err = new ApiError(502, message);
    err.httpStatus = status;
    if (safeDetail) err.providerDetail = safeDetail;
    return err;
  }

  const err = new ApiError(
    RETRYABLE_STATUSES.has(status) ? 503 : 502,
    `AI provider returned temporary or upstream error (HTTP ${status}).`
  );
  err.httpStatus = status;
  if (safeDetail) err.providerDetail = safeDetail;
  return err;
};

const buildGeminiGenerationConfig = ({ temperature, maxOutputTokens, model }) => {
  const config = {
    temperature,
    maxOutputTokens,
    responseMimeType: "application/json",
  };

  // Gemini 2.5 Flash/Flash-Lite support explicit thinking budgets. For structured JSON
  // generation, disable thinking to avoid budget incompatibilities and 400 errors.
  const normalizedModel = String(model || "").trim().toLowerCase();
  if (/^gemini-2\.5-flash(?:-lite)?(?:$|[.-])/.test(normalizedModel)) {
    config.thinkingConfig = { thinkingBudget: 0 };
  }

  return config;
};

const parseJsonFromModelText = (rawText) => {
  if (rawText && typeof rawText === "object") {
    return rawText;
  }

  let text = String(rawText || "").trim();
  if (!text) {
    throw new ApiError(502, "AI provider returned an empty response.");
  }

  if (text.startsWith("```")) {
    text = text
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
  }

  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    text = text.slice(firstBrace, lastBrace + 1);
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(
      502,
      "Received malformed JSON structured output from AI provider."
    );
  }
};

const fetchWithTimeout = async (url, options, timeoutMs) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (err) {
    if (err.name === "AbortError") {
      throw new ApiError(
        504,
        `AI provider request timed out after ${timeoutMs}ms.`
      );
    }
    throw new ApiError(502, "Network error while contacting AI provider.");
  } finally {
    clearTimeout(timer);
  }
};

const callOpenAiCompatible = async ({
  cfg,
  apiKey,
  systemPrompt,
  userPrompt,
  temperature,
  maxOutputTokens,
}) => {
  const baseUrl = cfg.baseUrl || "https://api.openai.com/v1";
  const endpoint = `${baseUrl}/chat/completions`;

  const response = await fetchWithTimeout(
    endpoint,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature,
        max_tokens: maxOutputTokens,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    },
    cfg.timeoutMs
  );

  if (!response.ok) {
    throw buildProviderHttpError(response.status);
  }

  const data = await response.json().catch(() => null);
  const rawContent = data?.choices?.[0]?.message?.content || "";
  const usage = {
    promptTokens: data?.usage?.prompt_tokens || 0,
    completionTokens: data?.usage?.completion_tokens || 0,
    totalTokens: data?.usage?.total_tokens || 0,
    estimated: false,
  };

  return { rawContent, usage };
};

const isGeminiExpressAqKey = (apiKey = "") =>
  /^AQ\.[0-9A-Za-z\-_.]{10,}$/.test(String(apiKey || "").trim());

const buildGeminiEndpoint = (baseUrl, model) => {
  const cleanBase = String(baseUrl || "").trim().replace(/\/+$/, "");
  const cleanModel = String(model || "").trim().replace(/^models\//i, "");
  return `${cleanBase}/models/${encodeURIComponent(cleanModel)}:generateContent`;
};

const resolveGeminiEndpoints = (cfg, apiKey = "") => {
  if (cfg.baseUrl) {
    return [buildGeminiEndpoint(cfg.baseUrl, cfg.model)];
  }
  if (isGeminiExpressAqKey(apiKey)) {
    return [
      buildGeminiEndpoint(GEMINI_VERTEX_EXPRESS_BASE_URL, cfg.model),
      buildGeminiEndpoint(GEMINI_DEVELOPER_BASE_URL, cfg.model),
    ];
  }
  return [buildGeminiEndpoint(GEMINI_DEVELOPER_BASE_URL, cfg.model)];
};

const readGeminiErrorDetail = async (response) => {
  let responseBody = null;
  try {
    responseBody = await response.clone().json();
  } catch {
    try {
      responseBody = await response.text();
    } catch {
      responseBody = null;
    }
  }
  return extractGeminiErrorDetail(responseBody);
};

const callGemini = async ({
  cfg,
  apiKey,
  systemPrompt,
  userPrompt,
  temperature,
  maxOutputTokens,
}) => {
  const endpoints = resolveGeminiEndpoints(cfg, apiKey);
  const requestBody = JSON.stringify({
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: "user", parts: [{ text: userPrompt }] }],
    generationConfig: buildGeminiGenerationConfig({
      temperature,
      maxOutputTokens,
      model: cfg.model,
    }),
  });

  let response = null;
  let safeDetail = "";

  for (let idx = 0; idx < endpoints.length; idx += 1) {
    const endpoint = endpoints[idx];
    response = await fetchWithTimeout(
      endpoint,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: requestBody,
      },
      cfg.timeoutMs
    );

    if (response.ok) {
      break;
    }

    safeDetail = await readGeminiErrorDetail(response);
    const hasFallback = idx < endpoints.length - 1;
    const shouldTryFallback =
      hasFallback &&
      (response.status === 401 ||
        response.status === 403 ||
        response.status === 404 ||
        (response.status === 400 && isInvalidCredentialDetail(safeDetail)));

    if (!shouldTryFallback) {
      const err = buildProviderHttpError(response.status, safeDetail);
      if (safeDetail) {
        console.error(
          `[AI] Gemini provider error (HTTP ${response.status}, model=${cfg.model || "unknown"}): ${safeDetail}`
        );
      }
      throw err;
    }
  }

  const data = await response.json().catch(() => null);
  const parts = Array.isArray(data?.candidates?.[0]?.content?.parts)
    ? data.candidates[0].content.parts
    : [];
  const rawContent =
    parts
      .filter((part) => !part?.thought && typeof part?.text === "string")
      .map((part) => part.text)
      .join("") ||
    parts[0]?.text ||
    "";
  const usage = {
    promptTokens: data?.usageMetadata?.promptTokenCount || 0,
    completionTokens: data?.usageMetadata?.candidatesTokenCount || 0,
    totalTokens: data?.usageMetadata?.totalTokenCount || 0,
    estimated: false,
  };

  return { rawContent, usage };
};

const callAnthropic = async ({
  cfg,
  apiKey,
  systemPrompt,
  userPrompt,
  temperature,
  maxOutputTokens,
}) => {
  const baseUrl = cfg.baseUrl || "https://api.anthropic.com/v1";
  const endpoint = `${baseUrl}/messages`;

  const response = await fetchWithTimeout(
    endpoint,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: maxOutputTokens,
        temperature,
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
      }),
    },
    cfg.timeoutMs
  );

  if (!response.ok) {
    throw buildProviderHttpError(response.status);
  }

  const data = await response.json().catch(() => null);
  const rawContent = data?.content?.[0]?.text || "";
  const promptTokens = data?.usage?.input_tokens || 0;
  const completionTokens = data?.usage?.output_tokens || 0;
  const usage = {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    estimated: false,
  };

  return { rawContent, usage };
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const ensureNonEmptyString = (value, fieldName) => {
  const cleaned = stripUnsafeHtmlAndCode(value);
  if (!cleaned) {
    throw new ApiError(
      502,
      `AI provider returned invalid or missing "${fieldName}" field.`
    );
  }
  return cleaned;
};

export const ensureStringArray = (value, fallback = [], maxItems = 15) => {
  if (!Array.isArray(value)) return fallback;
  return value
    .map((item) => stripUnsafeHtmlAndCode(item))
    .filter(Boolean)
    .slice(0, maxItems);
};

export const invokeStructuredAi = async ({
  operationType,
  systemPrompt,
  userPrompt,
  validateOutput,
  temperature = 0.3,
  maxOutputTokens: requestedMaxTokens = null,
}) => {
  const cfg = getAiConfig();
  const maxOutputTokens = Math.min(
    Math.max(
      Number.parseInt(requestedMaxTokens || cfg.maxOutputTokens || 4096, 10) ||
        4096,
      512
    ),
    16384
  );

  if (!testTransportOverride && !cfg.configured) {
    throw new ApiError(
      503,
      "AI provider is not configured. Set AI_PROVIDER (openai, gemini, anthropic, or openai_compatible) and AI_API_KEY in backend environment variables."
    );
  }

  const maxAttempts = cfg.maxRetries + 1;
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      let result;
      if (testTransportOverride) {
        result = await Promise.race([
          testTransportOverride({
            operationType,
            systemPrompt,
            userPrompt,
            temperature,
            maxOutputTokens,
            cfg,
          }),
          new Promise((_, reject) => {
            const timer = setTimeout(
              () =>
                reject(
                  new ApiError(
                    504,
                    `AI provider request timed out after ${cfg.timeoutMs}ms.`
                  )
                ),
              cfg.timeoutMs
            );
            timer.unref?.();
          }),
        ]);
      } else if (cfg.provider === "gemini") {
        result = await callGemini({
          cfg,
          apiKey: env.ai.apiKey,
          systemPrompt,
          userPrompt,
          temperature,
          maxOutputTokens,
        });
      } else if (cfg.provider === "anthropic") {
        result = await callAnthropic({
          cfg,
          apiKey: env.ai.apiKey,
          systemPrompt,
          userPrompt,
          temperature,
          maxOutputTokens,
        });
      } else {
        result = await callOpenAiCompatible({
          cfg,
          apiKey: env.ai.apiKey,
          systemPrompt,
          userPrompt,
          temperature,
          maxOutputTokens,
        });
      }

      const parsed = parseJsonFromModelText(result?.rawContent);
      const validated = validateOutput ? validateOutput(parsed) : parsed;

      return {
        data: validated,
        provider: result?.provider || cfg.provider || "configured-provider",
        model: result?.model || cfg.model || "default",
        usage: result?.usage || {
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          estimated: true,
        },
      };
    } catch (err) {
      lastError = err;
      const isRetryable =
        err?.statusCode === 503 ||
        err?.statusCode === 504 ||
        RETRYABLE_STATUSES.has(err?.httpStatus);

      if (attempt < maxAttempts && isRetryable && err?.statusCode !== 504) {
        await sleep(Math.min(250 * attempt, 1000));
        continue;
      }

      console.error(
        `[AI] ${operationType} failed (${err?.statusCode || 500}): ${err?.message}`
      );
      throw err;
    }
  }

  throw lastError || new ApiError(502, "AI request failed.");
};
