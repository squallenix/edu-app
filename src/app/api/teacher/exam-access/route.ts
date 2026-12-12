import { NextResponse } from "next/server";

import { requireTeacher } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";

type EnrollmentStatus = "pending" | "approved" | "rejected" | "completed";

export async function GET() {
  try {
    const auth = await requireTeacher();
    if (auth.error) {
      return auth.error;
    }

    const { teacher } = auth;

    const createdExams = await prisma.exam.findMany({
      where: { createdById: teacher.id },
      select: {
        id: true,
        title: true,
        dueDate: true,
        _count: {
          select: {
            questions: true,
          },
        },
        enrollments: {
          select: {
            status: true,
            enrolledAt: true,
            student: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
          orderBy: { enrolledAt: "desc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const payload = createdExams.map((exam) => ({
      _id: exam.id,
      examTitle: exam.title,
      examDate: exam.dueDate ? exam.dueDate.toISOString() : null,
      totalQuestions: exam._count.questions,
      students: exam.enrollments.map((en) => ({
        _id: en.student.id,
        name: en.student.name,
        email: en.student.email,
        requestDate: en.enrolledAt.toISOString(),
        status: (en.status as EnrollmentStatus) ?? "pending",
      })),
    }));

    return NextResponse.json({ data: payload });
  } catch (error) {
    console.error("Teacher exam access error:", error);
    return NextResponse.json(
      { error: "Failed to load access requests" },
      { status: 500 }
    );
  }
}
