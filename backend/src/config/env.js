import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const nodeEnv = process.env.NODE_ENV || "development";

const env = {
  nodeEnv,
  isProduction: nodeEnv === "production",
  isDevelopment: nodeEnv === "development",
  port: Number.parseInt(process.env.PORT || "5000", 10),
  apiPrefix: process.env.API_PREFIX || "/api/v1",
  mongodbUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/pressora",
  dbRequired: process.env.DB_REQUIRED === "true" || nodeEnv === "production",
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
};

export default env;
