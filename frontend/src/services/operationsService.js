import { authApiClient } from "./apiClient.js";

export const fetchAuditHistory = (params = {}) =>
  authApiClient.get("/audit/history", { params });

export const fetchAuditReport = (params = {}) =>
  authApiClient.get("/audit/report", { params });

export const fetchDrawAssignments = () =>
  authApiClient.get("/draw/assignments");
