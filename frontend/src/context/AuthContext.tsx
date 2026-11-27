import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { api, refreshSession, setSebAuthToken } from "../lib/api";
export interface Account {
  details?: Record<string, any>;
  id: string;
  email: string;
  name: string;
  role: "admin" | "teacher" | "student";
  institution_id: string | null;
  avatar: string;
  career_goal: string;
  career_id: string | null;
  onboarding_completed_at: string | null;
}

const AuthContext = createContext<{
  user: Account | null;
  loading: boolean;
  login: (email: string, password: string, portal?: "student" | "staff") => Promise<Account>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
} | null>(null);
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const initialized = useRef(false);
  const refresh = async () => {
    // 1. Check if an authorized SEB launch ticket is in the URL parameters
    const searchParams = new URLSearchParams(window.location.search);
    const sebTicket = searchParams.get("seb_ticket");
    if (sebTicket) {
      try {
        const ticketRes = await api<{ ok: boolean; user: Account; accessToken?: string }>("/seb/exchange-ticket", {
          method: "POST",
          body: JSON.stringify({ ticket: sebTicket }),
        });
        if (ticketRes.ok && ticketRes.user) {
          if (ticketRes.accessToken) {
            setSebAuthToken(ticketRes.accessToken);
          }
          setUser(ticketRes.user);
          setLoading(false);
          return;
        }
      } catch (err) {
        console.warn("SEB launch ticket exchange fallback to standard auth:", err);
      }
    }

    try {
      setUser(await api<Account>("/auth/me"));
    } catch {
      try {
        if (await refreshSession()) setUser(await api<Account>("/auth/me"));
        else setUser(null);
      } catch {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    localStorage.removeItem("celtm_auth_user");
    void refresh();
  }, []);
  const login = async (
    email: string,
    password: string,
    portal?: "student" | "staff",
  ) => {
    const targetPortal =
      portal || (location.pathname.startsWith("/staff") ? "staff" : "student");
    const account = await api<Account>("/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email,
        password,
        portal: targetPortal,
      }),
    });
    setUser(account);
    return account;
  };
  const logout = async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
      localStorage.removeItem("celtm_auth_user");
    }
  };
  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("AuthProvider missing");
  return value;
}
