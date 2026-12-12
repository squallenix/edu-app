import { NextResponse } from "next/server";

import { isPrismaErrorCode, requireAdmin } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdmin();
    if (auth.error) {
      return auth.error;
    }

    const { id } = await params;

    const student = await prisma.student.findUnique({
      where: { id },
      select: { id: true },
    });

    if (student) {
      await prisma.student.delete({
        where: { id },
      });

      return NextResponse.json({
        success: true,
      });
    }

    const teacher = await prisma.teacher.findUnique({
      where: { id },
      select: { id: true },
    });

    if (teacher) {
      await prisma.teacher.delete({
        where: { id },
      });

      return NextResponse.json({
        success: true,
      });
    }

    return NextResponse.json(
      {
        error: "User not found",
      },
      {
        status: 404,
      }
    );
  } catch (error) {
    if (isPrismaErrorCode(error, "P2025")) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
    }

    console.error("Delete user error:", error);
    return NextResponse.json(
      { error: "Failed to delete user" },
      { status: 500 }
    );
  }
}
