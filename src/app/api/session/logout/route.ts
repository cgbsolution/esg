import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, sessionCookie } from "@/lib/server/api";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const out = NextResponse.json({ ok: true });
  out.cookies.set(SESSION_COOKIE, "", sessionCookie(req, 0));
  return out;
}
