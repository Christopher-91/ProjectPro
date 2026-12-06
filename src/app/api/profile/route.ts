import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireSession } from "@/lib/rbac";

const updateProfileSchema = z.object({
  name: z.string().min(2).optional(),
  jobTitle: z.string().min(2).optional(),
  weeklyCapacityHours: z.number().min(1).max(100).optional(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(6).optional(),
});

export async function GET() {
  try {
    const sessionUser = await requireSession();
    const user = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: {
        id: true,
        name: true,
        email: true,
        jobTitle: true,
        weeklyCapacityHours: true,
        globalRole: true,
        createdAt: true,
      },
    });
    return NextResponse.json({ user });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const sessionUser = await requireSession();
    const body = await req.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const updateData: {
      name?: string;
      jobTitle?: string;
      weeklyCapacityHours?: number;
      passwordHash?: string;
    } = {};

    if (parsed.data.name) updateData.name = parsed.data.name.trim();
    if (parsed.data.jobTitle) updateData.jobTitle = parsed.data.jobTitle.trim();
    if (parsed.data.weeklyCapacityHours !== undefined) {
      updateData.weeklyCapacityHours = parsed.data.weeklyCapacityHours;
    }

    if (parsed.data.newPassword) {
      const existing = await prisma.user.findUnique({
        where: { id: sessionUser.id },
      });
      if (!existing || !parsed.data.currentPassword) {
        return NextResponse.json(
          { error: "Current password is required to set a new password" },
          { status: 400 }
        );
      }
      const valid = await bcrypt.compare(
        parsed.data.currentPassword,
        existing.passwordHash
      );
      if (!valid) {
        return NextResponse.json(
          { error: "Current password is incorrect" },
          { status: 400 }
        );
      }
      updateData.passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
    }

    const user = await prisma.user.update({
      where: { id: sessionUser.id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        jobTitle: true,
        weeklyCapacityHours: true,
        globalRole: true,
      },
    });

    return NextResponse.json({ user });
  } catch (error) {
    return handleApiError(error);
  }
}
