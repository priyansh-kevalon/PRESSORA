import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

export const normalizeNodeEnv = (value) =>
  String(value || "development")
    .trim()
    .toLowerCase();

export const normalizeDbRequired = (value, { isProductionEnv = false } = {}) =>
  String(value || "").trim().toLowerCase() === "true" || isProductionEnv;

const LOCAL_MONGODB_FALLBACK = "mongodb://127.0.0.1:27017/pressora";

const nodeEnv = normalizeNodeEnv(process.env.NODE_ENV);
const isProduction = nodeEnv === "production";
const dbRequired = normalizeDbRequired(process.env.DB_REQUIRED, {
  isProductionEnv: isProduction,
});
const rawMongoUri = process.env.MONGODB_URI ?? "";

export const inspectMongoUri = (rawValue) => {
  const raw = rawValue ?? "";
  const trimmed = String(raw).trim();
  return {
    present: trimmed.length > 0,
    length: trimmed.length,
    hasLeadingOrTrailingWhitespace: String(raw) !== trimmed,
    startsWithMongo: trimmed.startsWith("mongodb://"),
    startsWithMongoSrv: trimmed.startsWith("mongodb+srv://"),
    validScheme:
      trimmed.startsWith("mongodb://") || trimmed.startsWith("mongodb+srv://"),
    trimmed,
  };
};

export const resolveMongoUri = (
  rawValue,
  { requireDb = false, isProductionEnv = false } = {}
) => {
  const mustRequireDb = requireDb || isProductionEnv;
  const info = inspectMongoUri(rawValue);

  if (!info.present) {
    if (mustRequireDb) {
      throw new Error(
        "MONGODB_URI is required when the database is required. It must start with mongodb:// or mongodb+srv://."
      );
    }
    return LOCAL_MONGODB_FALLBACK;
  }

  if (!info.validScheme) {
    if (mustRequireDb) {
      throw new Error(
        "MONGODB_URI is invalid. It must start with mongodb:// or mongodb+srv://."
      );
    }
    console.warn(
      "[ENV] MONGODB_URI is invalid (must start with mongodb:// or mongodb+srv://). Falling back to local default for non-production when database is optional."
    );
    return LOCAL_MONGODB_FALLBACK;
  }

  return info.trimmed;
};

const jwtSecret = process.env.JWT_SECRET || "";
if (isProduction && jwtSecret.length < 32) {
  throw new Error(
    "JWT_SECRET must be set to a strong secret (at least 32 characters) in production."
  );
}

const parseTrustProxy = (value) => {
  if (value === undefined || value === null || value === "") {
    return isProduction ? 1 : false;
  }

  const normalized = String(value).trim().toLowerCase();
  if (normalized === "false" || normalized === "0") return false;
  if (normalized === "true") return 1;

  const numeric = Number.parseInt(normalized, 10);
  if (Number.isInteger(numeric) && numeric >= 0) {
    return numeric;
  }

  return isProduction ? 1 : false;
};

const normalizeSameSite = (value) => {
  const normalized = String(value || "lax").trim().toLowerCase();
  if (["lax", "strict", "none"].includes(normalized)) {
    return normalized;
  }
  return "lax";
};

const configuredCookieSameSite = normalizeSameSite(
  process.env.COOKIE_SAME_SITE || "lax"
);
const cookieSecure =
  configuredCookieSameSite === "none" ? true : isProduction;
const cookieSameSite = configuredCookieSameSite;

const mongodbUri = resolveMongoUri(rawMongoUri, {
  requireDb: dbRequired,
});

const rawMediaStorageProvider = String(process.env.MEDIA_STORAGE_PROVIDER || "")
  .trim()
  .toLowerCase();
const mediaStorageProvider =
  rawMediaStorageProvider || (isProduction ? "cloudinary" : "local");
const cloudinaryCloudName = String(
  process.env.CLOUDINARY_CLOUD_NAME || ""
).trim();
const cloudinaryApiKey = String(process.env.CLOUDINARY_API_KEY || "").trim();
const cloudinaryApiSecret = String(
  process.env.CLOUDINARY_API_SECRET || ""
).trim();
const cloudinaryUploadFolder = String(
  process.env.CLOUDINARY_UPLOAD_FOLDER || "pressora"
)
  .trim()
  .replace(/^\/+|\/+$/g, "");
const mediaUploadTimeoutMs = Math.min(
  Math.max(
    Number.parseInt(process.env.MEDIA_UPLOAD_TIMEOUT_MS || "15000", 10) || 15000,
    2000
  ),
  60000
);
const mediaSignedUrlTtlSeconds = Math.min(
  Math.max(
    Number.parseInt(process.env.MEDIA_URL_TTL_SECONDS || "1800", 10) || 1800,
    60
  ),
  86400
);
const cloudinaryConfigured = Boolean(
  cloudinaryCloudName && cloudinaryApiKey && cloudinaryApiSecret
);

