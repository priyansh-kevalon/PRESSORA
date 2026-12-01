import asyncHandler from "../utils/asyncHandler.js";
import ApiResponse from "../utils/ApiResponse.js";
import { getSystemHealth } from "../services/health.service.js";

/**
 * GET /api/v1/health
 * Returns live server and database connectivity status.
 */
export const checkHealth = asyncHandler(async (_req, res) => {
  const healthData = getSystemHealth();
  const message = healthData.database.connected
    ? "PRESSORA API and MongoDB are operational"
    : "PRESSORA API is running; MongoDB is currently disconnected";

  res.status(200).json(new ApiResponse(200, healthData, message));
});
