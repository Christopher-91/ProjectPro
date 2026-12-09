import { NextResponse } from "next/server";
import { Priority, ProjectRole, ProjectStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireSession } from "@/lib/rbac";
import { SDLC_TEMPLATES } from "@/lib/sdlc";
import { logActivity } from "@/lib/activity";

const createProjectSchema = z.object({
  name: z.string().min(3, "Project name must be at least 3 characters"),
  description: z.string().min(5, "Description is required"),
  objectives: z.string().optional(),
  scope: z.string().optional(),
  startDate: z.string(),
  expectedEndDate: z.string(),
  estimatedBudget: z.coerce.number().min(0).default(0),
  currency: z.string().min(3).max(5).default("INR"),
  priority: z.nativeEnum(Priority).default(Priority.MEDIUM),
  status: z.nativeEnum(ProjectStatus).default(ProjectStatus.NOT_STARTED),
  methodologyKey: z.enum([
    "WATERFALL",
    "AGILE",
    "SPIRAL",
    "V_MODEL",
    "ITERATIVE",
  ]),
});

export async function GET(req: Request) {
  try {
    const user = await requireSession();
    const { searchParams } = new URL(req.url);
    const includeArchived = searchParams.get("archived") === "true";

    const projects = await prisma.project.findMany({
      where: {
        isArchived: includeArchived ? undefined : false,
        OR: [
          { managerId: user.id },
          { members: { some: { userId: user.id } } },
        ],
      },
      include: {
        methodology: true,
        manager: { select: { id: true, name: true, email: true } },
        members: {
          where: { userId: user.id },
          select: { role: true },
        },
        _count: {
          select: { tasks: true, members: true, milestones: true, risks: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    const formatted = projects.map((p) => ({
      ...p,
      estimatedBudget: Number(p.estimatedBudget),
      userRole:
        p.managerId === user.id
          ? ProjectRole.PROJECT_MANAGER
          : p.members[0]?.role ?? ProjectRole.VIEWER,
    }));

    return NextResponse.json({ projects: formatted });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireSession();
    const body = await req.json();
    const parsed = createProjectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid project data" },
        { status: 400 }
      );
    }

    const template = SDLC_TEMPLATES[parsed.data.methodologyKey];
    if (!template) {
      return NextResponse.json(
        { error: "Invalid SDLC methodology" },
        { status: 400 }
      );
    }

    const startDate = new Date(parsed.data.startDate);
    const expectedEndDate = new Date(parsed.data.expectedEndDate);
    if (expectedEndDate < startDate) {
      return NextResponse.json(
        { error: "Expected completion date must be after start date" },
        { status: 400 }
      );
    }

    const project = await prisma.$transaction(async (tx) => {
      const methodology = await tx.sDLCMethodology.upsert({
        where: { key: template.key },
        update: {},
        create: {
          key: template.key,
          name: template.name,
          description: template.description,
          isIterative: template.isIterative,
        },
      });

      const created = await tx.project.create({
        data: {
          name: parsed.data.name.trim(),
          description: parsed.data.description.trim(),
          objectives: parsed.data.objectives?.trim() || null,
          scope: parsed.data.scope?.trim() || null,
          startDate,
          expectedEndDate,
          estimatedBudget: parsed.data.estimatedBudget,
          currency: parsed.data.currency,
          priority: parsed.data.priority,
          status: parsed.data.status,
          methodologyId: methodology.id,
          managerId: user.id,
        },
        include: { methodology: true },
      });

      await tx.projectMember.create({
        data: {
          projectId: created.id,
          userId: user.id,
          role: ProjectRole.PROJECT_MANAGER,
          responsibilities: "Project Manager & Lead",
          allocatedHoursPerWeek: 40,
        },
      });

      // Auto-generate SDLC phases based on selected methodology
      const totalDays = Math.max(
        7,
        Math.ceil(
          (expectedEndDate.getTime() - startDate.getTime()) /
            (1000 * 60 * 60 * 24)
        )
      );
      const phaseSpan = Math.max(1, Math.floor(totalDays / template.phases.length));

      let prevPhaseId: string | null = null;
      const createdPhases = [];
      for (let i = 0; i < template.phases.length; i++) {
        const pt = template.phases[i];
        const pStart = new Date(
          startDate.getTime() + i * phaseSpan * 24 * 60 * 60 * 1000
        );
        const pEnd =
          i === template.phases.length - 1
            ? expectedEndDate
            : new Date(
                startDate.getTime() + (i + 1) * phaseSpan * 24 * 60 * 60 * 1000
              );

        const phase = await tx.sDLCPhase.create({
          data: {
            projectId: created.id,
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
        createdPhases.push(phase);

        if (prevPhaseId && !template.isIterative) {
          await tx.phaseDependency.create({
            data: { phaseId: phase.id, predecessorId: prevPhaseId },
          });
        }
        prevPhaseId = phase.id;
      }

      // Create Level 1 Root WBS Node (1.0 Project Name)
      const rootWbs = await tx.wBSNode.create({
        data: {
          projectId: created.id,
          wbsCode: "1.0",
          title: created.name,
          description: "Root project deliverable (100% Scope Baseline)",
          level: 1,
          sortOrder: 1,
          ownerId: user.id,
        },
      });

      // Create Level 2 WBS Nodes aligned with SDLC phases
      for (let i = 0; i < createdPhases.length; i++) {
        const ph = createdPhases[i];
        await tx.wBSNode.create({
          data: {
            projectId: created.id,
            parentId: rootWbs.id,
            sdlcPhaseId: ph.id,
            wbsCode: `1.${i + 1}`,
            title: ph.name,
            description: ph.description,
            level: 2,
            sortOrder: i + 1,
            ownerId: user.id,
          },
        });
      }

      await logActivity(tx, {
        projectId: created.id,
        userId: user.id,
        action: "PROJECT_CREATED",
        entityType: "Project",
        entityId: created.id,
        details: `Created project "${created.name}" using ${template.name}`,
      });

      return created;
    });

    return NextResponse.json(
      {
        project: {
          ...project,
          estimatedBudget: Number(project.estimatedBudget),
          userRole: ProjectRole.PROJECT_MANAGER,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
