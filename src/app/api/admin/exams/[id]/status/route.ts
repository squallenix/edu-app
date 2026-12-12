import { NextResponse } from "next/server";

import { ExamStatus } from "@/generated/prisma/enums";
import { requireAdmin } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";
import { updateExamStatusSchema } from "@/validation/exam.validation";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdmin();
    if (auth.error) {
      return auth.error;
    }

    const rawText = await req.text().catch(() => "");
    let parsedBody: unknown = {};
    if (rawText.trim()) {
      try {
        parsedBody = JSON.parse(rawText);
      } catch {
        return NextResponse.json(
          { error: "Invalid JSON body" },
          { status: 400 }
        );
      }
    }

    const parsed = updateExamStatusSchema.safeParse(parsedBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid exam status",
        },
        { status: 400 }
      );
    }

    const { id } = await params;
    const exam = await prisma.exam.findUnique({
      where: { id },
    });

    if (!exam) {
      return NextResponse.json(
        { error: "Exam not found" },
        { status: 404 }
      );
    }

    const nextStatus =
      parsed.data.status ??
      (exam.status === ExamStatus.PUBLISHED
        ? ExamStatus.CLOSED
        : ExamStatus.PUBLISHED);

    const updatedExam = await prisma.exam.update({
      where: { id },
      data: { status: nextStatus },
    });

    return NextResponse.json({
      success: true,
      exam: updatedExam,
    });
  } catch (error) {
    console.error("Admin toggle exam status error:", error);

    return NextResponse.json(
      { error: "Failed to update exam status" },
      { status: 500 }
    );
  }
}
