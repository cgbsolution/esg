"use client";

// Client-side access to the ESG API. Every call goes to this app's own
// /api/esg route, which adds the session token on the server.

import { useCallback, useEffect, useRef, useState } from "react";

export class EsgApiError extends Error {
  status: number;
  detail: unknown;
  constructor(status: number, message: string, detail?: unknown) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

function messageOf(body: any, status: number): string {
  const d = body?.detail ?? body?.error ?? body;
  if (typeof d === "string") return d;
  if (d && typeof d === "object" && typeof d.message === "string") return d.message;
  if (Array.isArray(d) && d[0]?.msg) return d.map((x: any) => x.msg).join("; ");
  if (status === 401) return "Your session has ended. Sign in again.";
  if (status === 403) return "You don't have access to this.";
  if (status === 404) return "Not found.";
  if (status >= 500) return "The server could not complete this request. Try again shortly.";
  return `Request failed (${status})`;
}

/** The session is over: go to sign-in and come back to this page afterwards. */
function toSignIn() {
  const { pathname, search } = window.location;
  if (!pathname.startsWith("/login")) window.location.assign(`/login?error=expired&next=${encodeURIComponent(pathname + search)}`);
}

export async function esgApi<T = any>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const res = await fetch(`/api/esg${path}`, {
    ...rest,
    headers: json !== undefined ? { "Content-Type": "application/json", ...(headers ?? {}) } : headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
    cache: "no-store",
  });
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (res.status === 401) toSignIn();
  if (!res.ok) throw new EsgApiError(res.status, messageOf(body, res.status), body?.detail ?? body);
  return body as T;
}

export async function esgUpload<T = any>(path: string, file: File, fields: Record<string, string> = {}): Promise<T> {
  const fd = new FormData();
  fd.append("file", file);
  Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
  return esgApi<T>(path, { method: "POST", body: fd });
}

/** Download a binary export through the proxy and hand it to the browser. */
export async function esgDownload(path: string, fallbackName: string): Promise<void> {
  const res = await fetch(`/api/esg${path}`, { cache: "no-store" });
  if (!res.ok) {
    if (res.status === 401) toSignIn();
    const t = await res.text();
    let b: any = t;
    try {
      b = JSON.parse(t);
    } catch {
      /* not JSON */
    }
    throw new EsgApiError(res.status, messageOf(b, res.status));
  }
  const blob = await res.blob();
  const cd = res.headers.get("Content-Disposition") ?? "";
  const m = /filename="?([^"]+)"?/.exec(cd);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = m?.[1] ?? fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export type EsgState<T> = { data: T | null; error: EsgApiError | null; loading: boolean; reload: () => void };

/** Fetch an ESG resource with loading / error state. `path = null` skips the call. */
export function useEsg<T = any>(path: string | null): EsgState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<EsgApiError | null>(null);
  const [loading, setLoading] = useState<boolean>(!!path);
  const [tick, setTick] = useState(0);
  const seq = useRef(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    if (!path) {
      setLoading(false);
      return;
    }
    const my = ++seq.current;
    setLoading(true);
    setError(null);
    esgApi<T>(path)
      .then((d) => my === seq.current && setData(d))
      .catch((e) => my === seq.current && setError(e instanceof EsgApiError ? e : new EsgApiError(0, String(e?.message ?? e))))
      .finally(() => my === seq.current && setLoading(false));
  }, [path, tick]);
  return { data, error, loading, reload };
}

/** Look again `ms` after each answer while `active`. The next request waits for the last one to
 * finish: useEsg keeps only the newest answer, so a fixed interval shorter than the server's reply
 * time would discard every answer and the page would never update. */
export function usePoll(state: Pick<EsgState<unknown>, "loading" | "reload">, active: boolean, ms: number) {
  const { loading, reload } = state;
  useEffect(() => {
    if (!active || loading) return;
    const h = window.setTimeout(reload, ms);
    return () => window.clearTimeout(h);
  }, [active, loading, reload, ms]);
}
