"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertCircle,
  MessageSquare,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useProject } from "@/components/project-context";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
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

interface TaskItem {
  id: string;
  title: string;
  description: string | null;
  priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  status: "BACKLOG" | "TODO" | "IN_PROGRESS" | "UNDER_REVIEW" | "COMPLETED";
  startDate: string | null;
  dueDate: string | null;
  estimatedHours: number;
  actualHours: number;
  completionPercentage: number;
  assignee: { id: string; name: string } | null;
  sdlcPhase: { id: string; name: string } | null;
  wbsNode: { id: string; wbsCode: string; title: string } | null;
  dependencies: Array<{
    predecessor: { id: string; title: string; status: string };
  }>;
  comments: Array<{
    id: string;
    content: string;
    createdAt: string;
    user: { id: string; name: string };
  }>;
}

export default function TasksPage() {
  const { selectedProjectId, selectedProject, refreshProjects } = useProject();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [phases, setPhases] = useState<Array<{ id: string; name: string }>>([]);
  const [wbsNodes, setWbsNodes] = useState<
    Array<{ id: string; wbsCode: string; title: string }>
  >([]);
  const [members, setMembers] = useState<Array<{ id: string; name: string }>>(
    []
  );
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");

  const [createOpen, setCreateOpen] = useState(false);
  const [activeTask, setActiveTask] = useState<TaskItem | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");

  // Create form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("MEDIUM");
  const [status, setStatus] = useState("TODO");
  const [sdlcPhaseId, setSdlcPhaseId] = useState("NONE");
  const [wbsNodeId, setWbsNodeId] = useState("NONE");
  const [assigneeId, setAssigneeId] = useState("NONE");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [estimatedHours, setEstimatedHours] = useState("8");

  const isPM = selectedProject?.userRole === "PROJECT_MANAGER";
  const canEditProgress =
    selectedProject?.userRole === "PROJECT_MANAGER" ||
    selectedProject?.userRole === "TEAM_MEMBER";

  const loadTasks = useCallback(async () => {
    if (!selectedProjectId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${selectedProjectId}/tasks`);
      if (res.ok) {
        const data = await res.json();
        setTasks(data.tasks ?? []);
        setPhases(data.phases ?? []);
        setWbsNodes(data.wbsNodes ?? []);
        setMembers(data.members ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      const matchSearch = t.title.toLowerCase().includes(search.toLowerCase());
      const matchStatus = statusFilter === "ALL" || t.status === statusFilter;
      const matchPriority =
        priorityFilter === "ALL" || t.priority === priorityFilter;
      return matchSearch && matchStatus && matchPriority;
    });
  }, [tasks, search, statusFilter, priorityFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !title.trim()) return;
    const res = await fetch(`/api/projects/${selectedProjectId}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        description,
        priority,
        status,
        sdlcPhaseId: sdlcPhaseId === "NONE" ? null : sdlcPhaseId,
        wbsNodeId: wbsNodeId === "NONE" ? null : wbsNodeId,
        assigneeId: assigneeId === "NONE" ? null : assigneeId,
        startDate: startDate || null,
        dueDate: dueDate || null,
        estimatedHours: Number(estimatedHours) || 8,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Failed to create task");
      return;
    }
    toast.success("Task created");
    setCreateOpen(false);
    setTitle("");
    setDescription("");
    await loadTasks();
    await refreshProjects();
  };

  const handleQuickUpdate = async (
    taskId: string,
    payload: Record<string, unknown>
  ) => {
    if (!selectedProjectId) return;
    const res = await fetch(
      `/api/projects/${selectedProjectId}/tasks/${taskId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Failed to update task");
      return;
    }
    toast.success("Task updated & progress recalculated");
    await loadTasks();
    await refreshProjects();
    if (activeTask?.id === taskId) {
      setActiveTask((prev) => (prev ? { ...prev, ...data.task } : null));
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !activeTask || !commentText.trim()) return;
    const res = await fetch(
      `/api/projects/${selectedProjectId}/tasks/${activeTask.id}/comments`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: commentText }),
      }
    );
    if (res.ok) {
      toast.success("Comment added");
      setCommentText("");
      await loadTasks();
      setActiveTask(null);
    }
  };

  const handleDelete = async () => {
    if (!selectedProjectId || !deleteId) return;
    const res = await fetch(
      `/api/projects/${selectedProjectId}/tasks/${deleteId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      toast.success("Task deleted");
      setDeleteId(null);
      await loadTasks();
      await refreshProjects();
    } else {
      const d = await res.json();
      toast.error(d.error ?? "Failed to delete task");
    }
  };

  if (!selectedProjectId) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Select a project to manage tasks.
      </Card>
    );
  }

  const now = new Date();

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Task Management
          </h1>
          <p className="text-xs text-muted-foreground">
            Track deliverables, dependencies, effort hours, and completion
            across WBS &amp; SDLC phases.
          </p>
        </div>
        {isPM && (
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            New Task
          </Button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-64">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks..."
            className="pl-8 h-8 text-xs"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40 h-8 text-xs">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Statuses</SelectItem>
            <SelectItem value="BACKLOG">Backlog</SelectItem>
            <SelectItem value="TODO">To Do</SelectItem>
            <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
            <SelectItem value="UNDER_REVIEW">Under Review</SelectItem>
            <SelectItem value="COMPLETED">Completed</SelectItem>
          </SelectContent>
        </Select>
        <Select value={priorityFilter} onValueChange={setPriorityFilter}>
          <SelectTrigger className="w-36 h-8 text-xs">
            <SelectValue placeholder="Priority" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Priorities</SelectItem>
            <SelectItem value="LOW">Low</SelectItem>
            <SelectItem value="MEDIUM">Medium</SelectItem>
            <SelectItem value="HIGH">High</SelectItem>
            <SelectItem value="CRITICAL">Critical</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="p-3 font-medium">Task</th>
                <th className="p-3 font-medium">WBS / Phase</th>
                <th className="p-3 font-medium">Assignee</th>
                <th className="p-3 font-medium">Priority</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium">Due Date</th>
                <th className="p-3 font-medium">Hours (Act/Est)</th>
                <th className="p-3 font-medium">Progress</th>
                <th className="p-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="p-6 text-center text-muted-foreground">
                    Loading tasks...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-6 text-center text-muted-foreground">
                    No tasks match your filters.
                  </td>
                </tr>
              ) : (
                filtered.map((t) => {
                  const isOverdue =
                    t.dueDate &&
                    new Date(t.dueDate) < now &&
                    t.status !== "COMPLETED";

                  return (
                    <tr
                      key={t.id}
                      className="border-b border-border last:border-0 hover:bg-muted/30"
                    >
                      <td className="p-3 font-medium">
                        <button
                          onClick={() => setActiveTask(t)}
                          className="text-left hover:underline font-medium cursor-pointer"
                        >
                          {t.title}
                        </button>
                        {isOverdue && (
                          <span className="ml-2 inline-flex items-center gap-0.5 text-[10px] text-destructive font-semibold">
                            <AlertCircle className="h-3 w-3" />
                            Overdue
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-muted-foreground">
                        <div>{t.wbsNode?.wbsCode ?? "—"}</div>
                        <div className="text-[10px]">{t.sdlcPhase?.name ?? ""}</div>
                      </td>
                      <td className="p-3">{t.assignee?.name ?? "Unassigned"}</td>
                      <td className="p-3">
                        <Badge
                          variant={
                            t.priority === "CRITICAL"
                              ? "destructive"
                              : t.priority === "HIGH"
                                ? "warning"
                                : "secondary"
                          }
                        >
                          {t.priority}
                        </Badge>
                      </td>
                      <td className="p-3">
                        {canEditProgress ? (
                          <Select
                            value={t.status}
                            onValueChange={(val) =>
                              handleQuickUpdate(t.id, { status: val })
                            }
                          >
                            <SelectTrigger className="h-7 w-32 text-[11px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="BACKLOG">Backlog</SelectItem>
                              <SelectItem value="TODO">To Do</SelectItem>
                              <SelectItem value="IN_PROGRESS">
                                In Progress
                              </SelectItem>
                              <SelectItem value="UNDER_REVIEW">
                                Under Review
                              </SelectItem>
                              <SelectItem value="COMPLETED">Completed</SelectItem>
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge variant="outline">
                            {t.status.replace("_", " ")}
                          </Badge>
                        )}
                      </td>
                      <td className="p-3">{formatDate(t.dueDate)}</td>
                      <td className="p-3">
                        {t.actualHours}h / {t.estimatedHours}h
                      </td>
                      <td className="p-3 w-32">
                        <div className="flex items-center gap-2">
                          <Progress
                            value={t.completionPercentage}
                            className="h-1.5"
                          />
                          <span>{Math.round(t.completionPercentage)}%</span>
                        </div>
                      </td>
                      <td className="p-3 text-right space-x-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => setActiveTask(t)}
                          title="Details & Comments"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                        </Button>
                        {isPM && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive"
                            onClick={() => setDeleteId(t.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Create Task Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Task</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <Label>Task Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Description</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>SDLC Phase</Label>
                <Select value={sdlcPhaseId} onValueChange={setSdlcPhaseId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">None</SelectItem>
                    {phases.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>WBS Work Package</Label>
                <Select value={wbsNodeId} onValueChange={setWbsNodeId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">None</SelectItem>
                    {wbsNodes.map((w) => (
                      <SelectItem key={w.id} value={w.id}>
                        {w.wbsCode} {w.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Assignee</Label>
                <Select value={assigneeId} onValueChange={setAssigneeId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Unassigned</SelectItem>
                    {members.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Priority</Label>
                <Select value={priority} onValueChange={setPriority}>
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
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Due Date</Label>
                <Input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Estimated Hours</Label>
                <Input
                  type="number"
                  min={0}
                  value={estimatedHours}
                  onChange={(e) => setEstimatedHours(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Initial Status</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BACKLOG">Backlog</SelectItem>
                    <SelectItem value="TODO">To Do</SelectItem>
                    <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
                  </SelectContent>
                </Select>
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
              <Button type="submit">Create Task</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Task Details & Comments Dialog */}
      <Dialog
        open={Boolean(activeTask)}
        onOpenChange={(open) => !open && setActiveTask(null)}
      >
        <DialogContent className="max-w-lg">
          {activeTask && (
            <>
              <DialogHeader>
                <DialogTitle>{activeTask.title}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 text-xs">
                <p className="text-muted-foreground">
                  {activeTask.description || "No description provided."}
                </p>

                {canEditProgress && (
                  <div className="grid grid-cols-2 gap-3 rounded-md border border-border p-3 bg-muted/20">
                    <div className="space-y-1">
                      <Label>Completion %</Label>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        defaultValue={activeTask.completionPercentage}
                        onBlur={(e) =>
                          handleQuickUpdate(activeTask.id, {
                            completionPercentage: Number(e.target.value),
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Actual Hours</Label>
                      <Input
                        type="number"
                        min={0}
                        defaultValue={activeTask.actualHours}
                        onBlur={(e) =>
                          handleQuickUpdate(activeTask.id, {
                            actualHours: Number(e.target.value),
                          })
                        }
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="font-semibold">
                    Comments ({activeTask.comments.length})
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-2">
                    {activeTask.comments.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-md border border-border p-2"
                      >
                        <div className="flex justify-between text-[11px] text-muted-foreground mb-0.5">
                          <span className="font-medium text-foreground">
                            {c.user.name}
                          </span>
                          <span>{formatDate(c.createdAt)}</span>
                        </div>
                        <p>{c.content}</p>
                      </div>
                    ))}
                  </div>
                  {canEditProgress && (
                    <form onSubmit={handleAddComment} className="flex gap-2">
                      <Input
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        placeholder="Add a comment..."
                        className="h-8 text-xs"
                      />
                      <Button type="submit" size="sm">
                        Post
                      </Button>
                    </form>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deleteId)}
        onOpenChange={(open) => !open && setDeleteId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Task?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the task and updates WBS, SDLC phase, and
              project progress.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
