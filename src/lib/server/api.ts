import "server-only";

// Server side of the portal's connection to the ESG API. The browser only ever
// talks to this app; the API address and the session token stay here.

import { NextResponse, type NextRequest } from "next/server";

export const SESSION_COOKIE = "esg_session";
/** A supplier contact's portal session (WS7). Separate from staff sign-in: neither unlocks the other. */
export const SUPPLIER_COOKIE = "esg_supplier";
export const SUPPLIER_HEADER = "x-supplier-session";
export const apiBase = () => (process.env.ESG_API_URL || "http://127.0.0.1:8021").replace(/\/+$/, "");

const MAX_BODY = 30 * 1024 * 1024;

export const detail = (status: number, message: string) => NextResponse.json({ detail: message }, { status });

/** Cookie flags. `Secure` follows the public scheme so a plain-http localhost demo still works. */
export function sessionCookie(req: NextRequest, maxAge: number) {
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0].trim() || req.nextUrl.protocol.replace(":", "");
  return { httpOnly: true, sameSite: "lax" as const, secure: proto === "https", path: "/", maxAge };
}

/** A path inside this app, or null. Blocks "//host" and "/\host" open redirects. */
export function safePath(p: unknown): string | null {
  return typeof p === "string" && /^\/(?![/\\])[^\s\\]*$/.test(p) && !p.startsWith("/login") ? p : null;
}

/** Forward a request byte for byte (bills are binary) and stream the answer back. */
export async function forward(
  req: NextRequest, path: string, opts: { token?: string; timeoutMs?: number; headers?: Record<string, string> } = {},
): Promise<NextResponse> {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return detail(413, "This file is too large.");
  const headers: Record<string, string> = {};
  for (const h of ["content-type", "accept", "x-forwarded-for"]) {
    const v = req.headers.get(h);
    if (v) headers[h] = v;
  }
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  Object.assign(headers, opts.headers ?? {});
  const readOnly = req.method === "GET" || req.method === "HEAD";
  const body = readOnly ? undefined : await req.arrayBuffer();
  // A full recalculation on lock takes minutes, hence the long default.
  const send = () => fetch(`${apiBase()}${path}${req.nextUrl.search}`, {
    method: req.method, headers, body, cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(opts.timeoutMs ?? 290_000),
  });
  let res: Response;
  try {
    try {
      res = await send();
    } catch (e) {
      // A pooled connection the API has just closed as idle fails before the request is sent. A read is safe to
      // send again once; a write never is, as it may have reached the API.
      if (!readOnly || (e as Error)?.name === "TimeoutError") throw e;
      res = await send();
    }
  } catch (e) {
    return (e as Error)?.name === "TimeoutError"
      ? detail(504, "This is taking longer than expected. Check the list of runs in a minute before trying again.")
      : detail(502, "The ESG service cannot be reached. Check that the API is running, then try again.");
  }
  const out = new Headers({ "cache-control": "no-store" });
  for (const h of ["content-type", "content-disposition", "content-security-policy", "retry-after"]) {
    const v = res.headers.get(h);
    if (v) out.set(h, v);
  }
  if (!out.has("content-security-policy")) out.set("content-security-policy", "default-src 'none'; frame-ancestors 'self'");
  return new NextResponse(res.status === 204 ? null : res.body, { status: res.status, headers: out });
}
