import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/auth-guards";
import { buildPaginationMeta, parsePagination } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { createStudyMaterialSchema } from "@/validation/studyMaterial.validation";

export async function GET(req: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) {
      return auth.error;
    }

    const { page, limit, skip } = parsePagination(req.url, {
      limit: 100,
      maxLimit: 100,
    });

    const [materials, total] = await Promise.all([
      prisma.studyMaterial.findMany({
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.studyMaterial.count(),
    ]);

    const meta = buildPaginationMeta(total, page, limit);

    return NextResponse.json(materials, {
      headers: {
        "X-Total-Count": String(meta.total),
        "X-Page": String(meta.page),
        "X-Total-Pages": String(meta.totalPages),
      },
    });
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

    const rl = await checkRateLimit(`material-create:${auth.admin.id}`, {
      limit: 30,
      windowMs: 15 * 60 * 1000,
    });
    if (!rl.allowed) {
      return rateLimitResponse(rl.resetAt);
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
