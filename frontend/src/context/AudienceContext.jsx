import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchAudienceAccount,
  loginAudienceAccount,
  logoutAudienceAccount,
  registerAudienceAccount,
} from "../services/audienceService.js";
import { AudienceContext } from "./audienceContextValue.js";

export const AudienceProvider = ({ children }) => {
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refreshAccount = useCallback(async () => {
    try {
      const response = await fetchAudienceAccount();
      const nextAccount = response?.data?.account || null;
      setAccount(nextAccount);
      setError("");
      return nextAccount;
    } catch (error) {
      if (error?.statusCode === 401) {
        setAccount(null);
        setError("");
        return null;
      }
      setError(error.message || "Unable to verify the audience account session.");
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchAudienceAccount()
      .then((response) => {
        if (active) {
          setAccount(response?.data?.account || null);
          setError("");
        }
      })
      .catch((error) => {
        if (!active) return;
        setAccount(null);
        setError(error?.statusCode === 401
          ? ""
          : error.message || "Unable to verify the audience account session.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const response = await loginAudienceAccount(credentials);
    setAccount(response?.data?.account || null);
    setError("");
    return response;
  }, []);

  const register = useCallback(async (details) => {
    const response = await registerAudienceAccount(details);
    setAccount(response?.data?.account || null);
    setError("");
    return response;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutAudienceAccount();
    } finally {
      setAccount(null);
    }
  }, []);

  const value = useMemo(() => ({
    account,
    loading,
    error,
    isAuthenticated: Boolean(account),
    login,
    register,
    logout,
    refreshAccount,
    setAccount,
  }), [account, loading, error, login, register, logout, refreshAccount]);

  return <AudienceContext.Provider value={value}>{children}</AudienceContext.Provider>;
};
