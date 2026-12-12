import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth-guards";
import { getPaginatedStudyMaterials } from "@/lib/dashboard-queries";
import { parsePagination } from "@/lib/pagination";

export async function GET(req: Request) {
  try {
    const auth = await requireSession();
    if (auth.error) {
      return auth.error;
    }

    const { page, limit } = parsePagination(req.url, {
      limit: 50,
      maxLimit: 100,
    });
    const subject = new URL(req.url).searchParams.get("subject")?.trim();

    const result = await getPaginatedStudyMaterials({
      page,
      limit,
      subject: subject || undefined,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("Fetch materials error:", error);

    return NextResponse.json(
      { error: "Failed to fetch materials" },
      { status: 500 }
    );
  }
}
