import { NextResponse } from "next/server";
import { NotificationType, ProjectRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireProjectRole } from "@/lib/rbac";
import { createNotification, logActivity } from "@/lib/activity";

const expenseSchema = z.object({
  category: z.string().min(2),
  description: z.string().min(2),
  estimatedAmount: z.coerce.number().min(0).default(0),
  amount: z.coerce.number().min(0),
  expenseDate: z.string().optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await requireProjectRole(id);

    const [project, expenses, wbsNodes] = await Promise.all([
      prisma.project.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          estimatedBudget: true,
          currency: true,
          managerId: true,
        },
      }),
      prisma.expense.findMany({
        where: { projectId: id },
        orderBy: { expenseDate: "desc" },
        include: { recordedBy: { select: { id: true, name: true } } },
      }),
      prisma.wBSNode.findMany({
        where: { projectId: id, children: { none: {} } },
        select: { estimatedCost: true },
      }),
    ]);

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const totalBudget = Number(project.estimatedBudget);
    const actualExpenditure = expenses.reduce(
      (sum, e) => sum + Number(e.amount),
      0
    );
    const estimatedExpenseTotal = expenses.reduce(
      (sum, e) => sum + Number(e.estimatedAmount),
      0
    );
    const wbsEstimatedCost = wbsNodes.reduce(
      (sum, n) => sum + Number(n.estimatedCost),
      0
    );
    const remainingBudget = totalBudget - actualExpenditure;
    const costVariance = estimatedExpenseTotal - actualExpenditure;
    const utilizationPct =
      totalBudget > 0 ? Math.round((actualExpenditure / totalBudget) * 10000) / 100 : 0;

    return NextResponse.json({
      summary: {
        totalBudget,
        actualExpenditure,
        estimatedExpenseTotal,
        wbsEstimatedCost,
        remainingBudget,
        costVariance,
        utilizationPct,
        currency: project.currency,
        isOverBudget: actualExpenditure > totalBudget,
      },
      expenses: expenses.map((e) => ({
        ...e,
        amount: Number(e.amount),
        estimatedAmount: Number(e.estimatedAmount),
      })),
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
    const parsed = expenseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid expense data" },
        { status: 400 }
      );
    }

    const expense = await prisma.$transaction(async (tx) => {
      const created = await tx.expense.create({
        data: {
          projectId: id,
          recordedById: user.id,
          category: parsed.data.category.trim(),
          description: parsed.data.description.trim(),
          estimatedAmount: parsed.data.estimatedAmount,
          amount: parsed.data.amount,
          expenseDate: parsed.data.expenseDate
            ? new Date(parsed.data.expenseDate)
            : new Date(),
        },
      });

      const [proj, allExp] = await Promise.all([
        tx.project.findUnique({
          where: { id },
          select: { estimatedBudget: true, managerId: true, name: true },
        }),
        tx.expense.findMany({
          where: { projectId: id },
          select: { amount: true },
        }),
      ]);

      const totalActual = allExp.reduce((s, e) => s + Number(e.amount), 0);
      if (proj && totalActual > Number(proj.estimatedBudget)) {
        await createNotification(tx, {
          userId: proj.managerId,
          projectId: id,
          title: "Budget Overrun Alert",
          message: `Actual expenditure (${totalActual}) exceeded allocated budget for "${proj.name}".`,
          type: NotificationType.BUDGET_OVERRUN,
          link: "/budget",
        });
      }

      await logActivity(tx, {
        projectId: id,
        userId: user.id,
        action: "EXPENSE_RECORDED",
        entityType: "Expense",
        entityId: created.id,
        details: `Recorded ${parsed.data.category} expense: ${parsed.data.amount}`,
      });

      return created;
    });

    return NextResponse.json(
      {
        expense: {
          ...expense,
          amount: Number(expense.amount),
          estimatedAmount: Number(expense.estimatedAmount),
        },
      },
      { status: 201 }
    );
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
    const expenseId = searchParams.get("expenseId");
    if (!expenseId) {
      return NextResponse.json(
        { error: "expenseId is required" },
        { status: 400 }
      );
    }
    await prisma.expense.delete({ where: { id: expenseId } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
