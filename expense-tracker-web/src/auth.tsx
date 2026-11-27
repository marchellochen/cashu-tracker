import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  clearSession,
  getStoredEmail,
  getStoredToken,
  login as apiLogin,
  register as apiRegister,
  setUnauthorizedHandler,
  storeSession,
} from "./api";
import type { Credentials } from "./types";

interface AuthContextValue {
  email: string | null;

  isLoggedIn: boolean;

  login: (credentials: Credentials) => Promise<void>;

  register: (credentials: Credentials) => Promise<void>;

  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(getStoredToken());

  const [email, setEmail] = useState<string | null>(getStoredEmail());

  const logout = useCallback(() => {
    clearSession();

    setToken(null);

    setEmail(null);
  }, []);

  // If the API says the token is no longer valid, drop the session
  useEffect(() => {
    setUnauthorizedHandler(logout);

    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const login = useCallback(async (credentials: Credentials) => {
    const response = await apiLogin(credentials);

    storeSession(response.token, response.email);

    setToken(response.token);

    setEmail(response.email);
  }, []);

  const register = useCallback(async (credentials: Credentials) => {
    const response = await apiRegister(credentials);

    storeSession(response.token, response.email);

    setToken(response.token);

    setEmail(response.email);
  }, []);

  const value = useMemo(
    () => ({
      email,
      isLoggedIn: token !== null,
      login,
      register,
      logout,
    }),
    [email, token, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
