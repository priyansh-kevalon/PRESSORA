import apiClient from "./apiClient.js";

/**
 * Backend-ready contact & business enquiry service.
 * Expects POST /api/v1/contact on the Express backend when contact routes are mounted.
 */
export const submitContactEnquiry = async (payload) => {
  return apiClient.post("/contact", payload);
};
