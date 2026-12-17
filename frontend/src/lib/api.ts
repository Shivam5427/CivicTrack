/** Typed fetch layer over /api. Frontend calls relative paths only (Vite proxies /api in dev). */
const API_BASE_URL = "https://civictrack-jbbg.onrender.com";
export type TokenGetter = () => Promise<string | null>;

let getToken: TokenGetter | null = null;
export function setTokenGetter(fn: TokenGetter | null) {
  getToken = fn;
}

export class ApiError extends Error {
  status: number;
  body: unknown;
  constructor(status: number, body: unknown, message: string) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

function messageFrom(body: unknown, fallback: string): string {
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    if (typeof b.detail === "string") return b.detail;
    if (Array.isArray(b.detail)) {
      const parts = b.detail.map((d) => {
        if (d && typeof d === "object" && "msg" in (d as Record<string, unknown>)) {
          const m = (d as Record<string, unknown>).msg;
          return typeof m === "string" ? m : JSON.stringify(d);
        }
        return String(d);
      });
      if (parts.length) return parts.join("; ");
    }
    if (typeof b.message === "string") return b.message;
  }
  return fallback;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (getToken) {
    try {
      const token = await getToken();
      if (token) headers.set("Authorization", `Bearer ${token}`);
    } catch {
      // no token available; proceed unauthenticated
    }
  }
  const res = await fetch(`${API_BASE_URL}/api${path}`, { ...init, headers });
  const text = await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  if (!res.ok) {
    throw new ApiError(res.status, body, messageFrom(body, `Request failed (${res.status})`));
  }
  return body as T;
}

export const apiGet = <T>(path: string) => request<T>(path);
export const apiPost = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });
export const apiPut = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: "PUT", body: body === undefined ? undefined : JSON.stringify(body) });
export const apiPatch = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: "PATCH", body: body === undefined ? undefined : JSON.stringify(body) });
export const apiDelete = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: "DELETE", body: body === undefined ? undefined : JSON.stringify(body) });

export async function apiUpload<T>(file: File): Promise<T> {
  const form = new FormData();
  form.append("file", file);
  return request<T>("/files", { method: "POST", body: form });
}

/** POST to a streaming (SSE) endpoint and emit each `delta` chunk. */
export async function apiStream(
  path: string,
  body: unknown,
  onDelta: (delta: string) => void,
): Promise<void> {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (getToken) {
    try {
      const token = await getToken();
      if (token) headers.set("Authorization", `Bearer ${token}`);
    } catch {
      /* unauthenticated */
    }
  }
  const res = await fetch(`${API_BASE_URL}/api${path}`, { method: "POST", headers, body: JSON.stringify(body) });
  if (!res.ok) {
    const text = await res.text();
    let parsed: unknown = text;
    try { parsed = JSON.parse(text); } catch { /* keep text */ }
    throw new ApiError(res.status, parsed, messageFrom(parsed, `Request failed (${res.status})`));
  }
  if (!res.body) return;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      const lines = part.split("\n").filter((l) => l.startsWith("data:"));
      for (const line of lines) {
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        try {
          const obj = JSON.parse(data) as { delta?: string };
          if (typeof obj.delta === "string") onDelta(obj.delta);
        } catch {
          // ignore malformed chunk
        }
      }
    }
  }
}

export function errorMessage(e: unknown, fallback = "Something went wrong"): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message || fallback;
  return fallback;
}
