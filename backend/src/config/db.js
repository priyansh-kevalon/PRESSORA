import mongoose from "mongoose";
import env from "./env.js";

const READY_STATE_LABELS = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

let listenersRegistered = false;

const registerConnectionListeners = () => {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on("connected", () => {
    console.log(
      `[DB] MongoDB connected (${mongoose.connection.host}/${mongoose.connection.name})`
    );
  });

  mongoose.connection.on("error", (err) => {
    console.error(`[DB] MongoDB connection error: ${err.message}`);
  });

  mongoose.connection.on("disconnected", () => {
    console.warn("[DB] MongoDB disconnected");
  });
};

export const getMongoUriDiagnostics = (rawValue) => {
  const raw = rawValue ?? "";
  const trimmed = String(raw).trim();
  return {
    present: trimmed.length > 0,
    length: trimmed.length,
    hasLeadingOrTrailingWhitespace: String(raw) !== trimmed,
    startsWithMongo: trimmed.startsWith("mongodb://"),
    startsWithMongoSrv: trimmed.startsWith("mongodb+srv://"),
  };
};

export const connectDB = async () => {
  registerConnectionListeners();

  const mongoUriDiagnostics = getMongoUriDiagnostics(process.env.MONGODB_URI);
  console.info("[DB] MongoDB URI diagnostics (safe):", mongoUriDiagnostics);

  if (!env.mongodbUri) {
    const message = "MONGODB_URI is not defined in environment variables.";
    if (env.dbRequired) {
      throw new Error(message);
    }
    console.warn(`[DB] ${message} Running without an active database connection.`);
    return false;
  }

  try {
    await mongoose.connect(env.mongodbUri, {
      serverSelectionTimeoutMS: 5000,
    });
    return true;
  } catch (error) {
    console.error(`[DB] Failed to connect to MongoDB: ${error.message}`);
    if (env.dbRequired) {
      throw error;
    }
    console.warn(
      "[DB] Continuing server startup in degraded mode (DB_REQUIRED=false)."
    );
    return false;
  }
};

export const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};

export const getDatabaseStatus = () => {
  const readyState = mongoose.connection.readyState;
  const isConnected = readyState === 1;

  return {
    connected: isConnected,
    status: READY_STATE_LABELS[readyState] || "unknown",
    readyState,
    name: isConnected ? mongoose.connection.name : null,
    host: isConnected ? mongoose.connection.host : null,
  };
};
