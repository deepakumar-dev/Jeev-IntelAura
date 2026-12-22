import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { apiRequest } from "../lib/api";

// ==========================================
// USER TYPE
// ==========================================

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  created_at?: string;
}

// ==========================================
// AUTHENTICATION CONTEXT TYPE
// ==========================================

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (
    name: string,
    email: string,
    password: string
  ) => Promise<void>;
  logout: () => Promise<void>;
}

// ==========================================
// CREATE CONTEXT
// ==========================================

const AuthContext = createContext<AuthContextType | undefined>(
  undefined
);

// ==========================================
// AUTH PROVIDER
// ==========================================

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  // ==========================================
  // CHECK EXISTING SESSION
  // ==========================================

  useEffect(() => {
    async function checkSession() {
      try {
        const data = await apiRequest<{ user: AuthUser }>(
          "/api/auth/me"
        );

        setUser(data.user ?? null);

      } catch (error) {
        console.error("Session check failed:", error);
        setUser(null);

      } finally {
        setLoading(false);
      }
    }

    checkSession();
  }, []);

  // ==========================================
  // LOGIN
  // ==========================================

  async function login(email: string, password: string) {
    const data = await apiRequest<{ user: AuthUser }>(
      "/api/auth/login",
      {
        method: "POST",
        body: JSON.stringify({
          email,
          password,
        }),
      }
    );

    setUser(data.user);
  }

  // ==========================================
  // REGISTER
  // ==========================================

  async function register(
    name: string,
    email: string,
    password: string
  ) {
    const data = await apiRequest<{ user: AuthUser }>(
      "/api/auth/register",
      {
        method: "POST",
        body: JSON.stringify({
          name,
          email,
          password,
        }),
      }
    );

    setUser(data.user);
  }

  // ==========================================
  // LOGOUT
  // ==========================================

  async function logout() {
    try {
      await apiRequest("/api/auth/logout", {
        method: "POST",
      });

    } finally {
      setUser(null);
    }
  }

  // ==========================================
  // PROVIDER
  // ==========================================

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// ==========================================
// USE AUTH HOOK
// ==========================================

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider."
    );
  }

  return context;
}