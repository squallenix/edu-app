import { ExamStatus } from "@/generated/prisma/enums";
import { buildPaginationMeta, type PaginationMeta } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";

export interface StudentUpcomingExamDto {
  id: string;
  title: string;
  dueDate: string;
  time: string | null;
  duration: number | null;
  canTake: boolean;
}

export interface StudentRecentResultDto {
  id: string;
  attemptId: string;
  title: string;
  score: number | null;
  completedAt: string | null;
}

export interface StudentDashboardData {
  upcomingExams: StudentUpcomingExamDto[];
  recentResults: StudentRecentResultDto[];
}

export interface TeacherExamDto {
  id: string;
  title: string;
  students: number;
  date: string | null;
  availableAt: string | null;
  status: "DRAFT" | "PUBLISHED" | "CLOSED";
}

export interface TeacherActivityItemDto {
  id: string;
  studentName: string;
  examTitle: string;
  status: string;
  score: number | null;
  timestamp: string;
}

export interface TeacherDashboardData {
  teacherName: string;
  email: string;
  stats: {
    activeExams: number;
    totalStudents: number;
    avgScore: number;
    avgCompletion: number;
  };
  exams: TeacherExamDto[];
  recentActivity: TeacherActivityItemDto[];
}

export interface AdminUserDto {
  id: string;
  name: string;
  email: string;
  role: "student" | "teacher";
  joinDate: string;
}

export interface AdminExamDto {
  id: string;
  title: string;
  description: string | null;
  dueDate: string;
  createdAt: string;
  status: "DRAFT" | "PUBLISHED" | "CLOSED";
  questionCount: number;
  creatorName: string;
}

export interface AdminDashboardData {
  stats: {
    totalUsers: number;
    students: number;
    teachers: number;
    totalExams: number;
  };
  users: AdminUserDto[];
  exams: AdminExamDto[];
  pagination: {
    users: PaginationMeta;
    exams: PaginationMeta;
  };
}

export interface StudentMaterialDto {
  _id: string;
  title: string;
  subject: string;
  type: string;
  uploadDate: string;
  fileUrl: string | null;
}

export interface AdminMaterialDto {
  id: string;
  title: string;
  subject: string;
  type: string;
  fileUrl: string | null;
  createdAt: string;
}

function formatTimeForInput(date: Date | null) {
  if (!date) {
    return null;
  }

  return date.toISOString().slice(11, 19);
}

export async function getStudentDashboardData(
  studentId: string
): Promise<StudentDashboardData> {
  const now = Date.now();

  const [upcomingEnrollments, completedEnrollments] = await Promise.all([
    prisma.enrolledExam.findMany({
      where: {
        studentId,
        status: "approved",
        score: null,
        exam: {
          status: ExamStatus.PUBLISHED,
        },
      },
      select: {
        exam: {
          select: {
            id: true,
            title: true,
            dueDate: true,
            time: true,
            duration: true,
          },
        },
      },
      orderBy: {
        exam: {
          dueDate: "asc",
        },
      },
    }),
    prisma.enrolledExam.findMany({
      where: {
        studentId,
        score: { not: null },
      },
      select: {
        id: true,
        score: true,
        completedAt: true,
        exam: {
          select: {
            id: true,
            title: true,
          },
        },
      },
      orderBy: {
        completedAt: "desc",
      },
    }),
  ]);

  return {
    upcomingExams: upcomingEnrollments.map((e) => ({
      id: e.exam.id,
      title: e.exam.title,
      dueDate: e.exam.dueDate.toISOString(),
      time: formatTimeForInput(e.exam.time),
      duration: e.exam.duration,
      canTake: e.exam.dueDate.getTime() <= now,
    })),
    recentResults: completedEnrollments.map((e) => ({
      id: e.exam.id,
      attemptId: e.id,
      title: e.exam.title,
      score: e.score,
      completedAt: e.completedAt ? e.completedAt.toISOString() : null,
    })),
  };
}

