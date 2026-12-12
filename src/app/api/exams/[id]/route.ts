import { NextResponse } from "next/server";

import { ExamStatus } from "@/generated/prisma/enums";
import { requireSession } from "@/lib/auth-guards";
import { SYSTEM_TEACHER_EMAIL, normalizeEmail } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

function isExamAvailable(dueDate: Date) {
  return dueDate.getTime() <= Date.now();
}

function parseOptions(raw: string | null): string[] {
  if (!raw) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSession();
    if (auth.error) {
      return auth.error;
    }

    const { session } = auth;
    const { id: examId } = await params;

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      select: {
        id: true,
        title: true,
        duration: true,
        dueDate: true,
        status: true,
        createdBy: {
          select: {
            email: true,
            name: true,
          },
        },
        questions: {
          orderBy: { order: "asc" },
          select: {
            order: true,
            content: true,
            options: true,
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

    if (exam.status !== ExamStatus.PUBLISHED) {
      return NextResponse.json(
        { error: "Exam is not active" },
        { status: 403 }
      );
    }

    const isOpenAccess =
      exam.createdBy?.email === SYSTEM_TEACHER_EMAIL;

    let student: { id: string } | null = null;
    if (session.user.role === "student") {
      student = await prisma.student.findUnique({
        where: { email: normalizeEmail(session.user.email!) },
        select: { id: true },
      });

      if (!student) {
        return NextResponse.json(
          { error: "Student not found" },
          { status: 404 }
        );
      }
    }

    const enrollment = student
      ? await prisma.enrolledExam.findUnique({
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
        })
      : null;

    if (!isOpenAccess) {
      if (
        !student ||
        !enrollment ||
        (enrollment.status !== "approved" &&
          enrollment.status !== "completed")
      ) {
        return NextResponse.json(
          { error: "Exam access not approved" },
          { status: 403 }
        );
      }
    }

    const alreadyCompleted = enrollment?.status === "completed";
    const available = isExamAvailable(exam.dueDate);
    const canTake = available && !alreadyCompleted;

    const questions = canTake
      ? exam.questions.map((q) => ({
          id: q.order,
          question: q.content,
          options: parseOptions(q.options),
        }))
      : [];

    const questionCount = exam.questions.length;
    const totalMarks = questionCount;
    const startedAt = enrollment?.startedAt ?? null;
    const expiresAt =
      startedAt && exam.duration && exam.duration > 0
        ? new Date(startedAt.getTime() + exam.duration * 60_000).toISOString()
        : null;

    return NextResponse.json({
      data: {
        _id: exam.id,
        title: exam.title,
        duration: exam.duration ?? 0,
        availableAt: exam.dueDate.toISOString(),
        canTake,
        alreadyCompleted,
        completedAttemptId: alreadyCompleted ? enrollment!.id : null,
        startedAt: startedAt ? startedAt.toISOString() : null,
        expiresAt,
        totalMarks,
        questionCount,
        questions,
      },
    });
  } catch (error) {
    console.error("Fetch exam by id error:", error);
    return NextResponse.json(
      { error: "Failed to fetch exam" },
      { status: 500 }
    );
  }
}
