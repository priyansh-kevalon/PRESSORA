import { authApiClient } from "./apiClient.js";

export const fetchDashboardOverview = async (organizationId = "") => {
  return authApiClient.get("/dashboard/overview", {
    params: organizationId ? { organizationId } : undefined,
  });
};

export const fetchRecentArticles = async ({
  organizationId = "",
  search = "",
  status = "",
  limit = 10,
} = {}) => {
  return authApiClient.get("/dashboard/recent-articles", {
    params: {
      ...(organizationId && { organizationId }),
      ...(search && { search }),
      ...(status && { status }),
      limit,
    },
  });
};

export const fetchDashboardActivity = async ({
  organizationId = "",
  limit = 12,
} = {}) => {
  return authApiClient.get("/dashboard/activity", {
    params: {
      ...(organizationId && { organizationId }),
      limit,
    },
  });
};

export const fetchDashboardWorkflow = async (organizationId = "") => {
  return authApiClient.get("/dashboard/workflow", {
    params: organizationId ? { organizationId } : undefined,
  });
};

export const createDashboardArticle = async (payload) => {
  return authApiClient.post("/dashboard/articles", payload);
};

export const updateDashboardArticleStatus = async (articleId, status) => {
  return authApiClient.patch(`/dashboard/articles/${articleId}/status`, {
    status,
  });
};
