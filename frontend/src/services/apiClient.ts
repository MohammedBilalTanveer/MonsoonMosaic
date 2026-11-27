// Single API client. Base URL defaults to "/api" (Nginx proxies it in Docker, Vite in dev).

export const API_BASE: string = (import.meta.env.VITE_API_BASE_URL as string | undefined) || "/api";
const TIMEOUT_MS = 15000;

export class ApiError extends Error {
  status: number;
  offline: boolean;
  constructor(message: string, status = 0, offline = false) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.offline = offline;
  }
}

/** Turn a FastAPI error body (string or validation list) into one readable sentence. */
export function messageFromBody(body: unknown, fallback: string): string {
  if (body && typeof body === "object" && "detail" in body) {
    const detail = (body as { detail: unknown }).detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      return detail
        .map((d) => (d && typeof d === "object" && "msg" in d ? String((d as { msg: unknown }).msg) : String(d)))
        .join("; ");
    }
  }
  return fallback;
}

export async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal; query?: Record<string, string | number | undefined | null> } = {},
): Promise<T> {
  const url = new URL(API_BASE + path, window.location.origin);
  for (const [k, v] of Object.entries(options.query ?? {})) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  options.signal?.addEventListener("abort", () => controller.abort());
  try {
    const res = await fetch(url.pathname + url.search, {
      method: options.method ?? "GET",
      headers: options.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }
    if (!res.ok) {
      throw new ApiError(messageFromBody(parsed, `Request failed (${res.status})`), res.status, res.status >= 502 && res.status <= 504);
    }
    return parsed as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (options.signal?.aborted) throw err;
    if (controller.signal.aborted) throw new ApiError("The server took too long to respond.", 0, true);
    throw new ApiError("Cannot reach the MonsoonMosaic API. Check that the backend is running.", 0, true);
  } finally {
    clearTimeout(timer);
  }
}
