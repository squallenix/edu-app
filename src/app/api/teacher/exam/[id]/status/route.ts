import { NextResponse } from "next/server";

import { ExamStatus } from "@/generated/prisma/enums";
import { requireTeacher } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireTeacher();
    if (auth.error) {
      return auth.error;
    }

    const { teacher } = auth;
    const { id } = await params;

    const exam = await prisma.exam.findUnique({
      where: { id },
    });

    if (!exam || exam.createdById !== teacher.id) {
      return NextResponse.json(
        { error: "Exam not found" },
        { status: 404 }
      );
    }

    const status =
      exam.status === ExamStatus.PUBLISHED
        ? ExamStatus.CLOSED
        : ExamStatus.PUBLISHED;

    const updatedExam = await prisma.exam.update({
      where: { id },
      data: { status },
    });

    return NextResponse.json({
      success: true,
      exam: updatedExam,
    });
  } catch (error) {
    console.error("Toggle exam status error:", error);

    return NextResponse.json(
      { error: "Failed to update exam status" },
      { status: 500 }
    );
  }
}
