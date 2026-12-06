import { NextResponse } from "next/server";
import { MilestoneStatus, ProjectRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireProjectRole } from "@/lib/rbac";
import { logActivity } from "@/lib/activity";

const milestoneSchema = z.object({
  name: z.string().min(2),
  description: z.string().optional(),
  targetDate: z.string(),
  sdlcPhaseId: z.string().nullable().optional(),
  ownerId: z.string().nullable().optional(),
  status: z.nativeEnum(MilestoneStatus).default(MilestoneStatus.UPCOMING),
  deliverables: z.string().optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await requireProjectRole(id);

    const [milestones, phases, members] = await Promise.all([
      prisma.milestone.findMany({
        where: { projectId: id },
        orderBy: { targetDate: "asc" },
        include: {
          sdlcPhase: { select: { id: true, name: true } },
          owner: { select: { id: true, name: true } },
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
      milestones,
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
    const parsed = milestoneSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid milestone" },
        { status: 400 }
      );
    }

    const milestone = await prisma.$transaction(async (tx) => {
      const m = await tx.milestone.create({
        data: {
          projectId: id,
          name: parsed.data.name.trim(),
          description: parsed.data.description?.trim() || null,
          targetDate: new Date(parsed.data.targetDate),
          sdlcPhaseId: parsed.data.sdlcPhaseId || null,
          ownerId: parsed.data.ownerId || null,
          status: parsed.data.status,
          deliverables: parsed.data.deliverables?.trim() || null,
        },
      });
      await logActivity(tx, {
        projectId: id,
        userId: user.id,
        action: "MILESTONE_CREATED",
        entityType: "Milestone",
        entityId: m.id,
        details: `Created milestone "${m.name}"`,
      });
      return m;
    });

    return NextResponse.json({ milestone }, { status: 201 });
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
    const { milestoneId, status } = body as {
      milestoneId: string;
      status: MilestoneStatus;
    };

    const milestone = await prisma.$transaction(async (tx) => {
      const m = await tx.milestone.update({
        where: { id: milestoneId },
        data: { status },
      });
      await logActivity(tx, {
        projectId: id,
        userId: user.id,
        action:
          status === MilestoneStatus.COMPLETED
            ? "MILESTONE_COMPLETED"
            : "MILESTONE_UPDATED",
        entityType: "Milestone",
        entityId: m.id,
        details: `Updated milestone "${m.name}" to ${status}`,
      });
      return m;
    });

    return NextResponse.json({ milestone });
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
    const milestoneId = searchParams.get("milestoneId");
    if (!milestoneId) {
      return NextResponse.json(
        { error: "milestoneId is required" },
        { status: 400 }
      );
    }
    await prisma.milestone.delete({ where: { id: milestoneId } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
