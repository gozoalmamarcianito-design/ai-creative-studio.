import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "acs_session";
const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * - Redirige a /login las rutas privadas sin cookie de sesión (la validación
 *   completa de la sesión y del rol se hace en el servidor).
 * - Protección CSRF: rechaza peticiones mutantes desde otros orígenes.
 */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith("/api/") && MUTATING.has(req.method)) {
    const origin = req.headers.get("origin");
    const site = req.headers.get("sec-fetch-site");
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (site === "cross-site" || (origin && host && new URL(origin).host !== host)) {
      return NextResponse.json({ error: { code: "CSRF", message: "Origen no permitido" } }, { status: 403 });
    }
  }

  if (pathname.startsWith("/studio") && !req.cookies.get(SESSION_COOKIE)) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + req.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/studio/:path*", "/api/:path*"] };
