import { NextResponse } from "next/server";

import { requireTeacher } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";
import { examAccessActionSchema } from "@/validation/exam.validation";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireTeacher();
    if (auth.error) {
      return auth.error;
    }

    const { teacher } = auth;
    const body = await req.json().catch(() => null);
    const parsed = examAccessActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Valid studentId is required",
        },
        { status: 400 }
      );
    }

    const { studentId } = parsed.data;
    const { id: examId } = await params;

    const exam = await prisma.exam.findUnique({ where: { id: examId } });
    if (!exam || exam.createdById !== teacher.id) {
      return NextResponse.json(
        { error: "Exam not found or not owned" },
        { status: 404 }
      );
    }

    const enrollment = await prisma.enrolledExam.findUnique({
      where: {
        studentId_examId: {
          studentId,
          examId,
        },
      },
    });

    if (!enrollment) {
      return NextResponse.json(
        { error: "Enrollment not found" },
        { status: 404 }
      );
    }

    if (enrollment.status === "completed") {
      return NextResponse.json(
        { error: "Cannot change status of a completed exam" },
        { status: 409 }
      );
    }

    await prisma.enrolledExam.update({
      where: { id: enrollment.id },
      data: { status: "approved" },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Approve error:", error);
    return NextResponse.json(
      { error: "Failed to approve" },
      { status: 500 }
    );
  }
}
