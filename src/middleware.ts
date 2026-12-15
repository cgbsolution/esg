import { NextResponse, type NextRequest } from "next/server";

// Sends visitors without a session to sign-in. This is only a convenience for
// the person; the API checks the token and the permission on every request.
export function middleware(req: NextRequest) {
  if (req.cookies.get("esg_session")?.value) return NextResponse.next();
  const url = req.nextUrl.clone();
  const to = req.nextUrl.pathname + req.nextUrl.search;
  url.pathname = "/login";
  url.search = to === "/" ? "" : `?next=${encodeURIComponent(to)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!api/|login|esg-supplier/|esg-survey/|_next/|icon.svg|favicon.ico|manifest.webmanifest).*)"],
};
