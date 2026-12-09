import { NextResponse } from "next/server";
import { ProjectRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireProjectRole } from "@/lib/rbac";
import { computePERTandCPM } from "@/lib/pert";
import { logActivity } from "@/lib/activity";

const createPertSchema = z.object({
  code: z.string().min(1).max(10),
  name: z.string().min(2),
  description: z.string().optional(),
  optimisticTime: z.coerce.number().min(0),
  mostLikelyTime: z.coerce.number().min(0),
  pessimisticTime: z.coerce.number().min(0),
  predecessorIds: z.array(z.string()).default([]),
});

async function recalculateAndPersistPERT(projectId: string) {
  const activities = await prisma.pERTActivity.findMany({
    where: { projectId },
    include: { dependencies: true },
    orderBy: { code: "asc" },
  });

  const result = computePERTandCPM(
    activities.map((a) => ({
      id: a.id,
      code: a.code,
      name: a.name,
      optimisticTime: a.optimisticTime,
      mostLikelyTime: a.mostLikelyTime,
      pessimisticTime: a.pessimisticTime,
      predecessorIds: a.dependencies.map((d) => d.predecessorId),
    }))
  );

  await prisma.$transaction(
    result.activities.map((c) =>
      prisma.pERTActivity.update({
        where: { id: c.id },
        data: {
          expectedTime: c.expectedTime,
          variance: c.variance,
          earliestStart: c.earliestStart,
          earliestFinish: c.earliestFinish,
          latestStart: c.latestStart,
          latestFinish: c.latestFinish,
          totalFloat: c.totalFloat,
          isCritical: c.isCritical,
        },
      })
    )
  );

  return result;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await requireProjectRole(id);

    const [project, activities] = await Promise.all([
      prisma.project.findUnique({
        where: { id },
        select: { pertDurationOverride: true },
      }),
      prisma.pERTActivity.findMany({
        where: { projectId: id },
        include: {
          dependencies: {
            include: { predecessor: { select: { id: true, code: true } } },
          },
        },
        orderBy: { code: "asc" },
      }),
    ]);

    const summary = computePERTandCPM(
      activities.map((a) => ({
        id: a.id,
        code: a.code,
        name: a.name,
        optimisticTime: a.optimisticTime,
        mostLikelyTime: a.mostLikelyTime,
        pessimisticTime: a.pessimisticTime,
        predecessorIds: a.dependencies.map((d) => d.predecessorId),
      }))
    );

    return NextResponse.json({
      activities,
      criticalPathCodes: summary.criticalPathCodes,
      projectDuration: project?.pertDurationOverride ?? summary.projectDuration,
      calculatedDuration: summary.projectDuration,
      isOverridden: project?.pertDurationOverride !== null && project?.pertDurationOverride !== undefined,
      projectVariance: summary.projectVariance,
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
    const parsed = createPertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid PERT input" },
        { status: 400 }
      );
    }

    const normalizedCode = parsed.data.code.toUpperCase().trim();

    const existing = await prisma.pERTActivity.findMany({
      where: { projectId: id },
      include: { dependencies: true },
    });

    if (existing.some((a) => a.code.toUpperCase() === normalizedCode)) {
      return NextResponse.json(
        {
          error: `Activity code "${normalizedCode}" already exists in this project. Please choose a unique code.`,
        },
        { status: 409 }
      );
    }

    // Validate with new activity before persisting
    const tempId = "__NEW__";
    computePERTandCPM([
      ...existing.map((a) => ({
        id: a.id,
        code: a.code,
        name: a.name,
        optimisticTime: a.optimisticTime,
        mostLikelyTime: a.mostLikelyTime,
        pessimisticTime: a.pessimisticTime,
        predecessorIds: a.dependencies.map((d) => d.predecessorId),
      })),
      {
        id: tempId,
        code: parsed.data.code.toUpperCase().trim(),
        name: parsed.data.name.trim(),
        optimisticTime: parsed.data.optimisticTime,
        mostLikelyTime: parsed.data.mostLikelyTime,
        pessimisticTime: parsed.data.pessimisticTime,
        predecessorIds: parsed.data.predecessorIds,
      },
    ]);

    const created = await prisma.$transaction(async (tx) => {
      const act = await tx.pERTActivity.create({
        data: {
          projectId: id,
          code: parsed.data.code.toUpperCase().trim(),
          name: parsed.data.name.trim(),
          description: parsed.data.description?.trim() || null,
          optimisticTime: parsed.data.optimisticTime,
          mostLikelyTime: parsed.data.mostLikelyTime,
          pessimisticTime: parsed.data.pessimisticTime,
        },
      });

      for (const predId of parsed.data.predecessorIds) {
        await tx.pERTDependency.create({
          data: { activityId: act.id, predecessorId: predId },
        });
      }

      await logActivity(tx, {
        projectId: id,
        userId: user.id,
        action: "PERT_ACTIVITY_CREATED",
        entityType: "PERTActivity",
        entityId: act.id,
        details: `Added PERT activity ${act.code}: ${act.name}`,
      });

      return act;
    });

    const summary = await recalculateAndPersistPERT(id);
    return NextResponse.json({ activity: created, summary }, { status: 201 });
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

    // Case 0: Override or reset Expected Project Duration
    if (body.projectDuration !== undefined) {
      const val =
        body.projectDuration === null
          ? null
          : Math.max(0, Number(body.projectDuration));
      await prisma.project.update({
        where: { id },
        data: { pertDurationOverride: val },
      });
      await logActivity(prisma, {
        projectId: id,
        userId: user.id,
        action: "PERT_DURATION_UPDATED",
        entityType: "Project",
        entityId: id,
        details:
          val === null
            ? "Reset Expected Project Duration to CPM calculated value"
            : `Set Expected Project Duration to ${val} days`,
      });
      return NextResponse.json({ success: true, projectDuration: val });
    }

    // Case 1: Edit an existing PERT activity's O/M/P estimates or name
    if (body.activityId) {
      const { activityId, name, optimisticTime, mostLikelyTime, pessimisticTime } =
        body as {
          activityId: string;
          name?: string;
          optimisticTime: number;
          mostLikelyTime: number;
          pessimisticTime: number;
        };

      const existing = await prisma.pERTActivity.findMany({
        where: { projectId: id },
        include: { dependencies: true },
      });

      computePERTandCPM(
        existing.map((a) =>
          a.id === activityId
            ? {
                id: a.id,
                code: a.code,
                name: name?.trim() || a.name,
                optimisticTime: Number(optimisticTime),
                mostLikelyTime: Number(mostLikelyTime),
                pessimisticTime: Number(pessimisticTime),
                predecessorIds: a.dependencies.map((d) => d.predecessorId),
              }
            : {
                id: a.id,
                code: a.code,
                name: a.name,
                optimisticTime: a.optimisticTime,
                mostLikelyTime: a.mostLikelyTime,
                pessimisticTime: a.pessimisticTime,
                predecessorIds: a.dependencies.map((d) => d.predecessorId),
              }
        )
      );

      await prisma.pERTActivity.update({
        where: { id: activityId },
        data: {
          name: name?.trim() || undefined,
          optimisticTime: Number(optimisticTime),
          mostLikelyTime: Number(mostLikelyTime),
          pessimisticTime: Number(pessimisticTime),
        },
      });

      await logActivity(prisma, {
        projectId: id,
        userId: user.id,
        action: "PERT_ACTIVITY_UPDATED",
        entityType: "PERTActivity",
        entityId: activityId,
        details: `Updated PERT estimates (O=${optimisticTime}, M=${mostLikelyTime}, P=${pessimisticTime})`,
      });

      const summary = await recalculateAndPersistPERT(id);
      return NextResponse.json({ success: true, summary });
    }

    // Case 2: Connect or disconnect dependency edges
    const { sourceId, targetId, action = "connect" } = body as {
      sourceId: string;
      targetId: string;
      action?: "connect" | "disconnect";
    };

    if (!sourceId || !targetId || sourceId === targetId) {
      return NextResponse.json(
        { error: "Valid distinct source and target activities are required" },
        { status: 400 }
      );
    }

    const existing = await prisma.pERTActivity.findMany({
      where: { projectId: id },
      include: { dependencies: true },
    });

    if (action === "connect") {
      // Validate cycle detection before persisting
      computePERTandCPM(
        existing.map((a) => ({
          id: a.id,
          code: a.code,
          name: a.name,
          optimisticTime: a.optimisticTime,
          mostLikelyTime: a.mostLikelyTime,
          pessimisticTime: a.pessimisticTime,
          predecessorIds:
            a.id === targetId
              ? Array.from(
                  new Set([
                    ...a.dependencies.map((d) => d.predecessorId),
                    sourceId,
                  ])
                )
              : a.dependencies.map((d) => d.predecessorId),
        }))
      );

      await prisma.pERTDependency.upsert({
        where: {
          activityId_predecessorId: {
            activityId: targetId,
            predecessorId: sourceId,
          },
        },
        update: {},
        create: {
          activityId: targetId,
          predecessorId: sourceId,
        },
      });
    } else {
      await prisma.pERTDependency.deleteMany({
        where: { activityId: targetId, predecessorId: sourceId },
      });
    }

    await logActivity(prisma, {
      projectId: id,
      userId: user.id,
      action:
        action === "connect"
          ? "PERT_DEPENDENCY_ADDED"
          : "PERT_DEPENDENCY_REMOVED",
      entityType: "PERTDependency",
      entityId: targetId,
      details: `${action === "connect" ? "Linked" : "Unlinked"} PERT dependency`,
    });

    const summary = await recalculateAndPersistPERT(id);
    return NextResponse.json({ success: true, summary });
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
    const activityId = searchParams.get("activityId");

    if (!activityId) {
      return NextResponse.json(
        { error: "activityId is required" },
        { status: 400 }
      );
    }

    await prisma.pERTActivity.delete({ where: { id: activityId } });
    const summary = await recalculateAndPersistPERT(id);
    return NextResponse.json({ success: true, summary });
  } catch (error) {
    return handleApiError(error);
  }
}
