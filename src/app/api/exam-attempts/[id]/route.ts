import { NextResponse } from "next/server";

import { requireStudent } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";

function getGrade(score: number) {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";

  return "F";
}

function parseSavedAnswers(
  raw: unknown
): Record<string, string> | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }

  const normalized: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string") {
      normalized[key] = value;
    }
  }
  return normalized;
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireStudent();
    if (auth.error) {
      return auth.error;
    }

    const { student } = auth;
    const { id } = await params;

    const attempt = await prisma.enrolledExam.findUnique({
      where: { id },
      select: {
        id: true,
        studentId: true,
        status: true,
        score: true,
        correctCount: true,
        answers: true,
        exam: {
          select: {
            title: true,
            questions: {
              orderBy: { order: "asc" },
              select: {
                id: true,
                order: true,
                content: true,
                answer: true,
              },
            },
          },
        },
      },
    });

    if (
      !attempt ||
      attempt.studentId !== student.id ||
      attempt.status !== "completed"
    ) {
      return NextResponse.json(
        { error: "Result not found" },
        { status: 404 }
      );
    }

    const percentage = Math.round(attempt.score ?? 0);
    const totalQuestions = attempt.exam.questions.length;
    const correctAnswers =
      attempt.correctCount ??
      Math.round((percentage / 100) * totalQuestions);

    const savedAnswers = parseSavedAnswers(attempt.answers);
    const questions = savedAnswers
      ? attempt.exam.questions.map((q) => {
          const userAnswer = savedAnswers[String(q.order)] ?? null;
          const correctAnswer = q.answer ?? "";
          return {
            id: q.id,
            question: q.content,
            userAnswer,
            correctAnswer,
            isCorrect: Boolean(
              correctAnswer && userAnswer === correctAnswer
            ),
          };
        })
      : [];

    return NextResponse.json({
      data: {
        examTitle: attempt.exam.title,
        score: percentage,
        percentage,
        grade: getGrade(percentage),
        passed: percentage >= 60,
        totalQuestions,
        correctAnswers,
        questions,
      },
    });
  } catch (error) {
    console.error("Fetch exam result error:", error);

    return NextResponse.json(
      { error: "Failed to load result" },
      { status: 500 }
    );
  }
}
