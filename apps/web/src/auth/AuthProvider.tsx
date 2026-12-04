import type { AuthSession, AuthTokenResponse } from "@orbis/shared";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API_BASE, toApiRequestError } from "../lib/api";
import { AuthContext, type AuthContextValue, type AuthStatus } from "./context";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [session, setSession] = useState<AuthSession | null>(null);
  const accessTokenRef = useRef<string | null>(null);
  const refreshPromiseRef = useRef<Promise<AuthSession | null> | null>(null);
  const authVersionRef = useRef(0);

  const applySession = useCallback((nextSession: AuthTokenResponse) => {
    accessTokenRef.current = nextSession.accessToken;
    setSession(nextSession);
    setStatus("authenticated");
  }, []);

  const clearSession = useCallback(() => {
    accessTokenRef.current = null;
    setSession(null);
    setStatus("anonymous");
  }, []);

  const refreshSession = useCallback((): Promise<AuthSession | null> => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }

    const version = authVersionRef.current;
    const promise = (async () => {
      try {
        const response = await fetch(`${API_BASE}/v1/auth/refresh`, {
          method: "POST",
          credentials: "include",
        });

        if (version !== authVersionRef.current) {
          return null;
        }

        if (!response.ok) {
          clearSession();
          return null;
        }

        const data = (await response.json()) as AuthTokenResponse;

        if (version !== authVersionRef.current) {
          return null;
        }

        applySession(data);
        return data;
      } catch {
        if (version === authVersionRef.current) {
          clearSession();
        }

        return null;
      }
    })();

    refreshPromiseRef.current = promise;
    void promise.finally(() => {
      if (refreshPromiseRef.current === promise) {
        refreshPromiseRef.current = null;
      }
    });

    return promise;
  }, [applySession, clearSession]);

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await fetch(`${API_BASE}/v1/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      if (!response.ok) {
        throw await toApiRequestError(response, "Correo o contraseña incorrectos.");
      }

      const data = (await response.json()) as AuthTokenResponse;
      authVersionRef.current += 1;
      applySession(data);
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    try {
      await fetch(`${API_BASE}/v1/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } finally {
      authVersionRef.current += 1;
      clearSession();
    }
  }, [clearSession]);

  const apiFetch = useCallback(
    async (path: string, init: RequestInit = {}) => {
      const requestWithToken = (token: string | null) =>
        fetch(`${API_BASE}${path}`, {
          ...init,
          credentials: "include",
          headers: {
            ...init.headers,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });

      let response = await requestWithToken(accessTokenRef.current);

      if (response.status === 401) {
        const refreshed = await refreshSession();

        if (refreshed) {
          response = await requestWithToken(accessTokenRef.current);
        }
      }

      return response;
    },
    [refreshSession],
  );

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const value = useMemo<AuthContextValue>(
    () => ({ status, session, login, logout, refreshSession, apiFetch }),
    [status, session, login, logout, refreshSession, apiFetch],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