export async function getTeacherDashboardData(teacher: {
  id: string;
  name: string;
  email: string;
}): Promise<TeacherDashboardData> {
  const [examsRaw, uniqueStudentsRaw, scoreAgg, recentEnrollments] =
    await Promise.all([
      prisma.exam.findMany({
        where: { createdById: teacher.id },
        select: {
          id: true,
          title: true,
          dueDate: true,
          status: true,
          _count: {
            select: {
              enrollments: {
                where: {
                  status: { in: ["approved", "completed"] },
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.enrolledExam.findMany({
        where: {
          exam: { createdById: teacher.id },
          status: { in: ["approved", "completed"] },
        },
        select: { studentId: true },
        distinct: ["studentId"],
      }),
      prisma.enrolledExam.aggregate({
        where: {
          exam: { createdById: teacher.id },
          score: { not: null },
        },
        _avg: {
          score: true,
        },
      }),
      prisma.enrolledExam.findMany({
        where: {
          exam: { createdById: teacher.id },
        },
        select: {
          id: true,
          status: true,
          score: true,
          enrolledAt: true,
          completedAt: true,
          student: {
            select: { name: true },
          },
          exam: {
            select: { title: true },
          },
        },
        orderBy: { enrolledAt: "desc" },
        take: 5,
      }),
    ]);

  const exams: TeacherExamDto[] = examsRaw.map((exam) => ({
    id: exam.id,
    title: exam.title,
    students: exam._count.enrollments,
    date: exam.dueDate ? exam.dueDate.toISOString().split("T")[0] : null,
    availableAt: exam.dueDate ? exam.dueDate.toISOString() : null,
    status: exam.status,
  }));

  const activeExams = exams.filter(
    (exam) => exam.status === "PUBLISHED"
  ).length;
  const totalStudents = uniqueStudentsRaw.length;
  const avgScore = Math.round(scoreAgg._avg.score ?? 0);

  const recentActivity: TeacherActivityItemDto[] = recentEnrollments.map(
    (en) => ({
      id: en.id,
      studentName: en.student.name,
      examTitle: en.exam.title,
      status: en.status,
      score: en.score,
      timestamp: (en.completedAt ?? en.enrolledAt).toISOString(),
    })
  );

  return {
    teacherName: teacher.name,
    email: teacher.email,
    stats: {
      activeExams,
      totalStudents,
      avgScore,
      avgCompletion: avgScore,
    },
    exams,
    recentActivity,
  };
}

export async function getAdminDashboardData(options?: {
  page?: number;
  limit?: number;
}): Promise<AdminDashboardData> {
  const page = Math.max(1, options?.page ?? 1);
  const limit = Math.min(100, Math.max(1, options?.limit ?? 50));
  const skip = (page - 1) * limit;

  const [
    studentTotal,
    teacherTotal,
    examTotal,
    recentStudents,
    recentTeachers,
    recentExams,
  ] = await Promise.all([
    prisma.student.count(),
    prisma.teacher.count(),
    prisma.exam.count(),
    prisma.student.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.teacher.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.exam.findMany({
      select: {
        id: true,
        title: true,
        description: true,
        dueDate: true,
        createdAt: true,
        status: true,
        createdBy: {
          select: { name: true },
        },
        _count: {
          select: { questions: true },
        },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
  ]);

  const users: AdminUserDto[] = [
    ...recentStudents.map((s) => ({
      id: s.id,
      name: s.name,
      email: s.email,
      role: "student" as const,
      joinDate: s.createdAt.toISOString(),
    })),
    ...recentTeachers.map((t) => ({
      id: t.id,
      name: t.name,
      email: t.email,
      role: "teacher" as const,
      joinDate: t.createdAt.toISOString(),
    })),
  ].sort(
    (a, b) =>
      new Date(b.joinDate).getTime() - new Date(a.joinDate).getTime()
  );

  const exams: AdminExamDto[] = recentExams.map((exam) => ({
    id: exam.id,
    title: exam.title,
    description: exam.description,
    dueDate: exam.dueDate.toISOString(),
    createdAt: exam.createdAt.toISOString(),
    status: exam.status,
    questionCount: exam._count.questions,
    creatorName: exam.createdBy.name,
  }));

  return {
    stats: {
      totalUsers: studentTotal + teacherTotal,
      students: studentTotal,
      teachers: teacherTotal,
      totalExams: examTotal,
    },
    users,
    exams,
    pagination: {
      users: buildPaginationMeta(studentTotal + teacherTotal, page, limit),
      exams: buildPaginationMeta(examTotal, page, limit),
    },
  };
}

export async function getPaginatedStudyMaterials(options?: {
  page?: number;
  limit?: number;
  subject?: string;
}): Promise<{ materials: StudentMaterialDto[]; pagination: PaginationMeta }> {
  const page = Math.max(1, options?.page ?? 1);
  const limit = Math.min(100, Math.max(1, options?.limit ?? 50));
  const skip = (page - 1) * limit;
  const subject = options?.subject?.trim();

  const where = subject
    ? { subject: { equals: subject, mode: "insensitive" as const } }
    : {};

  const [materials, total] = await Promise.all([
    prisma.studyMaterial.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.studyMaterial.count({ where }),
  ]);

  return {
    materials: materials.map((m) => ({
      _id: m.id,
      title: m.title,
      subject: m.subject,
      type: m.type,
      uploadDate: m.createdAt.toISOString(),
      fileUrl: m.fileUrl,
    })),
    pagination: buildPaginationMeta(total, page, limit),
  };
}

export async function getStudyMaterialsList(): Promise<StudentMaterialDto[]> {
  const { materials } = await getPaginatedStudyMaterials({
    page: 1,
    limit: 100,
  });
  return materials;
}

export async function getAdminMaterialsList(): Promise<AdminMaterialDto[]> {
  const materials = await prisma.studyMaterial.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return materials.map((m) => ({
    id: m.id,
    title: m.title,
    subject: m.subject,
    type: m.type,
    fileUrl: m.fileUrl,
    createdAt: m.createdAt.toISOString(),
  }));
}
