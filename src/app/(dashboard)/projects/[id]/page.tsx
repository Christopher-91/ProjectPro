"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Calendar,
  Flag,
  GitBranch,
  Users,
} from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useProject } from "@/components/project-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

interface ProjectDetail {
  id: string;
  name: string;
  description: string;
  objectives?: string | null;
  scope?: string | null;
  startDate: string;
  expectedEndDate: string;
  estimatedBudget: number;
  currency: string;
  priority: string;
  status: string;
  progress: number;
  methodology: { name: string; key: string };
  manager: { name: string; email: string };
  members: Array<{
    id: string;
    role: string;
    user: { id: string; name: string; jobTitle: string | null };
  }>;
  phases: Array<{
    id: string;
    name: string;
    status: string;
    completionPercentage: number;
  }>;
  milestones: Array<{
    id: string;
    name: string;
    targetDate: string;
    status: string;
  }>;
  activityLogs: Array<{
    id: string;
    action: string;
    details: string | null;
    createdAt: string;
    user: { name: string } | null;
  }>;
  _count: { tasks: number; risks: number; expenses: number; wbsNodes: number };
}

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { setSelectedProjectId } = useProject();
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (id) setSelectedProjectId(id);
    fetch(`/api/projects/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setProject(d?.project ?? null))
      .finally(() => setLoading(false));
  }, [id, setSelectedProjectId]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm font-medium">Project not found or access denied</p>
        <Button asChild size="sm" className="mt-4" variant="outline">
          <Link href="/projects">Back to Projects</Link>
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="h-7 w-7" asChild>
              <Link href="/projects">
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </Button>
            <h1 className="text-xl font-semibold tracking-tight">
              {project.name}
            </h1>
            <Badge variant="info">{project.methodology.name}</Badge>
            <Badge variant="outline">{project.status.replace("_", " ")}</Badge>
          </div>
          <p className="text-xs text-muted-foreground pl-9">
            {project.description}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/sdlc">
              <Activity className="mr-1.5 h-3.5 w-3.5" />
              SDLC Phases
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/wbs">
              <GitBranch className="mr-1.5 h-3.5 w-3.5" />
              WBS Tree
            </Link>
          </Button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground font-medium">
              Overall Progress
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="text-2xl font-bold">
              {Math.round(project.progress)}%
            </div>
            <Progress value={project.progress} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground font-medium">
              Timeline
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-xs">
            <div className="flex items-center gap-1.5 font-medium">
              <Calendar className="h-3.5 w-3.5 text-primary" />
              {formatDate(project.startDate)}
            </div>
            <div className="text-muted-foreground">
              Target: {formatDate(project.expectedEndDate)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground font-medium">
              Estimated Budget
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatCurrency(project.estimatedBudget, project.currency)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {project._count.expenses} expense records
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground font-medium">
              Work &amp; Team
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{project._count.tasks} Tasks</div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {project.members.length} members • {project._count.risks} risks
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Objectives & Scope */}
      {(project.objectives || project.scope) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Project Objectives</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground whitespace-pre-line">
              {project.objectives || "No objectives recorded."}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Project Scope</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground whitespace-pre-line">
              {project.scope || "No scope recorded."}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Milestones, Team, Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <Flag className="h-4 w-4 text-primary" />
              Milestones
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {project.milestones.length === 0 ? (
              <p className="text-xs text-muted-foreground">No milestones yet.</p>
            ) : (
              project.milestones.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between text-xs border-b border-border pb-2 last:border-0"
                >
                  <div>
                    <div className="font-medium">{m.name}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {formatDate(m.targetDate)}
                    </div>
                  </div>
                  <Badge variant="outline">{m.status}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <Users className="h-4 w-4 text-primary" />
              Team Members
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {project.members.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between text-xs border-b border-border pb-2 last:border-0"
              >
                <div>
                  <div className="font-medium">{m.user.name}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {m.user.jobTitle ?? "Team Member"}
                  </div>
                </div>
                <Badge variant="secondary">
                  {m.role.replace("_", " ")}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <Activity className="h-4 w-4 text-primary" />
              Recent Activity
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {project.activityLogs.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No recent activity recorded.
              </p>
            ) : (
              project.activityLogs.slice(0, 6).map((log) => (
                <div
                  key={log.id}
                  className="text-xs border-b border-border pb-2 last:border-0"
                >
                  <div className="font-medium">
                    {log.details ?? log.action}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {log.user?.name ?? "System"} • {formatDate(log.createdAt)}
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
