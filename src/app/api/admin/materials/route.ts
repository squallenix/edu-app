import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";
import { createStudyMaterialSchema } from "@/validation/studyMaterial.validation";

export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) {
      return auth.error;
    }

    const materials = await prisma.studyMaterial.findMany({
      orderBy: {
        createdAt: "desc",
      },
    });

    return NextResponse.json(materials);
  } catch (error) {
    console.error("Fetch admin materials error:", error);
    return NextResponse.json(
      { error: "Failed to load materials" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) {
      return auth.error;
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 }
      );
    }

    const parsed = createStudyMaterialSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid material data",
        },
        { status: 400 }
      );
    }

    const { title, subject, type, fileUrl } = parsed.data;

    const material = await prisma.studyMaterial.create({
      data: {
        title,
        subject,
        type,
        fileUrl,
      },
    });

    return NextResponse.json(material, { status: 201 });
  } catch (error) {
    console.error("Create material error:", error);
    return NextResponse.json(
      { error: "Failed to create material" },
      { status: 500 }
    );
  }
}
