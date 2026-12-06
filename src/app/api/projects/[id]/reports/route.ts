import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireProjectRole } from "@/lib/rbac";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await requireProjectRole(id);

    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        methodology: true,
        manager: { select: { name: true, email: true } },
        phases: { orderBy: { orderIndex: "asc" } },
        wbsNodes: {
          orderBy: [{ level: "asc" }, { sortOrder: "asc" }],
          include: { owner: { select: { name: true } } },
        },
        tasks: {
          include: {
            assignee: { select: { name: true } },
            sdlcPhase: { select: { name: true } },
            wbsNode: { select: { wbsCode: true } },
          },
        },
        members: {
          include: {
            user: { select: { id: true, name: true, jobTitle: true } },
          },
        },
        risks: {
          orderBy: { riskScore: "desc" },
          include: { owner: { select: { name: true } } },
        },
        expenses: { orderBy: { expenseDate: "desc" } },
        milestones: { orderBy: { targetDate: "asc" } },
        pertActivities: { orderBy: { code: "asc" } },
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      project: {
        ...project,
        estimatedBudget: Number(project.estimatedBudget),
        wbsNodes: project.wbsNodes.map((w) => ({
          ...w,
          estimatedCost: Number(w.estimatedCost),
        })),
        expenses: project.expenses.map((e) => ({
          ...e,
          amount: Number(e.amount),
          estimatedAmount: Number(e.estimatedAmount),
        })),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
