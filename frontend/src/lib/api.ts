export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const API_BASE = ((import.meta as any).env?.VITE_API_URL ? String((import.meta as any).env.VITE_API_URL) : '').replace(/\/+$/, '');

let refreshInFlight: Promise<boolean> | null = null;
export function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = fetch(`${API_BASE}/api/auth/refresh`, {
      method: "POST",
      credentials: "include",
    })
      .then((response) => response.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

let sebAuthToken: string | null = null;

export function setSebAuthToken(token: string | null) {
  sebAuthToken = token;
  if (token) {
    try {
      sessionStorage.setItem("celtm_seb_token", token);
    } catch {}
  } else {
    try {
      sessionStorage.removeItem("celtm_seb_token");
    } catch {}
  }
}

export function getSebAuthToken(): string | null {
  if (sebAuthToken) return sebAuthToken;
  try {
    return sessionStorage.getItem("celtm_seb_token");
  } catch {
    return null;
  }
}

export async function api<T>(
  path: string,
  init: RequestInit = {},
  retry = true,
): Promise<T> {
  const token = getSebAuthToken();
  const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const urlTicket = searchParams?.get("seb_ticket");
  if (urlTicket) {
    try {
      sessionStorage.setItem("celtm_seb_ticket", urlTicket);
    } catch {}
  }
  const sebTicket = urlTicket || (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem("celtm_seb_ticket") : null);

  const response = await fetch(`${API_BASE}/api${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(sebTicket ? { "X-SEB-Ticket": sebTicket } : {}),
      ...init.headers,
    },
  });
  if ((response.status === 401 || response.status === 503) && retry && !path.startsWith("/auth/")) {
    if (sebTicket) {
      try {
        const ticketExchange = await fetch(`${API_BASE}/api/seb/exchange-ticket`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ticket: sebTicket }),
        });
        if (ticketExchange.ok) {
          const tData = await ticketExchange.json();
          if (tData.accessToken) {
            setSebAuthToken(tData.accessToken);
          }
          return api<T>(path, init, false);
        }
      } catch {}
    }
    if (response.status === 401 && (await refreshSession())) return api<T>(path, init, false);
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const detail = Array.isArray(data.detail)
      ? data.detail.map((e: { msg: string }) => e.msg).join("; ")
      : data.detail;
    throw new ApiError(
      response.status,
      detail || (response.status >= 500 ? 'The server is temporarily unavailable. Your input is still here; please retry.' : `Request failed (${response.status})`),
    );
  }
  return response.json();
}

export async function uploadFile(
  file: File,
): Promise<{ id: string; name: string; size: number; url: string }> {
  const body = new FormData();
  body.append("file", file);
  return api("/files", { method: "POST", body });
}

export async function downloadPassport() {
  let response = await fetch(`${API_BASE}/api/passport`, { credentials: "include" });
  if (response.status === 401 && (await refreshSession()))
    response = await fetch(`${API_BASE}/api/passport`, { credentials: "include" });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(
      error.detail || "Could not download passport. Please retry.",
    );
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = "celtm-skill-passport.pdf";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
