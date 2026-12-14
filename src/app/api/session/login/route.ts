import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, apiBase, detail, safePath, sessionCookie } from "@/lib/server/api";

export const dynamic = "force-dynamic";

// Takes JSON from the sign-in form, or a plain form post if the page has not
// finished loading its script yet.
export async function POST(req: NextRequest) {
  const isForm = !(req.headers.get("content-type") ?? "").includes("application/json");
  let input: Record<string, unknown> = {};
  try {
    input = isForm ? Object.fromEntries(await req.formData()) : await req.json();
  } catch {
    /* handled below as missing fields */
  }
  const email = String(input?.email ?? "").trim();
  const password = String(input?.password ?? "");
  const next = safePath(input?.next);
  // Relative Location headers, so a proxy in front cannot change the host.
  const seeOther = (to: string) => new NextResponse(null, { status: 303, headers: { location: to } });
  const back = (code: string) => seeOther(`/login?error=${code}${next ? `&next=${encodeURIComponent(next)}` : ""}`);
  if (!email || !password) return isForm ? back("missing") : detail(422, "Enter your email and password.");

  let res: Response;
  try {
    const xff = req.headers.get("x-forwarded-for");
    res = await fetch(`${apiBase()}/api/auth/login`, {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(20_000),
      headers: { "content-type": "application/json", ...(xff ? { "x-forwarded-for": xff } : {}) },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    return isForm ? back("offline") : detail(502, "The ESG service cannot be reached. Check that the API is running, then try again.");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.access_token) {
    const msg = typeof body?.detail === "string" ? body.detail : "Sign-in failed. Check your email and password.";
    return isForm ? back(res.status === 429 ? "wait" : "wrong") : detail(res.ok ? 502 : res.status, msg);
  }
  const to = next ?? safePath(body.user?.landing) ?? "/";
  const out = isForm ? seeOther(to) : NextResponse.json({ to });
  out.cookies.set(SESSION_COOKIE, body.access_token, sessionCookie(req, Number(body.expires_in) || 8 * 3600));
  return out;
}
