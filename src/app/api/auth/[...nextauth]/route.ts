import NextAuth from "next-auth";
import type { NextRequest } from "next/server";

import { authOptions } from "@/lib/auth";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";

export const runtime = "nodejs";

const handler = NextAuth(authOptions);

export { handler as GET };

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ nextauth: string[] }> }
) {
  if (req.nextUrl.pathname.endsWith("/callback/credentials")) {
    const rl = await checkRateLimit(`login:${getClientIp(req)}`, {
      limit: 20,
      windowMs: 15 * 60 * 1000,
    });

    if (!rl.allowed) {
      return rateLimitResponse(rl.resetAt);
    }
  }

  return handler(req, context);
}
