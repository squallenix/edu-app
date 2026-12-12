import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/auth-guards";
import { getAdminDashboardData } from "@/lib/dashboard-queries";
import { parsePagination } from "@/lib/pagination";

export async function GET(req: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) {
      return auth.error;
    }

    const { page, limit } = parsePagination(req.url, {
      limit: 50,
      maxLimit: 100,
    });

    const data = await getAdminDashboardData({ page, limit });
    return NextResponse.json(data);
  } catch (error) {
    console.error("Admin dashboard error:", error);

    return NextResponse.json(
      { error: "Failed to load admin dashboard" },
      { status: 500 }
    );
  }
}
