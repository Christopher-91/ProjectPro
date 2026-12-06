"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  Archive,
  FolderKanban,
  LayoutGrid,
  List,
  Loader2,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useProject } from "@/components/project-context";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface ProjectItem {
  id: string;
  name: string;
  description: string;
  startDate: string;
  expectedEndDate: string;
  estimatedBudget: number;
  currency: string;
  priority: string;
  status: string;
  progress: number;
  isArchived: boolean;
  userRole: string;
  methodology: { id: string; key: string; name: string };
  manager: { id: string; name: string };
  _count: { tasks: number; members: number; milestones: number; risks: number };
}

const projectFormSchema = z.object({
  name: z.string().min(3, "Project name must be at least 3 characters"),
  description: z.string().min(5, "Description is required"),
  objectives: z.string().optional(),
  scope: z.string().optional(),
  startDate: z.string().min(1, "Start date is required"),
  expectedEndDate: z.string().min(1, "Expected completion date is required"),
  estimatedBudget: z.coerce.number().min(0, "Budget must be positive"),
  currency: z.string().default("INR"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  status: z.enum([
    "NOT_STARTED",
    "IN_PROGRESS",
    "ON_HOLD",
    "COMPLETED",
    "CANCELLED",
  ]),
  methodologyKey: z.enum([
    "WATERFALL",
    "AGILE",
    "SPIRAL",
    "V_MODEL",
    "ITERATIVE",
  ]),
});

type ProjectFormValues = z.infer<typeof projectFormSchema>;

const STATUS_BADGE: Record<
  string,
  "default" | "success" | "warning" | "destructive" | "secondary" | "info"
> = {
  NOT_STARTED: "secondary",
  IN_PROGRESS: "info",
  ON_HOLD: "warning",
  COMPLETED: "success",
  CANCELLED: "destructive",
};

export default function ProjectsPage() {
  const { refreshProjects, setSelectedProjectId } = useProject();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState<"updated" | "name" | "progress">("updated");
  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<ProjectFormValues>({
    resolver: zodResolver(projectFormSchema) as never,
    defaultValues: {
      currency: "INR",
      priority: "MEDIUM",
      status: "IN_PROGRESS",
      methodologyKey: "WATERFALL",
      estimatedBudget: 500000,
      startDate: new Date().toISOString().split("T")[0],
      expectedEndDate: new Date(Date.now() + 90 * 86400000)
        .toISOString()
        .split("T")[0],
    },
  });

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/projects");
      if (res.ok) {
        const data = await res.json();
        setProjects(data.projects ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const filtered = useMemo(() => {
    return projects
      .filter((p) => {
        const matchesSearch =
          p.name.toLowerCase().includes(search.toLowerCase()) ||
          p.description.toLowerCase().includes(search.toLowerCase());
        const matchesStatus =
          statusFilter === "ALL" || p.status === statusFilter;
        return matchesSearch && matchesStatus;
      })
      .sort((a, b) => {
        if (sortBy === "name") return a.name.localeCompare(b.name);
        if (sortBy === "progress") return b.progress - a.progress;
        return 0;
      });
  }, [projects, search, statusFilter, sortBy]);

  const onCreate = async (values: ProjectFormValues) => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Failed to create project");
        return;
      }
      toast.success("Project and SDLC phases created");
      setCreateOpen(false);
      reset();
      await loadProjects();
      await refreshProjects();
      if (json.project?.id) setSelectedProjectId(json.project.id);
    } catch {
      toast.error("Error creating project");
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchive = async (id: string) => {
    const res = await fetch(`/api/projects/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isArchived: true }),
    });
    if (res.ok) {
      toast.success("Project archived");
      await loadProjects();
      await refreshProjects();
    } else {
      const d = await res.json();
      toast.error(d.error ?? "Failed to archive");
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const res = await fetch(`/api/projects/${deleteId}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Project deleted");
      setDeleteId(null);
      await loadProjects();
      await refreshProjects();
    } else {
      const d = await res.json();
      toast.error(d.error ?? "Failed to delete project");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Projects</h1>
          <p className="text-xs text-muted-foreground">
            Manage IT projects, SDLC methodologies, budgets, and timelines.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)} size="sm">
          <Plus className="mr-1.5 h-4 w-4" />
          New Project
        </Button>
      </div>

      {/* Filters & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative w-64">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects..."
              className="pl-8 h-8 text-xs"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40 h-8 text-xs">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              <SelectItem value="NOT_STARTED">Not Started</SelectItem>
              <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
              <SelectItem value="ON_HOLD">On Hold</SelectItem>
              <SelectItem value="COMPLETED">Completed</SelectItem>
              <SelectItem value="CANCELLED">Cancelled</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={sortBy}
            onValueChange={(v) => setSortBy(v as "updated" | "name" | "progress")}
          >
            <SelectTrigger className="w-36 h-8 text-xs">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="updated">Recent</SelectItem>
              <SelectItem value="name">Name (A-Z)</SelectItem>
              <SelectItem value="progress">Progress</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center rounded-md border border-border bg-card p-0.5">
          <Button
            variant={viewMode === "grid" ? "secondary" : "ghost"}
            size="sm"
            className="h-7 px-2.5"
            onClick={() => setViewMode("grid")}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant={viewMode === "table" ? "secondary" : "ghost"}
            size="sm"
            className="h-7 px-2.5"
            onClick={() => setViewMode("table")}
          >
            <List className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-48 w-full" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card className="p-10 text-center">
          <FolderKanban className="mx-auto h-8 w-8 text-muted-foreground mb-2" />
          <p className="text-sm font-medium">No projects found</p>
          <p className="text-xs text-muted-foreground mt-1 mb-4">
            Create your first IT project and select an SDLC methodology to begin.
          </p>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Create Project
          </Button>
        </Card>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((p) => (
            <Card key={p.id} className="flex flex-col justify-between">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/projects/${p.id}`}
                    onClick={() => setSelectedProjectId(p.id)}
                    className="hover:underline"
                  >
                    <CardTitle className="text-sm font-semibold">
                      {p.name}
                    </CardTitle>
                  </Link>
                  <Badge variant={STATUS_BADGE[p.status] ?? "secondary"}>
                    {p.status.replace("_", " ")}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                  {p.description}
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="info">{p.methodology.name}</Badge>
                  <Badge variant="outline">{p.priority}</Badge>
                  <Badge variant="secondary">
                    {formatCurrency(p.estimatedBudget, p.currency)}
                  </Badge>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-muted-foreground">Progress</span>
                    <span className="font-medium">
                      {Math.round(p.progress)}%
                    </span>
                  </div>
                  <Progress value={p.progress} />
                </div>

                <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border">
                  <span>
                    {p._count.tasks} tasks • {p._count.members} members
                  </span>
                  <span>Due {formatDate(p.expectedEndDate)}</span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 h-7 text-xs"
                    asChild
                  >
                    <Link
                      href={`/projects/${p.id}`}
                      onClick={() => setSelectedProjectId(p.id)}
                    >
                      Open Overview
                    </Link>
                  </Button>
                  {p.userRole === "PROJECT_MANAGER" && (
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        title="Archive project"
                        onClick={() => handleArchive(p.id)}
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive"
                        title="Delete project"
                        onClick={() => setDeleteId(p.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="p-3 font-medium">Project</th>
                  <th className="p-3 font-medium">Methodology</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium">Priority</th>
                  <th className="p-3 font-medium">Budget</th>
                  <th className="p-3 font-medium">Progress</th>
                  <th className="p-3 font-medium">Target Date</th>
                  <th className="p-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id} className="border-b border-border last:border-0">
                    <td className="p-3 font-medium">
                      <Link
                        href={`/projects/${p.id}`}
                        onClick={() => setSelectedProjectId(p.id)}
                        className="hover:underline text-primary"
                      >
                        {p.name}
                      </Link>
                    </td>
                    <td className="p-3">{p.methodology.name}</td>
                    <td className="p-3">
                      <Badge variant={STATUS_BADGE[p.status] ?? "secondary"}>
                        {p.status.replace("_", " ")}
                      </Badge>
                    </td>
                    <td className="p-3">{p.priority}</td>
                    <td className="p-3">
                      {formatCurrency(p.estimatedBudget, p.currency)}
                    </td>
                    <td className="p-3 w-32">
                      <div className="flex items-center gap-2">
                        <Progress value={p.progress} className="h-1.5" />
                        <span>{Math.round(p.progress)}%</span>
                      </div>
                    </td>
                    <td className="p-3">{formatDate(p.expectedEndDate)}</td>
                    <td className="p-3 text-right">
                      {p.userRole === "PROJECT_MANAGER" && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive"
                          onClick={() => setDeleteId(p.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create Project Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Create New IT Project</DialogTitle>
            <DialogDescription>
              Selecting an SDLC methodology automatically generates lifecycle
              phases and a baseline WBS structure.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit(onCreate)} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <Label>Project Name</Label>
                <Input
                  placeholder="E.g., Cloud ERP Migration"
                  {...register("name")}
                />
                {errors.name && (
                  <p className="text-xs text-destructive">{errors.name.message}</p>
                )}
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label>Description</Label>
                <Textarea
                  placeholder="Brief overview of the project..."
                  {...register("description")}
                />
                {errors.description && (
                  <p className="text-xs text-destructive">
                    {errors.description.message}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <Label>SDLC Methodology</Label>
                <Select
                  value={watch("methodologyKey")}
                  onValueChange={(v) =>
                    setValue(
                      "methodologyKey",
                      v as ProjectFormValues["methodologyKey"]
                    )
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="WATERFALL">Waterfall Model</SelectItem>
                    <SelectItem value="AGILE">Agile Model</SelectItem>
                    <SelectItem value="SPIRAL">Spiral Model</SelectItem>
                    <SelectItem value="V_MODEL">V-Model</SelectItem>
                    <SelectItem value="ITERATIVE">Iterative Model</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label>Priority</Label>
                <Select
                  value={watch("priority")}
                  onValueChange={(v) =>
                    setValue("priority", v as ProjectFormValues["priority"])
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="LOW">Low</SelectItem>
                    <SelectItem value="MEDIUM">Medium</SelectItem>
                    <SelectItem value="HIGH">High</SelectItem>
                    <SelectItem value="CRITICAL">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label>Start Date</Label>
                <Input type="date" {...register("startDate")} />
              </div>

              <div className="space-y-1">
                <Label>Expected Completion Date</Label>
                <Input type="date" {...register("expectedEndDate")} />
              </div>

              <div className="space-y-1">
                <Label>Estimated Budget</Label>
                <Input type="number" step="0.01" {...register("estimatedBudget")} />
              </div>

              <div className="space-y-1">
                <Label>Currency</Label>
                <Select
                  value={watch("currency")}
                  onValueChange={(v) => setValue("currency", v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="INR">INR (₹)</SelectItem>
                    <SelectItem value="USD">USD ($)</SelectItem>
                    <SelectItem value="EUR">EUR (€)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label>Project Objectives</Label>
                <Textarea
                  placeholder="Measurable business and technical objectives..."
                  {...register("objectives")}
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <Label>Project Scope</Label>
                <Textarea
                  placeholder="In-scope deliverables and boundaries..."
                  {...register("scope")}
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Create Project
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog
        open={Boolean(deleteId)}
        onOpenChange={(open) => !open && setDeleteId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Project?</AlertDialogTitle>
            <AlertDialogDescription>
              This action permanently deletes the project and all associated SDLC
              phases, WBS nodes, tasks, risks, and budget records.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>
              Delete Project
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
