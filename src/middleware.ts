import { NextResponse, type NextRequest } from "next/server";

const dev = process.env.NODE_ENV !== "production";
// Pages that open without a session: sign-in, and the links sent to outsiders, which carry their own token.
const OPEN = /^\/(login|esg-supplier|esg-survey)(\/|$)/;

// Everything the portal needs is served from its own origin, so the policy can be closed: no third-party scripts,
// fonts, images or connections. A script runs only if it carries this request's number (nonce), so a script that
// somebody managed to put into a page does not.
function policy(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${dev ? " ws:" : ""}`,
    "object-src 'self'",
    "frame-src 'self' blob:",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

// Sends visitors without a session to sign-in. This is only a convenience for the person; the API checks the token
// and the permission on every request.
export function middleware(req: NextRequest) {
  const csp = policy(btoa(crypto.randomUUID()));
  if (!OPEN.test(req.nextUrl.pathname) && !req.cookies.get("esg_session")?.value) {
    const url = req.nextUrl.clone();
    const to = req.nextUrl.pathname + req.nextUrl.search;
    url.pathname = "/login";
    url.search = to === "/" ? "" : `?next=${encodeURIComponent(to)}`;
    return NextResponse.redirect(url);
  }
  // The framework reads the nonce from the policy on the request and puts it on its own scripts.
  const headers = new Headers(req.headers);
  headers.set("content-security-policy", csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("content-security-policy", csp);
  return res;
}

export const config = {
  matcher: ["/((?!api/|_next/|icon.svg|favicon.ico|manifest.webmanifest).*)"],
};
