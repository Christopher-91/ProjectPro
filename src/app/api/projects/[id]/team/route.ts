import { NextResponse } from "next/server";
import { ProjectRole, TaskStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireProjectRole } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";

const addMemberSchema = z.object({
  email: z.string().email(),
  role: z.nativeEnum(ProjectRole).default(ProjectRole.TEAM_MEMBER),
  responsibilities: z.string().optional(),
  allocatedHoursPerWeek: z.coerce.number().min(1).max(80).default(40),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await requireProjectRole(id);

    const [members, tasks] = await Promise.all([
      prisma.projectMember.findMany({
        where: { projectId: id },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              jobTitle: true,
              weeklyCapacityHours: true,
            },
          },
        },
      }),
      prisma.task.findMany({
        where: { projectId: id },
        select: {
          assigneeId: true,
          status: true,
          estimatedHours: true,
          actualHours: true,
        },
      }),
    ]);

    const workload = members.map((m) => {
      const userTasks = tasks.filter((t) => t.assigneeId === m.userId);
      const assignedHours = userTasks
        .filter((t) => t.status !== TaskStatus.COMPLETED)
        .reduce((s, t) => s + t.estimatedHours, 0);
      const completedTasks = userTasks.filter(
        (t) => t.status === TaskStatus.COMPLETED
      ).length;
      const actualHours = userTasks.reduce((s, t) => s + t.actualHours, 0);
      const overloaded = assignedHours > m.allocatedHoursPerWeek * 2;

      return {
        ...m,
        stats: {
          totalTasks: userTasks.length,
          completedTasks,
          assignedHours,
          actualHours,
          overloaded,
        },
      };
    });

    return NextResponse.json({ members: workload });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { user } = await requireProjectRole(id, [ProjectRole.PROJECT_MANAGER]);

    const body = await req.json();
    const parsed = addMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid member data" },
        { status: 400 }
      );
    }

    const targetUser = await prisma.user.findUnique({
      where: { email: parsed.data.email.toLowerCase().trim() },
    });
    if (!targetUser) {
      return NextResponse.json(
        { error: "No user found with that email address" },
        { status: 404 }
      );
    }

    const member = await prisma.$transaction(async (tx) => {
      const m = await tx.projectMember.upsert({
        where: { projectId_userId: { projectId: id, userId: targetUser.id } },
        update: {
          role: parsed.data.role,
          responsibilities: parsed.data.responsibilities?.trim() || null,
          allocatedHoursPerWeek: parsed.data.allocatedHoursPerWeek,
        },
        create: {
          projectId: id,
          userId: targetUser.id,
          role: parsed.data.role,
          responsibilities: parsed.data.responsibilities?.trim() || null,
          allocatedHoursPerWeek: parsed.data.allocatedHoursPerWeek,
        },
      });
      await logActivity(tx, {
        projectId: id,
        userId: user.id,
        action: "MEMBER_ADDED",
        entityType: "ProjectMember",
        entityId: m.id,
        details: `Added/updated ${targetUser.name} as ${parsed.data.role}`,
      });
      return m;
    });

    return NextResponse.json({ member }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await requireProjectRole(id, [ProjectRole.PROJECT_MANAGER]);
    const { searchParams } = new URL(req.url);
    const memberId = searchParams.get("memberId");
    if (!memberId) {
      return NextResponse.json(
        { error: "memberId is required" },
        { status: 400 }
      );
    }
    await prisma.projectMember.delete({ where: { id: memberId } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
