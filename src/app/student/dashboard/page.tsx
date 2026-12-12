import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";

import StudentDashboardClient from "@/components/student/student-dashboard-client";
import { authOptions } from "@/lib/auth";
import { normalizeEmail } from "@/lib/constants";
import { getStudentDashboardData } from "@/lib/dashboard-queries";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function StudentDashboardPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email || session.user.role !== "student") {
    redirect("/login");
  }

  const email = normalizeEmail(session.user.email);
  const student =
    (session.user.id
      ? await prisma.student.findUnique({
          where: { id: session.user.id },
          select: { id: true, name: true, email: true },
        })
      : null) ??
    (await prisma.student.findUnique({
      where: { email },
      select: { id: true, name: true, email: true },
    }));

  if (!student) {
    redirect("/login");
  }

  const initialData = await getStudentDashboardData(student.id);

  return (
    <StudentDashboardClient
      initialData={initialData}
      userName={student.name}
      userEmail={student.email}
    />
  );
}
