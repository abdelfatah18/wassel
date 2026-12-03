import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { api, ApiError, tokens } from "./api";

export type Store = { id: number; name: string; slug: string; whatsapp: string; currency: string };

type AuthState = {
  loading: boolean;
  loggedIn: boolean;
  store: Store | null;
  login: (username: string, password: string) => Promise<void>;
  loginWithTokens: (access: string, refresh: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  setStore: (s: Store) => void;
};

const Ctx = createContext<AuthState>(null!);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [loggedIn, setLoggedIn] = useState(!!tokens.get());
  const [store, setStore] = useState<Store | null>(null);

  // بعد الدخول: نجيب متجر البائع (لو معندوش، هيروح يعمل واحد)
  async function loadStore() {
    try { setStore(await api<Store>("/store/me/")); }
    catch (e) {
      // جلسة قديمة أو منتهية: نطلّع المستخدم لصفحة الدخول بدل ما يشوف "سمّي متجرك" بالغلط
      if (e instanceof ApiError && e.status === 401) { tokens.clear(); setLoggedIn(false); }
      setStore(null);
    }
  }

  useEffect(() => {
    if (!tokens.get()) { setLoading(false); return; }
    loadStore().finally(() => setLoading(false));
  }, []);

  async function loginWithTokens(access: string, refresh: string) {
    tokens.set(access, refresh);
    setLoggedIn(true);
    await loadStore();
  }
  async function login(username: string, password: string) {
    const d = await api("/auth/signin/", { method: "POST", body: { username, password } });
    await loginWithTokens(d.access, d.refresh);
  }
  // التسجيل مابيدخلش المستخدم: لازم يأكد إيميله الأول من الرسالة
  async function register(username: string, email: string, password: string) {
    await api("/auth/register/", { method: "POST", body: { username, email, password } });
  }
  function logout() { tokens.clear(); setLoggedIn(false); setStore(null); }

  return <Ctx.Provider value={{ loading, loggedIn, store, login, loginWithTokens, register, logout, setStore }}>{children}</Ctx.Provider>;
}
