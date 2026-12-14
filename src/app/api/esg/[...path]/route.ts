import type { NextRequest } from "next/server";
import { SESSION_COOKIE, detail, forward } from "@/lib/server/api";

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
  return forward(req, `/api/esg/${path.map(encodeURIComponent).join("/")}`, { token });
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