const mongoUriDiagnostics = inspectMongoUri(rawMongoUri);
const startupConfigDiagnostics = {
  nodeEnv,
  isProduction,
  dbRequired,
  rawMongoUriPresent: mongoUriDiagnostics.present,
  rawMongoUriStartsWithMongo: mongoUriDiagnostics.startsWithMongo,
  rawMongoUriStartsWithMongoSrv: mongoUriDiagnostics.startsWithMongoSrv,
  rawMongoUriHasLeadingOrTrailingWhitespace:
    mongoUriDiagnostics.hasLeadingOrTrailingWhitespace,
  resolvedMongoUriUsesLocalFallback: mongodbUri === LOCAL_MONGODB_FALLBACK,
  mediaStorageProvider,
  cloudinaryConfigured,
};

console.error("[ENV] Startup config diagnostics (safe):", startupConfigDiagnostics);

const env = {
  nodeEnv,
  isProduction,
  isDevelopment: nodeEnv === "development",
  isTest: nodeEnv === "test",
  port: Number.parseInt(process.env.PORT || "5000", 10),
  apiPrefix: process.env.API_PREFIX || "/api/v1",
  dbRequired,
  mongodbUri,
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:5173",
  backendUrl: process.env.BACKEND_URL || "http://localhost:5000",
  clientOrigin:
    process.env.CLIENT_ORIGIN ||
    process.env.FRONTEND_URL ||
    "http://localhost:5173",
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  cookie: {
    sameSite: cookieSameSite,
    secure: cookieSecure,
  },
  jwt: {
    secret:
      jwtSecret || "pressora_dev_fallback_secret_never_use_in_production_key",
    expiresIn: process.env.JWT_EXPIRES_IN || "1d",
    rememberExpiresIn: process.env.JWT_REMEMBER_EXPIRES_IN || "7d",
  },
  smtp: {
    host: process.env.SMTP_HOST || "",
    port: Number.parseInt(process.env.SMTP_PORT || "587", 10),
    secure: process.env.SMTP_SECURE === "true",
    user: process.env.SMTP_USER || "",
    password: process.env.SMTP_PASSWORD || "",
    from: process.env.EMAIL_FROM || "",
  },
  ai: {
    provider: (process.env.AI_PROVIDER || "").trim().toLowerCase(),
    apiKey: (process.env.AI_API_KEY || "").trim(),
    model: (process.env.AI_MODEL || "").trim(),
    baseUrl: (process.env.AI_API_BASE_URL || "").trim().replace(/\/+$/, ""),
    timeoutMs: Math.max(
      Number.parseInt(process.env.AI_TIMEOUT_MS || "30000", 10) || 30000,
      1000
    ),
    maxRetries: Math.min(
      Math.max(Number.parseInt(process.env.AI_MAX_RETRIES || "2", 10) || 2, 0),
      4
    ),
    rateLimitMax: Math.max(
      Number.parseInt(process.env.AI_RATE_LIMIT_MAX || "30", 10) || 30,
      1
    ),
    maxOutputTokens: Math.min(
      Math.max(
        Number.parseInt(process.env.AI_MAX_OUTPUT_TOKENS || "4096", 10) || 4096,
        512
      ),
      16384
    ),
  },
  rss: {
    schedulerEnabled: process.env.RSS_SCHEDULER_ENABLED !== "false",
    pollIntervalMs: Math.max(
      Number.parseInt(process.env.RSS_POLL_INTERVAL_MS || "60000", 10) || 60000,
      5000
    ),
    fetchTimeoutMs: Math.max(
      Number.parseInt(process.env.RSS_FETCH_TIMEOUT_MS || "10000", 10) || 10000,
      1000
    ),
    maxFeedBytes: Math.max(
      Number.parseInt(process.env.RSS_MAX_FEED_BYTES || "1048576", 10) ||
        1048576,
      65536
    ),
    lockLeaseMs: Math.max(
      Number.parseInt(process.env.RSS_LOCK_LEASE_MS || "120000", 10) || 120000,
      15000
    ),
    importRateLimitMax: Math.max(
      Number.parseInt(process.env.RSS_IMPORT_RATE_LIMIT_MAX || "40", 10) || 40,
      1
    ),
  },
  verification: {
    rateLimitMax: Math.min(
      Math.max(
        Number.parseInt(process.env.VERIFICATION_RATE_LIMIT_MAX || "30", 10) ||
          30,
        1
      ),
      500
    ),
    jobLeaseMs: Math.min(
      Math.max(
        Number.parseInt(
          process.env.VERIFICATION_JOB_LEASE_MS || "120000",
          10
        ) || 120000,
        15000
      ),
      900000
    ),
    maxClaimsPerArticle: Math.min(
      Math.max(
        Number.parseInt(
          process.env.VERIFICATION_MAX_CLAIMS_PER_ARTICLE || "20",
          10
        ) || 20,
        1
      ),
      50
    ),
    maxEvidenceUrls: Math.min(
      Math.max(
        Number.parseInt(process.env.VERIFICATION_MAX_EVIDENCE_URLS || "5", 10) ||
          5,
        1
      ),
      20
    ),
  },
  media: {
    provider: mediaStorageProvider,
    cloudinaryConfigured,
    uploadTimeoutMs: mediaUploadTimeoutMs,
    signedUrlTtlSeconds: mediaSignedUrlTtlSeconds,
    cloudinary: {
      cloudName: cloudinaryCloudName,
      apiKey: cloudinaryApiKey,
      apiSecret: cloudinaryApiSecret,
      folder: cloudinaryUploadFolder || "pressora",
    },
  },
};

export default env;
