import { PhaseStatus, Prisma, TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type PrismaClientLike = Prisma.TransactionClient | typeof prisma;

export interface ProgressItem {
  completionPercentage: number;
  estimatedHours: number;
}

/**
 * Effort-weighted completion calculation with equal-weight fallback
 * when estimatedHours sum to 0.
 */
export function calculateEffortWeightedProgress(items: ProgressItem[]): number {
  if (items.length === 0) return 0;
  const totalEffort = items.reduce(
    (sum, item) => sum + Math.max(0, item.estimatedHours || 0),
    0
  );
  if (totalEffort > 0) {
    const weightedSum = items.reduce(
      (sum, item) =>
        sum +
        Math.min(100, Math.max(0, item.completionPercentage)) *
          Math.max(0, item.estimatedHours || 0),
      0
    );
    return Math.round((weightedSum / totalEffort) * 100) / 100;
  }
  const equalSum = items.reduce(
    (sum, item) => sum + Math.min(100, Math.max(0, item.completionPercentage)),
    0
  );
  return Math.round((equalSum / items.length) * 100) / 100;
}

/**
 * Recalculates WBS node progress (bottom-up without double counting),
 * SDLC phase progress, and overall Project progress from Tasks.
 */
export async function recalculateProjectProgress(
  db: PrismaClientLike,
  projectId: string
) {
  const [tasks, wbsNodes, phases] = await Promise.all([
    db.task.findMany({
      where: { projectId },
      select: {
        id: true,
        wbsNodeId: true,
        sdlcPhaseId: true,
        status: true,
        estimatedHours: true,
        completionPercentage: true,
      },
    }),
    db.wBSNode.findMany({
      where: { projectId },
      select: {
        id: true,
        parentId: true,
        level: true,
        estimatedHours: true,
        completionPercentage: true,
      },
      orderBy: { level: "desc" },
    }),
    db.sDLCPhase.findMany({
      where: { projectId },
      select: { id: true, status: true },
    }),
  ]);

  const normalizedTasks = tasks.map((t) => ({
    ...t,
    completionPercentage:
      t.status === TaskStatus.COMPLETED ? 100 : t.completionPercentage,
  }));

  // 1. Update WBS Nodes bottom-up (deepest level first)
  const childrenByParent = new Map<string, typeof wbsNodes>();
  for (const node of wbsNodes) {
    if (node.parentId) {
      const list = childrenByParent.get(node.parentId) ?? [];
      list.push(node);
      childrenByParent.set(node.parentId, list);
    }
  }

  const nodeProgressMap = new Map<
    string,
    { completionPercentage: number; estimatedHours: number }
  >();

  for (const node of wbsNodes) {
    const children = childrenByParent.get(node.id) ?? [];
    let progress = node.completionPercentage;
    let effort = node.estimatedHours;

    if (children.length > 0) {
      const childItems = children.map(
        (c) =>
          nodeProgressMap.get(c.id) ?? {
            completionPercentage: c.completionPercentage,
            estimatedHours: c.estimatedHours,
          }
      );
      progress = calculateEffortWeightedProgress(childItems);
      effort = childItems.reduce((s, c) => s + (c.estimatedHours || 0), 0);
    } else {
      const nodeTasks = normalizedTasks.filter((t) => t.wbsNodeId === node.id);
      if (nodeTasks.length > 0) {
        progress = calculateEffortWeightedProgress(nodeTasks);
        effort = nodeTasks.reduce((s, t) => s + (t.estimatedHours || 0), 0);
      }
    }

    nodeProgressMap.set(node.id, {
      completionPercentage: progress,
      estimatedHours: effort,
    });

    await db.wBSNode.update({
      where: { id: node.id },
      data: { completionPercentage: progress },
    });
  }

  // 2. Update SDLC Phases from their associated tasks
  for (const phase of phases) {
    const phaseTasks = normalizedTasks.filter(
      (t) => t.sdlcPhaseId === phase.id
    );
    if (phaseTasks.length > 0) {
      const phaseProgress = calculateEffortWeightedProgress(phaseTasks);
      const nextStatus =
        phaseProgress >= 100
          ? PhaseStatus.COMPLETED
          : phaseProgress > 0 && phase.status === PhaseStatus.NOT_STARTED
            ? PhaseStatus.IN_PROGRESS
            : phase.status;

      await db.sDLCPhase.update({
        where: { id: phase.id },
        data: {
          completionPercentage: phaseProgress,
          status: nextStatus,
        },
      });
    }
  }

  // 3. Update overall Project progress from all project tasks (single source of truth)
  const projectProgress = calculateEffortWeightedProgress(normalizedTasks);
  await db.project.update({
    where: { id: projectId },
    data: { progress: projectProgress },
  });

  return projectProgress;
}
