import { NextResponse } from "next/server";

import { ExamStatus } from "@/generated/prisma/enums";
import { isPrismaErrorCode, requireStudent } from "@/lib/auth-guards";
import { SYSTEM_TEACHER_EMAIL } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireStudent();
    if (auth.error) {
      return auth.error;
    }

    const { student } = auth;
    const { id: examId } = await params;

    const rl = await checkRateLimit(`exam-start:${student.id}:${examId}`, {
      limit: 20,
      windowMs: 15 * 60 * 1000,
    });
    if (!rl.allowed) {
      return rateLimitResponse(rl.resetAt);
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      select: {
        id: true,
        title: true,
        status: true,
        dueDate: true,
        duration: true,
        createdBy: {
          select: {
            email: true,
          },
        },
      },
    });

    if (!exam) {
      return NextResponse.json(
        { error: "Exam not found" },
        { status: 404 }
      );
    }

    if (
      exam.status !== ExamStatus.PUBLISHED ||
      exam.dueDate.getTime() > Date.now()
    ) {
      return NextResponse.json(
        { error: "Exam is not available yet" },
        { status: 403 }
      );
    }

    const existing = await prisma.enrolledExam.findUnique({
      where: {
        studentId_examId: {
          studentId: student.id,
          examId,
        },
      },
      select: {
        id: true,
        status: true,
        startedAt: true,
      },
    });

    if (existing?.status === "completed") {
      return NextResponse.json(
        {
          error: "Exam already submitted",
          attemptId: existing.id,
        },
        { status: 409 }
      );
    }

    const isOpenAccess =
      exam.createdBy?.email === SYSTEM_TEACHER_EMAIL;

    if (!isOpenAccess && existing?.status !== "approved") {
      return NextResponse.json(
        { error: "Exam access not approved" },
        { status: 403 }
      );
    }

    const now = new Date();
    let attemptId: string;
    let startedAt: Date;

    if (existing) {
      attemptId = existing.id;
      if (existing.startedAt) {
        startedAt = existing.startedAt;
      } else {
        await prisma.enrolledExam.updateMany({
          where: {
            id: existing.id,
            startedAt: null,
          },
          data: {
            startedAt: now,
          },
        });

        const refreshed = await prisma.enrolledExam.findUnique({
          where: { id: existing.id },
          select: { startedAt: true },
        });
        startedAt = refreshed?.startedAt ?? now;
      }
    } else {
      try {
        const created = await prisma.enrolledExam.create({
          data: {
            title: exam.title,
            studentId: student.id,
            examId: exam.id,
            status: "approved",
            startedAt: now,
          },
          select: {
            id: true,
            startedAt: true,
          },
        });

        attemptId = created.id;
        startedAt = created.startedAt ?? now;
      } catch (err) {
        if (!isPrismaErrorCode(err, "P2002")) {
          throw err;
        }

        const raced = await prisma.enrolledExam.findUnique({
          where: {
            studentId_examId: {
              studentId: student.id,
              examId,
            },
          },
          select: {
            id: true,
            status: true,
            startedAt: true,
          },
        });

        if (!raced) {
          throw err;
        }

        if (raced.status === "completed") {
          return NextResponse.json(
            {
              error: "Exam already submitted",
              attemptId: raced.id,
            },
            { status: 409 }
          );
        }

        attemptId = raced.id;
        startedAt = raced.startedAt ?? now;
      }
    }

    const expiresAt =
      exam.duration && exam.duration > 0
        ? new Date(startedAt.getTime() + exam.duration * 60_000).toISOString()
        : null;

    return NextResponse.json({
      attemptId,
      startedAt: startedAt.toISOString(),
      expiresAt,
      serverNow: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Start exam error:", error);
    return NextResponse.json(
      { error: "Failed to start exam" },
      { status: 500 }
    );
  }
}
