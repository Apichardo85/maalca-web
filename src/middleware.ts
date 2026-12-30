import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // El layout de /space lo lee para saber en qué página está y aplicar el perfil de acceso del usuario.
  request.headers.set("x-pathname", pathname);

  // Build a response we can attach updated Supabase cookies to
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Refresh session (also refreshes the cookie if expired)
  const { data: { user } } = await supabase.auth.getUser();
  const isLoggedIn = !!user;

  const isProtected = pathname.startsWith("/onboarding") ||
                      pathname.startsWith("/space") ||
                      pathname.startsWith("/station");
  const isAuthRoute  = pathname === "/login";

  if (isProtected && !isLoggedIn) {
    const loginUrl = new URL("/login", request.url);
    // /onboarding conserva su query (?type= que pone la home al elegir tipo de negocio) para volver con él.
    loginUrl.searchParams.set("redirect", pathname.startsWith("/onboarding") ? pathname + request.nextUrl.search : pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isAuthRoute && isLoggedIn) {
    return NextResponse.redirect(new URL("/me", request.url));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)",
  ],
};
