import { NextResponse } from "next/server";

import { ExamStatus } from "@/generated/prisma/enums";
import { isPrismaErrorCode, requireStudent } from "@/lib/auth-guards";
import { SYSTEM_TEACHER_EMAIL } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { submitExamSchema } from "@/validation/exam.validation";

const SUBMIT_GRACE_MS = 30_000;

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireStudent();
    if (auth.error) {
      return auth.error;
    }

    const { student } = auth;
    const { id: examId } = await params;

    const rl = await checkRateLimit(`exam-submit:${student.id}:${examId}`, {
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!rl.allowed) {
      return rateLimitResponse(rl.resetAt);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 }
      );
    }

    const parsed = submitExamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid answers payload",
        },
        { status: 400 }
      );
    }

    const { answers } = parsed.data;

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
        questions: {
          orderBy: { order: "asc" },
          select: {
            order: true,
            answer: true,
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

    if (exam.duration && exam.duration > 0) {
      if (!existing?.startedAt) {
        return NextResponse.json(
          { error: "Exam session has not been started" },
          { status: 400 }
        );
      }

      const deadlineMs =
        existing.startedAt.getTime() +
        exam.duration * 60_000 +
        SUBMIT_GRACE_MS;

      if (Date.now() > deadlineMs) {
        return NextResponse.json(
          { error: "Exam time limit exceeded" },
          { status: 403 }
        );
      }
    }

    let correct = 0;

    for (const q of exam.questions) {
      const qId = String(q.order);
      const submitted = answers[qId];

      if (!submitted) continue;

      if (q.answer && submitted === q.answer) {
        correct++;
      }
    }

    const total = exam.questions.length || 1;
    const score = Math.round((correct / total) * 100);

    let recordId: string;

    if (existing) {
      const updated = await prisma.enrolledExam.updateMany({
        where: {
          id: existing.id,
          status: { not: "completed" },
        },
        data: {
          score,
          correctCount: correct,
          answers,
          status: "completed",
          completedAt: new Date(),
        },
      });

      if (updated.count === 0) {
        return NextResponse.json(
          {
            error: "Exam already submitted",
            attemptId: existing.id,
          },
          { status: 409 }
        );
      }

      recordId = existing.id;
    } else {
      try {
        const created = await prisma.enrolledExam.create({
          data: {
            title: exam.title,
            studentId: student.id,
            examId: exam.id,
            score,
            correctCount: correct,
            answers,
            status: "completed",
            completedAt: new Date(),
          },
        });

        recordId = created.id;
      } catch (err) {
        if (isPrismaErrorCode(err, "P2002")) {
          return NextResponse.json(
            { error: "Exam already submitted" },
            { status: 409 }
          );
        }
        throw err;
      }
    }

    return NextResponse.json({ attemptId: recordId, score });
  } catch (error) {
    console.error("Submit exam error:", error);
    return NextResponse.json(
      { error: "Failed to submit exam" },
      { status: 500 }
    );
  }
}
