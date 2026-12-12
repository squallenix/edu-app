import { randomBytes } from "crypto";
import bcrypt from "bcrypt";
import { NextResponse } from "next/server";

import { ExamStatus } from "@/generated/prisma/enums";
import { requireSession } from "@/lib/auth-guards";
import { SYSTEM_TEACHER_EMAIL, normalizeEmail } from "@/lib/constants";
import { buildPaginationMeta, parsePagination } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { createExamPayloadSchema } from "@/validation/exam.validation";

async function getSystemTeacherId() {
  const existingTeacher = await prisma.teacher.findUnique({
    where: {
      email: SYSTEM_TEACHER_EMAIL,
    },
  });

  if (existingTeacher) {
    return existingTeacher.id;
  }

  const unguessableSecret = randomBytes(48).toString("hex");
  const password = await bcrypt.hash(unguessableSecret, 12);

  const systemTeacher = await prisma.teacher.create({
    data: {
      email: SYSTEM_TEACHER_EMAIL,
      name: "System Administrator",
      password,
    },
  });

  return systemTeacher.id;
}

function getScheduledDate(availableDate: string, availableTime: string) {
  const normalizedTime =
    availableTime.length === 5 ? `${availableTime}:00` : availableTime;
  const scheduledAt = new Date(`${availableDate}T${normalizedTime}`);

  if (Number.isNaN(scheduledAt.getTime())) {
    return null;
  }

  return scheduledAt;
}

export async function POST(req: Request) {
  try {
    const auth = await requireSession();
    if (auth.error) {
      return auth.error;
    }

    const { session } = auth;
    const rateLimitKey = `exam-create:${
      session.user.id ?? session.user.email
    }`;
    const rl = await checkRateLimit(rateLimitKey, {
      limit: 20,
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

    const parsed = createExamPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid exam data" },
        { status: 400 }
      );
    }

    const { title, duration, availableDate, availableTime, questions } =
      parsed.data;

    const scheduledAt = getScheduledDate(availableDate, availableTime);
    if (!scheduledAt) {
      return NextResponse.json(
        { error: "Invalid scheduled date or time" },
        { status: 400 }
      );
    }

    let createdById: string;

    if (session.user.role === "teacher") {
      const teacher = await prisma.teacher.findUnique({
        where: {
          email: normalizeEmail(session.user.email!),
        },
      });

      if (!teacher) {
        return NextResponse.json(
          { error: "Teacher not found" },
          { status: 404 }
        );
      }

      createdById = teacher.id;
    } else if (session.user.role === "admin") {
      createdById = await getSystemTeacherId();
    } else {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403 }
      );
    }

    const exam = await prisma.exam.create({
      data: {
        title,
        duration,
        dueDate: scheduledAt,
        time: scheduledAt,
        status: ExamStatus.DRAFT,
        createdById,
        questions: {
          create: questions.map((question, index) => ({
            type: "multiple_choice",
            content: question.question,
            options: JSON.stringify(question.options),
            answer: question.options[question.correctAnswer] ?? null,
            order: index + 1,
          })),
        },
      },
      include: {
        questions: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        exam,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create exam error:", error);

    return NextResponse.json(
      { error: "Failed to create exam" },
      { status: 500 }
    );
  }
}

export async function GET(req: Request) {
  try {
    const auth = await requireSession();
    if (auth.error) {
      return auth.error;
    }

    const { session } = auth;
    const { page, limit, skip } = parsePagination(req.url, {
      limit: 50,
      maxLimit: 100,
    });

    const search = new URL(req.url).searchParams.get("search")?.trim();
    const where = {
      status: ExamStatus.PUBLISHED,
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: "insensitive" as const } },
              {
                description: {
                  contains: search,
                  mode: "insensitive" as const,
                },
              },
            ],
          }
        : {}),
    };

    const [exams, total] = await Promise.all([
      prisma.exam.findMany({
        where,
        select: {
          id: true,
          title: true,
          description: true,
          duration: true,
          dueDate: true,
          createdBy: {
            select: {
              name: true,
              email: true,
            },
          },
          _count: {
            select: {
              questions: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.exam.count({ where }),
    ]);

    const enrollmentByExamId = new Map<string, string>();

    if (session.user.role === "student" && session.user.email) {
      const student = await prisma.student.findUnique({
        where: { email: normalizeEmail(session.user.email) },
        select: { id: true },
      });

      if (student) {
        const enrollments = await prisma.enrolledExam.findMany({
          where: {
            studentId: student.id,
            examId: { in: exams.map((e) => e.id) },
          },
          select: { examId: true, status: true },
        });

        for (const enrollment of enrollments) {
          enrollmentByExamId.set(enrollment.examId, enrollment.status);
        }
      }
    }

    const payload = exams.map((exam) => {
      const enrollmentStatus = enrollmentByExamId.get(exam.id);
      const isSystemCreator =
        exam.createdBy?.email === SYSTEM_TEACHER_EMAIL;

      return {
        _id: exam.id,
        title: exam.title,
        subject: exam.description ?? "",
        creator: exam.createdBy?.name ?? "",
        creatorType: isSystemCreator ? "admin" : "teacher",
        questions: exam._count.questions,
        duration: exam.duration ?? 0,
        date: exam.dueDate ? exam.dueDate.toISOString() : null,
        availableAt: exam.dueDate ? exam.dueDate.toISOString() : null,
        hasAccess:
          isSystemCreator ||
          enrollmentStatus === "approved" ||
          enrollmentStatus === "completed",
        requestPending: enrollmentStatus === "pending",
      };
    });

    return NextResponse.json({
      data: payload,
      pagination: buildPaginationMeta(total, page, limit),
    });
  } catch (error) {
    console.error("Fetch exams error:", error);

    return NextResponse.json(
      { error: "Failed to fetch exams" },
      { status: 500 }
    );
  }
}
