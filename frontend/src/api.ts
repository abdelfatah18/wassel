// كل الكلام مع الباك إند بيعدي من هنا.
const ACCESS = "wassel_access";
const REFRESH = "wassel_refresh";

export const tokens = {
  get: () => localStorage.getItem(ACCESS),
  set: (access: string, refresh?: string) => {
    localStorage.setItem(ACCESS, access);
    if (refresh) localStorage.setItem(REFRESH, refresh);
  },
  clear: () => { localStorage.removeItem(ACCESS); localStorage.removeItem(REFRESH); },
};

async function refreshAccess(): Promise<boolean> {
  const refresh = localStorage.getItem(REFRESH);
  if (!refresh) return false;
  const res = await fetch("/api/auth/refresh/", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh }),
  });
  if (!res.ok) return false;
  tokens.set((await res.json()).access);
  return true;
}

export class ApiError extends Error {
  constructor(public status: number, public data: any) { super("api error"); }
}

// يحول أخطاء الباك إند لجملة مفهومة
export function errorText(e: unknown): string {
  if (e instanceof ApiError && e.data && typeof e.data === "object") {
    const first = Object.values(e.data)[0];
    return Array.isArray(first) ? String(first[0]) : String(first);
  }
  return "حصل خطأ، حاول تاني";
}

export async function api<T = any>(path: string, opts: { method?: string; body?: any } = {}, retry = true): Promise<T> {
  const isForm = opts.body instanceof FormData;
  const headers: Record<string, string> = {};
  if (opts.body && !isForm) headers["Content-Type"] = "application/json";
  const token = tokens.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`/api${path}`, {
    method: opts.method ?? "GET", headers,
    body: opts.body ? (isForm ? opts.body : JSON.stringify(opts.body)) : undefined,
  });

  if (res.status === 401 && retry && (await refreshAccess())) return api<T>(path, opts, false);
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}
