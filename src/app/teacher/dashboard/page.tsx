import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";

import TeacherDashboardClient from "@/components/teacher/teacher-dashboard-client";
import { authOptions } from "@/lib/auth";
import { normalizeEmail } from "@/lib/constants";
import { getTeacherDashboardData } from "@/lib/dashboard-queries";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function TeacherDashboardPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email || session.user.role !== "teacher") {
    redirect("/login");
  }

  const email = normalizeEmail(session.user.email);
  const teacher =
    (session.user.id
      ? await prisma.teacher.findUnique({
          where: { id: session.user.id },
          select: { id: true, name: true, email: true },
        })
      : null) ??
    (await prisma.teacher.findUnique({
      where: { email },
      select: { id: true, name: true, email: true },
    }));

  if (!teacher) {
    redirect("/login");
  }

  const initialData = await getTeacherDashboardData(teacher);

  return <TeacherDashboardClient initialData={initialData} />;
}
