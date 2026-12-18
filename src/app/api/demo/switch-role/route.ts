import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, apiBase, safePath, sessionCookie } from "@/lib/server/api";
import { demoOn } from "@/lib/server/demo";

export const dynamic = "force-dynamic";

const absent = () => new NextResponse(null, { status: 404 });

// Demo mode only: become one of the demo company's people without a password. The API decides
// (fixed list of personas, demo company only) and issues that person's normal session.
export async function POST(req: NextRequest) {
  if (!demoOn()) return absent();
  const input = await req.json().catch(() => null);
  const persona = typeof input?.persona === "string" ? input.persona.slice(0, 40) : "";
  if (!persona) return absent();
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  let res: Response;
  try {
    res = await fetch(`${apiBase()}/api/demo/switch-role`, {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(20_000),
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ persona }),
    });
  } catch {
    return NextResponse.json({ detail: "The ESG service cannot be reached." }, { status: 502 });
  }
  if (!res.ok) return res.status === 404 ? absent() : NextResponse.json({ detail: "Switch failed." }, { status: res.status });
  const body = await res.json();
  const out = NextResponse.json({ to: safePath(body.user?.landing) ?? "/", persona: body.persona, name: body.user?.name, roleName: body.user?.roleName });
  out.cookies.set(SESSION_COOKIE, body.access_token, sessionCookie(req, Number(body.expires_in) || 7200));
  return out;
}
