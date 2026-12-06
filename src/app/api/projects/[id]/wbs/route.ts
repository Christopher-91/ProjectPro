import { NextResponse } from "next/server";
import { ProjectRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireProjectRole } from "@/lib/rbac";
import { recalculateWBSNumbers, wouldCreateWBSCycle } from "@/lib/wbs";
import { recalculateProjectProgress } from "@/lib/progress";
import { logActivity } from "@/lib/activity";

const createNodeSchema = z.object({
  parentId: z.string().nullable().optional(),
  sdlcPhaseId: z.string().nullable().optional(),
  ownerId: z.string().nullable().optional(),
  title: z.string().min(2, "Title must be at least 2 characters"),
  description: z.string().optional(),
  estimatedHours: z.coerce.number().min(0).default(0),
  estimatedCost: z.coerce.number().min(0).default(0),
  deadline: z.string().nullable().optional(),
});

const updateNodeSchema = z.object({
  nodeId: z.string().min(1),
  parentId: z.string().nullable().optional(),
  sdlcPhaseId: z.string().nullable().optional(),
  ownerId: z.string().nullable().optional(),
  title: z.string().min(2).optional(),
  description: z.string().nullable().optional(),
  estimatedHours: z.coerce.number().min(0).optional(),
  estimatedCost: z.coerce.number().min(0).optional(),
  deadline: z.string().nullable().optional(),
  completionPercentage: z.coerce.number().min(0).max(100).optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await requireProjectRole(id);

    const [nodes, phases, members] = await Promise.all([
      prisma.wBSNode.findMany({
        where: { projectId: id },
        orderBy: [{ level: "asc" }, { sortOrder: "asc" }],
        include: {
          owner: { select: { id: true, name: true } },
          sdlcPhase: { select: { id: true, name: true } },
          _count: { select: { tasks: true, children: true } },
        },
      }),
      prisma.sDLCPhase.findMany({
        where: { projectId: id },
        orderBy: { orderIndex: "asc" },
        select: { id: true, name: true },
      }),
      prisma.projectMember.findMany({
        where: { projectId: id },
        include: { user: { select: { id: true, name: true } } },
      }),
    ]);

    return NextResponse.json({
      nodes: nodes.map((n) => ({
        ...n,
        estimatedCost: Number(n.estimatedCost),
      })),
      phases,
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
    const parsed = createNodeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid WBS node" },
        { status: 400 }
      );
    }

    const node = await prisma.$transaction(async (tx) => {
      const siblingCount = await tx.wBSNode.count({
        where: { projectId: id, parentId: parsed.data.parentId ?? null },
      });

      const created = await tx.wBSNode.create({
        data: {
          projectId: id,
          parentId: parsed.data.parentId ?? null,
          sdlcPhaseId: parsed.data.sdlcPhaseId ?? null,
          ownerId: parsed.data.ownerId ?? null,
          wbsCode: "TEMP",
          title: parsed.data.title.trim(),
          description: parsed.data.description?.trim() || null,
          estimatedHours: parsed.data.estimatedHours,
          estimatedCost: parsed.data.estimatedCost,
          deadline: parsed.data.deadline ? new Date(parsed.data.deadline) : null,
          sortOrder: siblingCount + 1,
        },
      });

      await recalculateWBSNumbers(tx, id);
      await recalculateProjectProgress(tx, id);
      await logActivity(tx, {
        projectId: id,
        userId: user.id,
        action: "WBS_NODE_CREATED",
        entityType: "WBSNode",
        entityId: created.id,
        details: `Added WBS node "${created.title}"`,
      });

      return tx.wBSNode.findUnique({ where: { id: created.id } });
    });

    return NextResponse.json(
      { node: node ? { ...node, estimatedCost: Number(node.estimatedCost) } : null },
      { status: 201 }
    );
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
    const parsed = updateNodeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid WBS update" },
        { status: 400 }
      );
    }

    if (parsed.data.parentId !== undefined) {
      const hasCycle = await wouldCreateWBSCycle(
        prisma,
        id,
        parsed.data.nodeId,
        parsed.data.parentId
      );
      if (hasCycle) {
        return NextResponse.json(
          { error: "Circular parent-child relationship is not allowed in WBS." },
          { status: 400 }
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const n = await tx.wBSNode.update({
        where: { id: parsed.data.nodeId },
        data: {
          parentId: parsed.data.parentId,
          sdlcPhaseId: parsed.data.sdlcPhaseId,
          ownerId: parsed.data.ownerId,
          title: parsed.data.title?.trim(),
          description: parsed.data.description,
          estimatedHours: parsed.data.estimatedHours,
          estimatedCost: parsed.data.estimatedCost,
          deadline:
            parsed.data.deadline !== undefined
              ? parsed.data.deadline
                ? new Date(parsed.data.deadline)
                : null
              : undefined,
          completionPercentage: parsed.data.completionPercentage,
        },
      });

      await recalculateWBSNumbers(tx, id);
      await recalculateProjectProgress(tx, id);
      await logActivity(tx, {
        projectId: id,
        userId: user.id,
        action: "WBS_NODE_UPDATED",
        entityType: "WBSNode",
        entityId: n.id,
        details: `Updated WBS node "${n.title}"`,
      });
      return n;
    });

    return NextResponse.json({
      node: { ...updated, estimatedCost: Number(updated.estimatedCost) },
    });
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
    const { user } = await requireProjectRole(id, [ProjectRole.PROJECT_MANAGER]);
    const { searchParams } = new URL(req.url);
    const nodeId = searchParams.get("nodeId");

    if (!nodeId) {
      return NextResponse.json({ error: "nodeId is required" }, { status: 400 });
    }

    const target = await prisma.wBSNode.findFirst({
      where: { id: nodeId, projectId: id },
    });
    if (!target) {
      return NextResponse.json({ error: "WBS node not found" }, { status: 404 });
    }
    if (!target.parentId && target.level === 1) {
      return NextResponse.json(
        { error: "Cannot delete the root Level 1 project WBS node" },
        { status: 400 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.wBSNode.delete({ where: { id: nodeId } });
      await recalculateWBSNumbers(tx, id);
      await recalculateProjectProgress(tx, id);
      await logActivity(tx, {
        projectId: id,
        userId: user.id,
        action: "WBS_NODE_DELETED",
        entityType: "WBSNode",
        entityId: nodeId,
        details: `Deleted WBS node "${target.title}"`,
      });
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
