import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const nodeEnv = process.env.NODE_ENV || "development";
const isProduction = nodeEnv === "production";

const jwtSecret = process.env.JWT_SECRET || "";
if (isProduction && jwtSecret.length < 32) {
  throw new Error(
    "JWT_SECRET must be set to a strong secret (at least 32 characters) in production."
  );
}

const env = {
  nodeEnv,
  isProduction,
  isDevelopment: nodeEnv === "development",
  isTest: nodeEnv === "test",
  port: Number.parseInt(process.env.PORT || "5000", 10),
  apiPrefix: process.env.API_PREFIX || "/api/v1",
  mongodbUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/pressora",
  dbRequired: process.env.DB_REQUIRED === "true" || isProduction,
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:5173",
  backendUrl: process.env.BACKEND_URL || "http://localhost:5000",
  clientOrigin:
    process.env.CLIENT_ORIGIN ||
    process.env.FRONTEND_URL ||
    "http://localhost:5173",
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
};

export default env;
