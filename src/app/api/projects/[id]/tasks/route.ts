import { NextResponse } from "next/server";
import {
  NotificationType,
  Priority,
  ProjectRole,
  TaskStatus,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireProjectRole } from "@/lib/rbac";
import { recalculateProjectProgress } from "@/lib/progress";
import { createNotification, logActivity } from "@/lib/activity";

const createTaskSchema = z.object({
  title: z.string().min(2, "Task title is required"),
  description: z.string().optional(),
  sdlcPhaseId: z.string().nullable().optional(),
  wbsNodeId: z.string().nullable().optional(),
  assigneeId: z.string().nullable().optional(),
  priority: z.nativeEnum(Priority).default(Priority.MEDIUM),
  status: z.nativeEnum(TaskStatus).default(TaskStatus.TODO),
  startDate: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  estimatedHours: z.coerce.number().min(0).default(8),
  actualHours: z.coerce.number().min(0).default(0),
  completionPercentage: z.coerce.number().min(0).max(100).default(0),
  predecessorIds: z.array(z.string()).default([]),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await requireProjectRole(id);

    const [tasks, phases, wbsNodes, members] = await Promise.all([
      prisma.task.findMany({
        where: { projectId: id },
        orderBy: [{ createdAt: "desc" }],
        include: {
          assignee: { select: { id: true, name: true, email: true } },
          sdlcPhase: { select: { id: true, name: true } },
          wbsNode: { select: { id: true, wbsCode: true, title: true } },
          dependencies: {
            include: {
              predecessor: { select: { id: true, title: true, status: true } },
            },
          },
          comments: {
            orderBy: { createdAt: "desc" },
            include: { user: { select: { id: true, name: true } } },
          },
        },
      }),
      prisma.sDLCPhase.findMany({
        where: { projectId: id },
        orderBy: { orderIndex: "asc" },
        select: { id: true, name: true },
      }),
      prisma.wBSNode.findMany({
        where: { projectId: id },
        orderBy: { wbsCode: "asc" },
        select: { id: true, wbsCode: true, title: true },
      }),
      prisma.projectMember.findMany({
        where: { projectId: id },
        include: { user: { select: { id: true, name: true } } },
      }),
    ]);

    return NextResponse.json({
      tasks,
      phases,
      wbsNodes,
      members: members.map((m) => m.user),
    });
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
    const parsed = createTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid task data" },
        { status: 400 }
      );
    }

    const task = await prisma.$transaction(async (tx) => {
      const completion =
        parsed.data.status === TaskStatus.COMPLETED
          ? 100
          : parsed.data.completionPercentage;

      const created = await tx.task.create({
        data: {
          projectId: id,
          title: parsed.data.title.trim(),
          description: parsed.data.description?.trim() || null,
          sdlcPhaseId: parsed.data.sdlcPhaseId || null,
          wbsNodeId: parsed.data.wbsNodeId || null,
          assigneeId: parsed.data.assigneeId || null,
          priority: parsed.data.priority,
          status: parsed.data.status,
          startDate: parsed.data.startDate
            ? new Date(parsed.data.startDate)
            : null,
          dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate) : null,
          estimatedHours: parsed.data.estimatedHours,
          actualHours: parsed.data.actualHours,
          completionPercentage: completion,
        },
      });

      for (const predId of parsed.data.predecessorIds) {
        if (predId !== created.id) {
          await tx.taskDependency.create({
            data: { taskId: created.id, predecessorId: predId },
          });
        }
      }

      if (created.assigneeId && created.assigneeId !== user.id) {
        await createNotification(tx, {
          userId: created.assigneeId,
          projectId: id,
          title: "New Task Assigned",
          message: `You have been assigned task "${created.title}".`,
          type: NotificationType.TASK_ASSIGNED,
          link: "/tasks",
        });
      }

      await recalculateProjectProgress(tx, id);
      await logActivity(tx, {
        projectId: id,
        userId: user.id,
        action: "TASK_CREATED",
        entityType: "Task",
        entityId: created.id,
        details: `Created task "${created.title}"`,
      });

      return created;
    });

    return NextResponse.json({ task }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
