import { NextResponse } from "next/server";

import { requireStudent } from "@/lib/auth-guards";
import { getStudentDashboardData } from "@/lib/dashboard-queries";

export async function GET() {
  try {
    const auth = await requireStudent();
    if (auth.error) {
      return auth.error;
    }

    const data = await getStudentDashboardData(auth.student.id);
    return NextResponse.json(data);
  } catch (error) {
    console.error("Student dashboard error:", error);

    return NextResponse.json(
      { error: "Failed to load student dashboard" },
      { status: 500 }
    );
  }
}
