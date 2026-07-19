export const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

interface TokenCache {
  token: string;
  expiresAt: number;
}

let _tokenCache: TokenCache | null = null;

/** Exported so callers that need a raw `fetch` (e.g. SSE streaming, where the
 * JSON-parsing `apiFetch` wrapper can't expose the response body stream) can
 * still reuse the same bearer-token flow. */
export async function getJwt(): Promise<string> {
  if (_tokenCache && Date.now() < _tokenCache.expiresAt) {
    return _tokenCache.token;
  }
  const res = await fetch("/api/auth/token");
  if (!res.ok) throw new Error("Not authenticated");
  const data = (await res.json()) as { token: string };
  // better-auth JWT tokens expire in 15 min; cache for 14 min to avoid edge-of-expiry races
  _tokenCache = { token: data.token, expiresAt: Date.now() + 14 * 60 * 1000 };
  return data.token;
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const token = await getJwt();
  const res = await fetch(`${BACKEND_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status}: ${text}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/**
 * Like apiFetch but sends a FormData body.
 * Does NOT set Content-Type — the browser must set it with the multipart boundary.
 */
export async function apiFetchMultipart<T>(
  path: string,
  body: FormData,
): Promise<T> {
  const token = await getJwt();
  const res = await fetch(`${BACKEND_URL}${path}`, {
    method: "POST",
    body,
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}
