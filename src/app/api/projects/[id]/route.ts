import { NextResponse } from "next/server";
import { Priority, ProjectRole, ProjectStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireProjectRole } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";

const updateProjectSchema = z.object({
  name: z.string().min(3).optional(),
  description: z.string().min(5).optional(),
  objectives: z.string().nullable().optional(),
  scope: z.string().nullable().optional(),
  startDate: z.string().optional(),
  expectedEndDate: z.string().optional(),
  actualEndDate: z.string().nullable().optional(),
  estimatedBudget: z.coerce.number().min(0).optional(),
  currency: z.string().min(3).max(5).optional(),
  priority: z.nativeEnum(Priority).optional(),
  status: z.nativeEnum(ProjectStatus).optional(),
  isArchived: z.boolean().optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { role } = await requireProjectRole(id);

    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        methodology: true,
        manager: { select: { id: true, name: true, email: true, jobTitle: true } },
        members: {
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
        },
        phases: { orderBy: { orderIndex: "asc" } },
        milestones: {
          orderBy: { targetDate: "asc" },
          include: { owner: { select: { id: true, name: true } } },
        },
        activityLogs: {
          orderBy: { createdAt: "desc" },
          take: 15,
          include: { user: { select: { id: true, name: true } } },
        },
        _count: {
          select: { tasks: true, risks: true, expenses: true, wbsNodes: true },
        },
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    return NextResponse.json({
      project: {
        ...project,
        estimatedBudget: Number(project.estimatedBudget),
        userRole: role,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { user } = await requireProjectRole(id, [ProjectRole.PROJECT_MANAGER]);

    const body = await req.json();
    const parsed = updateProjectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const data: Record<string, unknown> = { ...parsed.data };
    if (parsed.data.startDate) data.startDate = new Date(parsed.data.startDate);
    if (parsed.data.expectedEndDate) {
      data.expectedEndDate = new Date(parsed.data.expectedEndDate);
    }
    if (parsed.data.actualEndDate !== undefined) {
      data.actualEndDate = parsed.data.actualEndDate
        ? new Date(parsed.data.actualEndDate)
        : null;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const p = await tx.project.update({
        where: { id },
        data,
        include: { methodology: true },
      });
      await logActivity(tx, {
        projectId: id,
        userId: user.id,
        action: "PROJECT_UPDATED",
        entityType: "Project",
        entityId: id,
        details: `Updated project "${p.name}"`,
      });
      return p;
    });

    return NextResponse.json({
      project: { ...updated, estimatedBudget: Number(updated.estimatedBudget) },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await requireProjectRole(id, [ProjectRole.PROJECT_MANAGER]);

    await prisma.project.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
