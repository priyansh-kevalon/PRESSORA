import { useCallback, useEffect, useState } from "react";
import { fetchSystemHealth } from "../services/healthService.js";

/**
 * Hook that queries live backend and MongoDB connectivity status.
 */
export const useSystemHealth = () => {
  const [health, setHealth] = useState(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const checkHealth = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetchSystemHealth();
      setHealth(response.data);
      setMessage(response.message || "");
    } catch (err) {
      setHealth(null);
      setMessage("");
      setError(err.message || "Failed to connect to backend API.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  return {
    health,
    message,
    loading,
    error,
    refresh: checkHealth,
  };
};
