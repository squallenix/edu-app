import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/auth-guards";
import { getAdminDashboardData } from "@/lib/dashboard-queries";

export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) {
      return auth.error;
    }

    const data = await getAdminDashboardData();
    return NextResponse.json(data);
  } catch (error) {
    console.error("Admin dashboard error:", error);

    return NextResponse.json(
      { error: "Failed to load admin dashboard" },
      { status: 500 }
    );
  }
}
