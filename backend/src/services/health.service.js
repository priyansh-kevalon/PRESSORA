import env from "../config/env.js";
import { getDatabaseStatus } from "../config/db.js";

/**
 * Collects live runtime and database connectivity metrics.
 */
export const getSystemHealth = () => {
  const database = getDatabaseStatus();

  return {
    service: "PRESSORA API",
    environment: env.nodeEnv,
    status: database.connected ? "healthy" : "degraded",
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    database,
  };
};
