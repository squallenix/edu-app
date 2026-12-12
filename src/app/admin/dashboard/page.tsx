import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";

import AdminDashboardClient from "@/components/admin/admin-dashboard-client";
import { authOptions } from "@/lib/auth";
import { normalizeEmail } from "@/lib/constants";
import {
  getAdminDashboardData,
  getAdminMaterialsList,
} from "@/lib/dashboard-queries";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email || session.user.role !== "admin") {
    redirect("/login");
  }

  const email = normalizeEmail(session.user.email);
  const admin =
    (session.user.id
      ? await prisma.admin.findUnique({
          where: { id: session.user.id },
          select: { id: true },
        })
      : null) ??
    (await prisma.admin.findUnique({
      where: { email },
      select: { id: true },
    }));

  if (!admin) {
    redirect("/login");
  }

  const [initialDashboard, initialMaterials] = await Promise.all([
    getAdminDashboardData(),
    getAdminMaterialsList(),
  ]);

  return (
    <AdminDashboardClient
      initialDashboard={initialDashboard}
      initialMaterials={initialMaterials}
    />
  );
}
