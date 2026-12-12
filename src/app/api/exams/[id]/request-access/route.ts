import { NextResponse } from "next/server";

import { ExamStatus } from "@/generated/prisma/enums";
import { requireStudent } from "@/lib/auth-guards";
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

    const rl = await checkRateLimit(`exam-access:${student.id}`, {
      limit: 30,
      windowMs: 15 * 60 * 1000,
    });
    if (!rl.allowed) {
      return rateLimitResponse(rl.resetAt);
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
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

    const existing = await prisma.enrolledExam.findUnique({
      where: {
        studentId_examId: {
          studentId: student.id,
          examId,
        },
      },
    });

    if (existing) {
      return NextResponse.json({
        success: true,
        message: "Request already exists",
      });
    }

    await prisma.enrolledExam.create({
      data: {
        title: exam.title,
        studentId: student.id,
        examId: exam.id,
        status: "pending",
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Request access error:", error);

    return NextResponse.json(
      { error: "Failed to request access" },
      { status: 500 }
    );
  }
}
