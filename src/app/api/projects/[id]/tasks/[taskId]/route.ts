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

const updateTaskSchema = z.object({
  title: z.string().min(2).optional(),
  description: z.string().nullable().optional(),
  sdlcPhaseId: z.string().nullable().optional(),
  wbsNodeId: z.string().nullable().optional(),
  assigneeId: z.string().nullable().optional(),
  priority: z.nativeEnum(Priority).optional(),
  status: z.nativeEnum(TaskStatus).optional(),
  startDate: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  estimatedHours: z.coerce.number().min(0).optional(),
  actualHours: z.coerce.number().min(0).optional(),
  completionPercentage: z.coerce.number().min(0).max(100).optional(),
  predecessorIds: z.array(z.string()).optional(),
});

async function wouldCreateTaskCycle(
  projectId: string,
  taskId: string,
  predecessorIds: string[]
): Promise<boolean> {
  if (predecessorIds.includes(taskId)) return true;
  const deps = await prisma.taskDependency.findMany({
    where: { task: { projectId } },
    select: { taskId: true, predecessorId: true },
  });

  const predMap = new Map<string, string[]>();
  for (const d of deps) {
    if (d.taskId === taskId) continue;
    const list = predMap.get(d.taskId) ?? [];
    list.push(d.predecessorId);
    predMap.set(d.taskId, list);
  }
  predMap.set(taskId, predecessorIds);

  // DFS from each predecessor to see if taskId is reachable
  const stack = [...predecessorIds];
  const visited = new Set<string>();
  while (stack.length > 0) {
    const curr = stack.pop()!;
    if (curr === taskId) return true;
    if (visited.has(curr)) continue;
    visited.add(curr);
    for (const next of predMap.get(curr) ?? []) {
      stack.push(next);
    }
  }
  return false;
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; taskId: string }> }
) {
  try {
    const { id, taskId } = await context.params;
    const { user, role } = await requireProjectRole(id, [
      ProjectRole.PROJECT_MANAGER,
      ProjectRole.TEAM_MEMBER,
    ]);

    const body = await req.json();
    const parsed = updateTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid task update" },
        { status: 400 }
      );
    }

    const existing = await prisma.task.findFirst({
      where: { id: taskId, projectId: id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    // Team members can update status, actualHours, completionPercentage; PM can update everything
    if (role === ProjectRole.TEAM_MEMBER) {
      if (
        parsed.data.title !== undefined ||
        parsed.data.assigneeId !== undefined ||
        parsed.data.predecessorIds !== undefined
      ) {
        return NextResponse.json(
          { error: "Forbidden: Only Project Managers can reassign or restructure tasks" },
          { status: 403 }
        );
      }
    }

    if (parsed.data.predecessorIds) {
      const cycle = await wouldCreateTaskCycle(
        id,
        taskId,
        parsed.data.predecessorIds
      );
      if (cycle) {
        return NextResponse.json(
          { error: "Circular task dependency detected." },
          { status: 400 }
        );
      }
    }

    let nextCompletion = parsed.data.completionPercentage;
    if (parsed.data.status === TaskStatus.COMPLETED) {
      nextCompletion = 100;
    } else if (
      parsed.data.status &&
      existing.status === TaskStatus.COMPLETED &&
      nextCompletion === undefined
    ) {
      nextCompletion = 50;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const t = await tx.task.update({
        where: { id: taskId },
        data: {
          title: parsed.data.title?.trim(),
          description: parsed.data.description,
          sdlcPhaseId: parsed.data.sdlcPhaseId,
          wbsNodeId: parsed.data.wbsNodeId,
          assigneeId: parsed.data.assigneeId,
          priority: parsed.data.priority,
          status: parsed.data.status,
          startDate:
            parsed.data.startDate !== undefined
              ? parsed.data.startDate
                ? new Date(parsed.data.startDate)
                : null
              : undefined,
          dueDate:
            parsed.data.dueDate !== undefined
              ? parsed.data.dueDate
                ? new Date(parsed.data.dueDate)
                : null
              : undefined,
          estimatedHours: parsed.data.estimatedHours,
          actualHours: parsed.data.actualHours,
          completionPercentage: nextCompletion,
        },
      });

      if (parsed.data.predecessorIds) {
        await tx.taskDependency.deleteMany({ where: { taskId } });
        for (const predId of parsed.data.predecessorIds) {
          await tx.taskDependency.create({
            data: { taskId, predecessorId: predId },
          });
        }
      }

      if (
        parsed.data.assigneeId &&
        parsed.data.assigneeId !== existing.assigneeId &&
        parsed.data.assigneeId !== user.id
      ) {
        await createNotification(tx, {
          userId: parsed.data.assigneeId,
          projectId: id,
          title: "Task Assigned",
          message: `You were assigned to "${t.title}".`,
          type: NotificationType.TASK_ASSIGNED,
          link: "/tasks",
        });
      }

      await recalculateProjectProgress(tx, id);
      await logActivity(tx, {
        projectId: id,
        userId: user.id,
        action:
          parsed.data.status && parsed.data.status !== existing.status
            ? "TASK_STATUS_CHANGED"
            : "TASK_UPDATED",
        entityType: "Task",
        entityId: t.id,
        details: `Updated task "${t.title}" (${t.status}, ${Math.round(
          t.completionPercentage
        )}%)`,
      });

      return t;
    });

    return NextResponse.json({ task: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string; taskId: string }> }
) {
  try {
    const { id, taskId } = await context.params;
    const { user } = await requireProjectRole(id, [ProjectRole.PROJECT_MANAGER]);

    const existing = await prisma.task.findFirst({
      where: { id: taskId, projectId: id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      await tx.task.delete({ where: { id: taskId } });
      await recalculateProjectProgress(tx, id);
      await logActivity(tx, {
        projectId: id,
        userId: user.id,
        action: "TASK_DELETED",
        entityType: "Task",
        entityId: taskId,
        details: `Deleted task "${existing.title}"`,
      });
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
