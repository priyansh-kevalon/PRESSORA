import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthContext, getDashboardPathForRole } from "./authContextValue.js";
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

  const refreshUser = useCallback(async () => {
    try {
      const response = await fetchCurrentUser();
      const fetchedUser = response?.data?.user || null;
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
          setUser(response?.data?.user || null);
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
    setUser(authenticatedUser);
    return response;
  }, []);

  const register = useCallback(async (registrationData) => {
    const response = await registerUser(registrationData);
    const registeredUser = response?.data?.user || null;
    setUser(registeredUser);
    return response;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutUser();
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      refreshUser,
      getDashboardPathForRole,
    }),
    [user, loading, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
