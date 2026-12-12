import { NextResponse } from "next/server";

import { requireTeacher } from "@/lib/auth-guards";
import { getTeacherDashboardData } from "@/lib/dashboard-queries";

export async function GET() {
  try {
    const auth = await requireTeacher();
    if (auth.error) {
      return auth.error;
    }

    const data = await getTeacherDashboardData(auth.teacher);
    return NextResponse.json(data);
  } catch (error) {
    console.error("Teacher dashboard error:", error);

    return NextResponse.json(
      { error: "Failed to load dashboard" },
      { status: 500 }
    );
  }
}
