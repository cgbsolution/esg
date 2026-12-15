import type { NextRequest } from "next/server";
import { SESSION_COOKIE, SUPPLIER_COOKIE, SUPPLIER_HEADER, detail, forward } from "@/lib/server/api";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

type Params = { params: Promise<{ path: string[] }> };

async function handle(req: NextRequest, { params }: Params) {
  const { path } = await params;
  if (path.some((s) => !s || s === "." || s === ".." || /[\\/]/.test(s))) return detail(404, "Not found.");
  // Links sent to outsiders are authorised by their own token. They behave the
  // same whether or not the visitor happens to be signed in here.
  const isPublic = path[0] === "portal";
  const token = isPublic ? undefined : req.cookies.get(SESSION_COOKIE)?.value;
  if (!isPublic && !token) return detail(401, "Your session has ended. Sign in again.");
  // The supplier portal (WS7) carries its session in an httpOnly cookie, read
  // here and sent as a header. Opening and closing that session goes through
  // /api/supplier-session, which sets and clears the cookie.
  let headers: Record<string, string> | undefined;
  if (isPublic && path[1] === "sp") {
    if (path[2] === "auth" && (path[3] === "consume" || path[3] === "logout")) return detail(404, "Not found.");
    const s = req.cookies.get(SUPPLIER_COOKIE)?.value;
    if (s) headers = { [SUPPLIER_HEADER]: s };
  }
  return forward(req, `/api/esg/${path.map(encodeURIComponent).join("/")}`, { token, headers });
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
