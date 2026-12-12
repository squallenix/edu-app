import { getToken } from "next-auth/jwt";
import { NextResponse, type NextRequest } from "next/server";

import { isValidRole } from "@/lib/constants";

const ROLE_PREFIXES = [
  { prefix: "/admin", role: "admin" },
  { prefix: "/teacher", role: "teacher" },
  { prefix: "/student", role: "student" },
] as const;

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  if (!token) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  const matched = ROLE_PREFIXES.find(({ prefix }) =>
    pathname.startsWith(prefix)
  );

  if (matched && token.role !== matched.role) {
    const redirectPath = isValidRole(token.role)
      ? `/${token.role}/dashboard`
      : "/login";
    return NextResponse.redirect(new URL(redirectPath, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/teacher/:path*", "/student/:path*"],
};
