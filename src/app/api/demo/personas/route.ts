import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, forward } from "@/lib/server/api";
import { demoOn } from "@/lib/server/demo";

export const dynamic = "force-dynamic";

// Demo mode only: the people the persona switcher offers. 404 everywhere else.
export async function GET(req: NextRequest) {
  if (!demoOn()) return new NextResponse(null, { status: 404 });
  return forward(req, "/api/demo/personas", { token: req.cookies.get(SESSION_COOKIE)?.value, timeoutMs: 20_000 });
}
