import { NextResponse } from "next/server";
import { ProjectStatus, RiskSeverity, TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireSession } from "@/lib/rbac";

export async function GET(req: Request) {
  try {
    const user = await requireSession();
    const { searchParams } = new URL(req.url);
    const selectedProjectId = searchParams.get("projectId");

    const accessFilter = {
      isArchived: false,
      OR: [{ managerId: user.id }, { members: { some: { userId: user.id } } }],
    };

    const projects = await prisma.project.findMany({
      where: accessFilter,
      include: {
        methodology: { select: { key: true } },
        phases: { orderBy: { orderIndex: "asc" } },
        tasks: {
          include: { assignee: { select: { id: true, name: true } } },
        },
        milestones: { orderBy: { targetDate: "asc" } },
        risks: true,
        expenses: true,
      },
    });

    const now = new Date();
    const totalProjects = projects.length;
    const activeProjects = projects.filter(
      (p) => p.status === ProjectStatus.IN_PROGRESS
    ).length;
    const completedProjects = projects.filter(
      (p) => p.status === ProjectStatus.COMPLETED
    ).length;
    const overdueProjects = projects.filter(
      (p) =>
        p.status !== ProjectStatus.COMPLETED &&
        p.status !== ProjectStatus.CANCELLED &&
        new Date(p.expectedEndDate) < now
    ).length;

    const scopedProjects = selectedProjectId
      ? projects.filter((p) => p.id === selectedProjectId)
      : projects;

    const allTasks = scopedProjects.flatMap((p) => p.tasks);
    const totalTasks = allTasks.length;
    const completedTasks = allTasks.filter(
      (t) => t.status === TaskStatus.COMPLETED
    ).length;
    const pendingTasks = totalTasks - completedTasks;
    const overdueTasks = allTasks.filter(
      (t) =>
        t.dueDate &&
        new Date(t.dueDate) < now &&
        t.status !== TaskStatus.COMPLETED
    ).length;

    const overallProgress =
      scopedProjects.length > 0
        ? Math.round(
            scopedProjects.reduce((s, p) => s + p.progress, 0) /
              scopedProjects.length
          )
        : 0;

    // 1. Task status distribution
    const taskStatusDistribution = [
      {
        status: "Backlog",
        count: allTasks.filter((t) => t.status === TaskStatus.BACKLOG).length,
      },
      {
        status: "To Do",
        count: allTasks.filter((t) => t.status === TaskStatus.TODO).length,
      },
      {
        status: "In Progress",
        count: allTasks.filter((t) => t.status === TaskStatus.IN_PROGRESS).length,
      },
      {
        status: "Review",
        count: allTasks.filter((t) => t.status === TaskStatus.UNDER_REVIEW).length,
      },
      {
        status: "Completed",
        count: completedTasks,
      },
    ];

    // 2. SDLC phase completion (for active project or first project)
    const primaryProject = scopedProjects[0] ?? projects[0];
    const sdlcPhaseCompletion =
      primaryProject?.phases
        .filter((ph) => ph.methodologyKey === primaryProject.methodology.key)
        .map((ph) => ({
          name:
            ph.name.length > 16 ? `${ph.name.slice(0, 15)}…` : ph.name,
          completion: Math.round(ph.completionPercentage),
        })) ?? [];

    // 3. Project progress overview
    const projectProgressOverview = projects.map((p) => ({
      name: p.name.length > 18 ? `${p.name.slice(0, 17)}…` : p.name,
      progress: Math.round(p.progress),
    }));

    // 4. Team workload distribution
    const workloadMap = new Map<
      string,
      { name: string; estimatedHours: number; actualHours: number }
    >();
    for (const t of allTasks) {
      const name = t.assignee?.name?.split(" ")[0] ?? "Unassigned";
      const curr = workloadMap.get(name) ?? {
        name,
        estimatedHours: 0,
        actualHours: 0,
      };
      curr.estimatedHours += t.estimatedHours;
      curr.actualHours += t.actualHours;
      workloadMap.set(name, curr);
    }
    const teamWorkloadDistribution = Array.from(workloadMap.values());

    // 5. Planned vs Actual expenditure
    const allExpenses = scopedProjects.flatMap((p) => p.expenses);
    const expenseMap = new Map<
      string,
      { category: string; planned: number; actual: number }
    >();
    for (const e of allExpenses) {
      const curr = expenseMap.get(e.category) ?? {
        category: e.category,
        planned: 0,
        actual: 0,
      };
      curr.planned += Number(e.estimatedAmount);
      curr.actual += Number(e.amount);
      expenseMap.set(e.category, curr);
    }
    const expenditureComparison = Array.from(expenseMap.values());

    const totalBudget = scopedProjects.reduce(
      (s, p) => s + Number(p.estimatedBudget),
      0
    );
    const totalSpent = allExpenses.reduce((s, e) => s + Number(e.amount), 0);
    const budgetUtilization =
      totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0;

    const upcomingDeadlines = allTasks
      .filter((t) => t.dueDate && t.status !== TaskStatus.COMPLETED)
      .sort(
        (a, b) =>
          new Date(a.dueDate!).getTime() - new Date(b.dueDate!).getTime()
      )
      .slice(0, 6);

    const upcomingMilestones = scopedProjects
      .flatMap((p) => p.milestones)
      .filter((m) => m.status !== "COMPLETED")
      .sort(
        (a, b) =>
          new Date(a.targetDate).getTime() - new Date(b.targetDate).getTime()
      )
      .slice(0, 5);

    const highPriorityRisks = scopedProjects
      .flatMap((p) => p.risks)
      .filter(
        (r) =>
          r.severity === RiskSeverity.HIGH ||
          r.severity === RiskSeverity.CRITICAL
      )
      .sort((a, b) => b.riskScore - a.riskScore)
      .slice(0, 5);

    const recentActivity = await prisma.activityLog.findMany({
      where: {
        projectId: { in: projects.map((p) => p.id) },
      },
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { user: { select: { name: true } } },
    });

    return NextResponse.json({
      kpis: {
        totalProjects,
        activeProjects,
        completedProjects,
        overdueProjects,
        totalTasks,
        completedTasks,
        pendingTasks,
        overdueTasks,
        overallProgress,
        budgetUtilization,
        totalBudget,
        totalSpent,
        currency: primaryProject?.currency ?? "INR",
      },
      charts: {
        taskStatusDistribution,
        sdlcPhaseCompletion,
        projectProgressOverview,
        teamWorkloadDistribution,
        expenditureComparison,
      },
      lists: {
        upcomingDeadlines,
        upcomingMilestones,
        highPriorityRisks,
        recentActivity,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
