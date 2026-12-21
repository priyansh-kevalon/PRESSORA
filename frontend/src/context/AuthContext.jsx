import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthContext, getDashboardPathForRole } from "./authContextValue.js";
import { setActiveOrganizationId } from "../services/apiClient.js";
import {
  fetchCsrfToken,
  fetchCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
} from "../services/authService.js";

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [suppressAuthRedirect, setSuppressAuthRedirect] = useState(false);

  const refreshUser = useCallback(async () => {
    try {
      const response = await fetchCurrentUser();
      const fetchedUser = response?.data?.user || null;
      if (fetchedUser) {
        setSuppressAuthRedirect(false);
      }
      setUser(fetchedUser);
      return fetchedUser;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;

    const bootstrapSession = async () => {
      try {
        await fetchCsrfToken();
      } catch {
        // Individual requests retry CSRF fetch cleanly.
      }

      try {
        const response = await fetchCurrentUser();
        if (active) {
          const bootstrappedUser = response?.data?.user || null;
          if (bootstrappedUser) {
            setSuppressAuthRedirect(false);
          }
          setUser(bootstrappedUser);
        }
      } catch {
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    bootstrapSession();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const response = await loginUser(credentials);
    const authenticatedUser = response?.data?.user || null;
    setSuppressAuthRedirect(false);
    setUser(authenticatedUser);
    return response;
  }, []);

  const register = useCallback(async (registrationData) => {
    const response = await registerUser(registrationData);
    const registeredUser = response?.data?.user || null;
    setSuppressAuthRedirect(false);
    setUser(registeredUser);
    return response;
  }, []);

  const logout = useCallback(async () => {
    setSuppressAuthRedirect(true);
    try {
      await logoutUser();
    } finally {
      setActiveOrganizationId("");
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      suppressAuthRedirect,
      login,
      register,
      logout,
      refreshUser,
      getDashboardPathForRole,
    }),
    [user, loading, suppressAuthRedirect, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
