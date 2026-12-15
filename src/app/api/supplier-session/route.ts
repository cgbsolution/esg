import { NextResponse, type NextRequest } from "next/server";
import { SUPPLIER_COOKIE, SUPPLIER_HEADER, apiBase, detail, sessionCookie } from "@/lib/server/api";

export const dynamic = "force-dynamic";

// Opens and closes a supplier contact's portal session (WS7). The one-time token
// from the emailed link is exchanged for a session here, on the server, so the
// session itself only ever lives in an httpOnly cookie.

function passOn(req: NextRequest): Record<string, string> {
  const out: Record<string, string> = { "content-type": "application/json" };
  for (const h of ["x-forwarded-for", "user-agent"]) {
    const v = req.headers.get(h);
    if (v) out[h] = v.slice(0, 400);
  }
  return out;
}

export async function POST(req: NextRequest) {
  let token = "";
  try {
    token = String((await req.json())?.token ?? "").trim();
  } catch {
    /* handled below */
  }
  if (!token || token.length > 200) return detail(422, "This sign-in link is incomplete.");
  let res: Response;
  try {
    res = await fetch(`${apiBase()}/api/esg/portal/sp/auth/consume`, {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(20_000), headers: passOn(req), body: JSON.stringify({ token }),
    });
  } catch {
    return detail(502, "The ESG service cannot be reached. Try again in a moment.");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.session) return NextResponse.json(body ?? { detail: "Sign-in failed." }, { status: res.ok ? 502 : res.status });
  const { session, ...rest } = body;
  const left = Math.floor((Date.parse(body.expiresAt) - Date.now()) / 1000);
  const out = NextResponse.json(rest);
  out.cookies.set(SUPPLIER_COOKIE, session, sessionCookie(req, Number.isFinite(left) && left > 0 ? left : 14 * 24 * 3600));
  return out;
}

export async function DELETE(req: NextRequest) {
  const s = req.cookies.get(SUPPLIER_COOKIE)?.value;
  if (s) {
    await fetch(`${apiBase()}/api/esg/portal/sp/auth/logout`, {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(10_000), headers: { ...passOn(req), [SUPPLIER_HEADER]: s },
    }).catch(() => null);
  }
  const out = NextResponse.json({ ok: true });
  out.cookies.set(SUPPLIER_COOKIE, "", sessionCookie(req, 0));
  return out;
}
