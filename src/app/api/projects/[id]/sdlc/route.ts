import { NextResponse } from "next/server";
import {
  ApprovalStatus,
  NotificationType,
  PhaseStatus,
  ProjectRole,
  TaskStatus,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireProjectRole } from "@/lib/rbac";
import { createNotification, logActivity } from "@/lib/activity";
import { SDLC_TEMPLATES } from "@/lib/sdlc";
import { recalculateProjectProgress } from "@/lib/progress";

const createPhaseSchema = z.object({
  name: z.string().min(2),
  description: z.string().optional(),
  iterationNumber: z.coerce.number().int().min(1).default(1),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  deliverables: z.string().optional(),
  approvalGateRequired: z.boolean().default(false),
});

const updatePhaseSchema = z.object({
  phaseId: z.string().min(1),
  name: z.string().min(2).optional(),
  description: z.string().nullable().optional(),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
  deliverables: z.string().nullable().optional(),
  status: z.nativeEnum(PhaseStatus).optional(),
  approvalStatus: z.nativeEnum(ApprovalStatus).optional(),
  approvalGateRequired: z.boolean().optional(),
  assignedMemberIds: z.array(z.string()).optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await requireProjectRole(id);

    const project = await prisma.project.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        methodology: true,
        members: {
          include: {
            user: { select: { id: true, name: true, jobTitle: true } },
          },
        },
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const phases = await prisma.sDLCPhase.findMany({
      where: {
        projectId: id,
        methodologyKey: project.methodology.key,
      },
      orderBy: { orderIndex: "asc" },
      include: {
        dependencies: {
          include: {
            predecessor: {
              select: {
                id: true,
                name: true,
                status: true,
                approvalStatus: true,
                approvalGateRequired: true,
              },
            },
          },
        },
        wbsNodes: {
          select: {
            id: true,
            wbsCode: true,
            title: true,
            completionPercentage: true,
          },
        },
        tasks: {
          select: {
            id: true,
            title: true,
            status: true,
            priority: true,
            completionPercentage: true,
            assignee: { select: { id: true, name: true } },
          },
        },
      },
    });

    return NextResponse.json({ project, phases });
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
    const parsed = createPhaseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid phase input" },
        { status: 400 }
      );
    }

    const project = await prisma.project.findUnique({
      where: { id },
      include: { methodology: { select: { key: true } } },
    });
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const lastPhase = await prisma.sDLCPhase.findFirst({
      where: { projectId: id, methodologyKey: project.methodology.key },
      orderBy: { orderIndex: "desc" },
    });

    const phase = await prisma.$transaction(async (tx) => {
      const created = await tx.sDLCPhase.create({
        data: {
          projectId: id,
          methodologyKey: project.methodology.key,
          name: parsed.data.name.trim(),
          description: parsed.data.description?.trim() || null,
          orderIndex: (lastPhase?.orderIndex ?? 0) + 1,
          iterationNumber: parsed.data.iterationNumber,
          startDate: parsed.data.startDate ? new Date(parsed.data.startDate) : null,
          endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
          deliverables: parsed.data.deliverables?.trim() || null,
          approvalGateRequired: parsed.data.approvalGateRequired,
        },
      });

      await logActivity(tx, {
        projectId: id,
        userId: user.id,
        action: "SDLC_PHASE_CREATED",
        entityType: "SDLCPhase",
        entityId: created.id,
        details: `Added SDLC phase "${created.name}"`,
      });

      return created;
    });

    return NextResponse.json({ phase }, { status: 201 });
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
    const parsed = updatePhaseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid phase update" },
        { status: 400 }
      );
    }

    const existing = await prisma.sDLCPhase.findFirst({
      where: { id: parsed.data.phaseId, projectId: id },
      include: {
        dependencies: {
          include: { predecessor: true },
        },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "SDLC phase not found" }, { status: 404 });
    }

    // Enforce Waterfall approval gates: prevent starting a phase if required predecessors aren't approved
    if (
      parsed.data.status === PhaseStatus.IN_PROGRESS ||
      parsed.data.status === PhaseStatus.COMPLETED
    ) {
      const unapprovedPreds = existing.dependencies
        .map((d) => d.predecessor)
        .filter(
          (pred) =>
            pred.approvalGateRequired &&
            pred.approvalStatus !== ApprovalStatus.APPROVED
        );

      if (unapprovedPreds.length > 0) {
        return NextResponse.json(
          {
            error: `Approval gate blocked: Predecessor phase "${unapprovedPreds[0].name}" must be approved first.`,
          },
          { status: 400 }
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const p = await tx.sDLCPhase.update({
        where: { id: existing.id },
        data: {
          name: parsed.data.name ?? undefined,
          description: parsed.data.description,
          startDate:
            parsed.data.startDate !== undefined
              ? parsed.data.startDate
                ? new Date(parsed.data.startDate)
                : null
              : undefined,
          endDate:
            parsed.data.endDate !== undefined
              ? parsed.data.endDate
                ? new Date(parsed.data.endDate)
                : null
              : undefined,
          deliverables: parsed.data.deliverables,
          status: parsed.data.status,
          completionPercentage:
            parsed.data.status === PhaseStatus.COMPLETED
              ? 100
              : parsed.data.status === PhaseStatus.NOT_STARTED
                ? 0
                : undefined,
          approvalStatus: parsed.data.approvalStatus,
          approvalGateRequired: parsed.data.approvalGateRequired,
          assignedMemberIds: parsed.data.assignedMemberIds,
        },
      });

      if (parsed.data.status === PhaseStatus.COMPLETED) {
        await tx.task.updateMany({
          where: { sdlcPhaseId: existing.id, status: { not: TaskStatus.COMPLETED } },
          data: { status: TaskStatus.COMPLETED, completionPercentage: 100 },
        });
        await recalculateProjectProgress(tx, id);
      }

      if (parsed.data.approvalStatus === ApprovalStatus.APPROVED) {
        const members = await tx.projectMember.findMany({
          where: { projectId: id },
          select: { userId: true },
        });
        for (const m of members) {
          if (m.userId !== user.id) {
            await createNotification(tx, {
              userId: m.userId,
              projectId: id,
              title: "SDLC Phase Approved",
              message: `Phase "${p.name}" has been approved by ${user.name ?? "Project Manager"}.`,
              type: NotificationType.PHASE_APPROVED,
              link: "/sdlc",
            });
          }
        }
      }

      await logActivity(tx, {
        projectId: id,
        userId: user.id,
        action:
          parsed.data.approvalStatus === ApprovalStatus.APPROVED
            ? "SDLC_PHASE_APPROVED"
            : "SDLC_PHASE_UPDATED",
        entityType: "SDLCPhase",
        entityId: p.id,
        details: `Updated SDLC phase "${p.name}" (${p.status}, Gate: ${p.approvalStatus})`,
      });

      return p;
    });

    return NextResponse.json({ phase: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

const switchMethodologySchema = z.object({
  methodologyKey: z.enum([
    "WATERFALL",
    "AGILE",
    "SPIRAL",
    "V_MODEL",
    "ITERATIVE",
  ]),
});

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { user } = await requireProjectRole(id, [ProjectRole.PROJECT_MANAGER]);

    const body = await req.json();
    const parsed = switchMethodologySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid SDLC methodology selected" },
        { status: 400 }
      );
    }

    const template = SDLC_TEMPLATES[parsed.data.methodologyKey];
    const project = await prisma.project.findUnique({
      where: { id },
      select: { id: true, startDate: true, expectedEndDate: true },
    });
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      const methodology = await tx.sDLCMethodology.upsert({
        where: { key: template.key },
        update: {
          name: template.name,
          description: template.description,
          isIterative: template.isIterative,
        },
        create: {
          key: template.key,
          name: template.name,
          description: template.description,
          isIterative: template.isIterative,
        },
      });

      await tx.project.update({
        where: { id },
        data: { methodologyId: methodology.id },
      });

      // Preserve existing phases for all methodologies; only generate if none exist for target methodology
      const existingCount = await tx.sDLCPhase.count({
        where: { projectId: id, methodologyKey: template.key },
      });

      if (existingCount === 0) {
        const totalDays = Math.max(
          7,
          Math.ceil(
            (project.expectedEndDate.getTime() - project.startDate.getTime()) /
              (1000 * 60 * 60 * 24)
          )
        );
        const phaseSpan = Math.max(
          1,
          Math.floor(totalDays / template.phases.length)
        );

        let prevPhaseId: string | null = null;
        for (let i = 0; i < template.phases.length; i++) {
          const pt = template.phases[i];
          const pStart = new Date(
            project.startDate.getTime() + i * phaseSpan * 24 * 60 * 60 * 1000
          );
          const pEnd =
            i === template.phases.length - 1
              ? project.expectedEndDate
              : new Date(
                  project.startDate.getTime() +
                    (i + 1) * phaseSpan * 24 * 60 * 60 * 1000
                );

          const created = await tx.sDLCPhase.create({
            data: {
              projectId: id,
              methodologyKey: template.key,
              name: pt.name,
              description: pt.description,
              orderIndex: pt.orderIndex,
              iterationNumber: pt.iterationNumber,
              deliverables: pt.deliverables,
              approvalGateRequired: pt.approvalGateRequired,
              startDate: pStart,
              endDate: pEnd,
            },
          });

          if (prevPhaseId && !template.isIterative) {
            await tx.phaseDependency.create({
              data: { phaseId: created.id, predecessorId: prevPhaseId },
            });
          }
          prevPhaseId = created.id;
        }
      }

      await recalculateProjectProgress(tx, id);
      await logActivity(tx, {
        projectId: id,
        userId: user.id,
        action: "SDLC_METHODOLOGY_CHANGED",
        entityType: "Project",
        entityId: id,
        details: `Switched SDLC methodology to ${template.name}`,
      });
    });

    return NextResponse.json({ success: true, methodology: template.name });
  } catch (error) {
    return handleApiError(error);
  }
}
