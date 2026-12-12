import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth-guards";
import { getStudyMaterialsList } from "@/lib/dashboard-queries";

export async function GET() {
  try {
    const auth = await requireSession();
    if (auth.error) {
      return auth.error;
    }

    const payload = await getStudyMaterialsList();
    return NextResponse.json({ materials: payload });
  } catch (error) {
    console.error("Fetch materials error:", error);

    return NextResponse.json(
      { error: "Failed to fetch materials" },
      { status: 500 }
    );
  }
}
