"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flag,
  FolderKanban,
  IndianRupee,
} from "lucide-react";
import { useProject } from "@/components/project-context";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";

interface DashboardData {
  kpis: {
    totalProjects: number;
    activeProjects: number;
    completedProjects: number;
    overdueProjects: number;
    totalTasks: number;
    completedTasks: number;
    pendingTasks: number;
    overdueTasks: number;
    overallProgress: number;
    budgetUtilization: number;
    totalBudget: number;
    totalSpent: number;
    currency: string;
  };
  charts: {
    taskStatusDistribution: Array<{ status: string; count: number }>;
    sdlcPhaseCompletion: Array<{ name: string; completion: number }>;
    projectProgressOverview: Array<{ name: string; progress: number }>;
    teamWorkloadDistribution: Array<{
      name: string;
      estimatedHours: number;
      actualHours: number;
    }>;
    expenditureComparison: Array<{
      category: string;
      planned: number;
      actual: number;
    }>;
  };
  lists: {
    upcomingDeadlines: Array<{
      id: string;
      title: string;
      dueDate: string;
      priority: string;
    }>;
    upcomingMilestones: Array<{
      id: string;
      name: string;
      targetDate: string;
      status: string;
    }>;
    highPriorityRisks: Array<{
      id: string;
      code: string;
      title: string;
      riskScore: number;
      severity: string;
    }>;
    recentActivity: Array<{
      id: string;
      action: string;
      details: string | null;
      createdAt: string;
      user: { name: string } | null;
    }>;
  };
}

const PIE_COLORS = ["#94a3b8", "#6366f1", "#3b82f6", "#f59e0b", "#10b981"];

export default function DashboardOverviewPage() {
  const { selectedProjectId } = useProject();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const url = selectedProjectId
      ? `/api/dashboard?projectId=${selectedProjectId}`
      : "/api/dashboard";
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, [selectedProjectId]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Unable to load dashboard metrics.
      </Card>
    );
  }

  const { kpis, charts, lists } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Project Overview
          </h1>
          <p className="text-xs text-muted-foreground">
            Real-time metrics calculated from PostgreSQL project, SDLC, WBS,
            risk, and budget records.
          </p>
        </div>
      </div>

      {/* Top KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-1">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Projects
            </CardTitle>
            <FolderKanban className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{kpis.totalProjects}</div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {kpis.activeProjects} active • {kpis.completedProjects} done •{" "}
              {kpis.overdueProjects} overdue
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-1">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Tasks
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {kpis.completedTasks}/{kpis.totalTasks}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {kpis.pendingTasks} pending • {kpis.overdueTasks} overdue
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-1">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Overall Progress
            </CardTitle>
            <Activity className="h-4 w-4 text-indigo-500" />
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="text-2xl font-bold">{kpis.overallProgress}%</div>
            <Progress value={kpis.overallProgress} className="h-1.5" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-1">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Budget Utilisation
            </CardTitle>
            <IndianRupee className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{kpis.budgetUtilization}%</div>
            <p className="text-[11px] text-muted-foreground mt-1 truncate">
              {formatCurrency(kpis.totalSpent, kpis.currency)} /{" "}
              {formatCurrency(kpis.totalBudget, kpis.currency)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Task Status Distribution</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.taskStatusDistribution}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={3}
                >
                  {charts.taskStatusDistribution.map((_, idx) => (
                    <Cell
                      key={idx}
                      fill={PIE_COLORS[idx % PIE_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">SDLC Phase Completion (%)</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.sdlcPhaseCompletion}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="name" fontSize={10} />
                <YAxis domain={[0, 100]} fontSize={11} />
                <Tooltip />
                <Bar
                  dataKey="completion"
                  fill="#4f46e5"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Project Progress Overview</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.projectProgressOverview}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="name" fontSize={10} />
                <YAxis domain={[0, 100]} fontSize={11} />
                <Tooltip />
                <Bar dataKey="progress" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Team Workload (Hours)</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.teamWorkloadDistribution}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="name" fontSize={10} />
                <YAxis fontSize={11} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: "10px" }} />
                <Bar
                  dataKey="estimatedHours"
                  name="Est."
                  fill="#6366f1"
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="actualHours"
                  name="Actual"
                  fill="#f59e0b"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              Planned vs. Actual Expenditure
            </CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.expenditureComparison}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="category" fontSize={10} />
                <YAxis fontSize={10} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: "10px" }} />
                <Bar
                  dataKey="planned"
                  name="Planned"
                  fill="#94a3b8"
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="actual"
                  name="Actual"
                  fill="#4f46e5"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Lists Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-primary" />
              Upcoming Deadlines
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {lists.upcomingDeadlines.length === 0 ? (
              <p className="text-muted-foreground">No upcoming deadlines.</p>
            ) : (
              lists.upcomingDeadlines.map((t) => (
                <Link
                  key={t.id}
                  href="/tasks"
                  className="flex justify-between items-center border-b border-border pb-1.5 last:border-0 hover:text-primary"
                >
                  <span className="truncate pr-2">{t.title}</span>
                  <span className="text-[11px] text-muted-foreground shrink-0">
                    {formatDate(t.dueDate)}
                  </span>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs flex items-center gap-1.5">
              <Flag className="h-3.5 w-3.5 text-primary" />
              Upcoming Milestones
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {lists.upcomingMilestones.length === 0 ? (
              <p className="text-muted-foreground">No upcoming milestones.</p>
            ) : (
              lists.upcomingMilestones.map((m) => (
                <Link
                  key={m.id}
                  href="/milestones"
                  className="flex justify-between items-center border-b border-border pb-1.5 last:border-0 hover:text-primary"
                >
                  <span className="truncate pr-2">{m.name}</span>
                  <span className="text-[11px] text-muted-foreground shrink-0">
                    {formatDate(m.targetDate)}
                  </span>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 text-destructive" />
              High-Priority Risks
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {lists.highPriorityRisks.length === 0 ? (
              <p className="text-muted-foreground">No high/critical risks.</p>
            ) : (
              lists.highPriorityRisks.map((r) => (
                <Link
                  key={r.id}
                  href="/risks"
                  className="flex justify-between items-center border-b border-border pb-1.5 last:border-0"
                >
                  <span className="truncate pr-2">
                    {r.code}: {r.title}
                  </span>
                  <Badge variant="destructive" className="text-[10px]">
                    {r.riskScore}
                  </Badge>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-primary" />
              Recent Activity
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {lists.recentActivity.length === 0 ? (
              <p className="text-muted-foreground">No recent activity.</p>
            ) : (
              lists.recentActivity.slice(0, 5).map((a) => (
                <div
                  key={a.id}
                  className="border-b border-border pb-1.5 last:border-0"
                >
                  <div className="truncate font-medium">
                    {a.details ?? a.action}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {a.user?.name ?? "System"} • {formatDate(a.createdAt)}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
