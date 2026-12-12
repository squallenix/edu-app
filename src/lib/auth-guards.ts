import { getServerSession, type Session } from "next-auth";
import { NextResponse } from "next/server";

import { authOptions } from "@/lib/auth";
import { normalizeEmail } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

type AuthError = {
  error: NextResponse;
  session?: never;
  admin?: never;
  teacher?: never;
  student?: never;
};

type SessionResult =
  | AuthError
  | { error?: never; session: Session };

type AdminResult =
  | AuthError
  | {
      error?: never;
      session: Session;
      admin: NonNullable<Awaited<ReturnType<typeof prisma.admin.findUnique>>>;
    };

type TeacherResult =
  | AuthError
  | {
      error?: never;
      session: Session;
      teacher: NonNullable<
        Awaited<ReturnType<typeof prisma.teacher.findUnique>>
      >;
    };

type StudentResult =
  | AuthError
  | {
      error?: never;
      session: Session;
      student: NonNullable<
        Awaited<ReturnType<typeof prisma.student.findUnique>>
      >;
    };

export async function requireSession(): Promise<SessionResult> {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    return {
      error: NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      ),
    };
  }

  return { session };
}

export async function requireAdmin(): Promise<AdminResult> {
  const auth = await requireSession();
  if (auth.error) {
    return auth;
  }

  const { session } = auth;
  const email = normalizeEmail(session.user.email!);

  if (session.user.role !== "admin") {
    return {
      error: NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      ),
    };
  }

  const admin =
    (session.user.id
      ? await prisma.admin.findUnique({ where: { id: session.user.id } })
      : null) ?? (await prisma.admin.findUnique({ where: { email } }));

  if (!admin) {
    return {
      error: NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      ),
    };
  }

  return { session, admin };
}

export async function requireTeacher(): Promise<TeacherResult> {
  const auth = await requireSession();
  if (auth.error) {
    return auth;
  }

  const { session } = auth;

  if (session.user.role !== "teacher") {
    return {
      error: NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      ),
    };
  }

  const email = normalizeEmail(session.user.email!);
  const teacher =
    (session.user.id
      ? await prisma.teacher.findUnique({ where: { id: session.user.id } })
      : null) ?? (await prisma.teacher.findUnique({ where: { email } }));

  if (!teacher) {
    return {
      error: NextResponse.json(
        { error: "Teacher not found" },
        { status: 404 }
      ),
    };
  }

  return { session, teacher };
}

export async function requireStudent(): Promise<StudentResult> {
  const auth = await requireSession();
  if (auth.error) {
    return auth;
  }

  const { session } = auth;

  if (session.user.role !== "student") {
    return {
      error: NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      ),
    };
  }

  const email = normalizeEmail(session.user.email!);
  const student =
    (session.user.id
      ? await prisma.student.findUnique({ where: { id: session.user.id } })
      : null) ?? (await prisma.student.findUnique({ where: { email } }));

  if (!student) {
    return {
      error: NextResponse.json(
        { error: "Student not found" },
        { status: 404 }
      ),
    };
  }

  return { session, student };
}

export function isPrismaErrorCode(
  error: unknown,
  code: string
): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === code
  );
}
