import { NextResponse } from "next/server";
import bcrypt from "bcrypt";

import { SYSTEM_TEACHER_EMAIL } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { signupSchema } from "@/validation/auth.validation";

export async function POST(request: Request) {
  try {
    const rl = await checkRateLimit(`signup:${getClientIp(request)}`, {
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!rl.allowed) {
      return rateLimitResponse(rl.resetAt);
    }
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 }
      );
    }

    if ((body as Record<string, unknown>).role === "admin") {
      return NextResponse.json(
        { error: "Admin accounts cannot be self-registered" },
        { status: 403 }
      );
    }

    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid signup data" },
        { status: 400 }
      );
    }

    const { email, fullName: name, password, role } = parsed.data;

    if (email === SYSTEM_TEACHER_EMAIL) {
      return NextResponse.json(
        { error: "Reserved email address" },
        { status: 400 }
      );
    }

    const [existingStudent, existingTeacher, existingAdmin] =
      await Promise.all([
        prisma.student.findUnique({ where: { email } }),
        prisma.teacher.findUnique({ where: { email } }),
        prisma.admin.findUnique({ where: { email } }),
      ]);

    if (existingStudent || existingTeacher || existingAdmin) {
      return NextResponse.json(
        { error: "User already exists" },
        { status: 409 }
      );
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user =
      role === "student"
        ? await prisma.student.create({
            data: {
              email,
              name,
              password: hashedPassword,
            },
          })
        : await prisma.teacher.create({
            data: {
              email,
              name,
              password: hashedPassword,
            },
          });

    return NextResponse.json(
      {
        message: "User created successfully",
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Signup error:", error);

    return NextResponse.json(
      {
        error: "Internal Server Error",
      },
      { status: 500 }
    );
  }
}
