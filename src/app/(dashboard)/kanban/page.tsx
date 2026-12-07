"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { toast } from "sonner";
import { Calendar, GripVertical, Plus, User } from "lucide-react";
import { useProject } from "@/components/project-context";
import { cn, formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface KanbanTask {
  id: string;
  title: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  status: "BACKLOG" | "TODO" | "IN_PROGRESS" | "UNDER_REVIEW" | "COMPLETED";
  dueDate: string | null;
  completionPercentage: number;
  assignee: { id: string; name: string } | null;
  sdlcPhase: { id: string; name: string } | null;
  wbsNode: { id: string; wbsCode: string; title: string } | null;
}

const COLUMNS = [
  { key: "BACKLOG", label: "Backlog" },
  { key: "TODO", label: "To Do" },
  { key: "IN_PROGRESS", label: "In Progress" },
  { key: "UNDER_REVIEW", label: "Under Review" },
  { key: "COMPLETED", label: "Completed" },
] as const;

function KanbanCard({
  task,
  canDrag,
}: {
  task: KanbanTask;
  canDrag: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: task.id,
      disabled: !canDrag,
    });

  const style = transform
    ? { transform: CSS.Translate.toString(transform) }
    : undefined;

  const isOverdue =
    task.dueDate &&
    new Date(task.dueDate) < new Date() &&
    task.status !== "COMPLETED";

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "rounded-lg border border-border bg-card p-3 shadow-xs space-y-2 transition-shadow",
        isDragging && "opacity-60 shadow-lg ring-2 ring-primary",
        isOverdue && "border-destructive/50"
      )}
    >
      <div className="flex items-start justify-between gap-1.5">
        <span className="text-xs font-semibold leading-snug line-clamp-2">
          {task.title}
        </span>
        {canDrag && (
          <button
            {...listeners}
            {...attributes}
            className="text-muted-foreground hover:text-foreground cursor-grab active:cursor-grabbing shrink-0"
            aria-label="Drag task"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1">
        <Badge
          variant={
            task.priority === "CRITICAL"
              ? "destructive"
              : task.priority === "HIGH"
                ? "warning"
                : "secondary"
          }
          className="text-[10px] px-1.5 py-0"
        >
          {task.priority}
        </Badge>
        {task.wbsNode && (
          <Badge variant="info" className="font-mono text-[10px] px-1.5 py-0">
            {task.wbsNode.wbsCode}
          </Badge>
        )}
        {task.sdlcPhase && (
          <Badge variant="outline" className="text-[10px] px-1.5 py-0">
            {task.sdlcPhase.name}
          </Badge>
        )}
      </div>

      <div className="space-y-1">
        <div className="flex justify-between text-[10px] text-muted-foreground">
          <span>Completion</span>
          <span>{Math.round(task.completionPercentage)}%</span>
        </div>
        <Progress value={task.completionPercentage} className="h-1" />
      </div>

      <div className="flex items-center justify-between text-[10px] text-muted-foreground pt-1 border-t border-border">
        <span className="flex items-center gap-1 truncate">
          <User className="h-3 w-3 shrink-0" />
          {task.assignee?.name ?? "Unassigned"}
        </span>
        <span
          className={cn(
            "flex items-center gap-1 shrink-0",
            isOverdue && "text-destructive font-medium"
          )}
        >
          <Calendar className="h-3 w-3" />
          {formatDate(task.dueDate)}
        </span>
      </div>
    </div>
  );
}

function KanbanColumn({
  colKey,
  label,
  tasks,
  canDrag,
  isPM,
  onQuickAdd,
}: {
  colKey: string;
  label: string;
  tasks: KanbanTask[];
  canDrag: boolean;
  isPM: boolean;
  onQuickAdd: (status: KanbanTask["status"]) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: colKey });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex flex-col rounded-lg border border-border bg-muted/30 p-2.5 min-h-[520px] min-w-[250px] flex-1",
        isOver && "ring-2 ring-primary bg-accent/30"
      )}
    >
      <div className="flex items-center justify-between px-1 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold">{label}</span>
          <Badge variant="secondary" className="text-[10px]">
            {tasks.length}
          </Badge>
        </div>
        {isPM && (
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            title={`Add task to ${label}`}
            onClick={() => onQuickAdd(colKey as KanbanTask["status"])}
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
      <div className="space-y-2.5 flex-1">
        {tasks.map((t) => (
          <KanbanCard key={t.id} task={t} canDrag={canDrag} />
        ))}
      </div>
    </div>
  );
}

export default function KanbanPage() {
  const { selectedProjectId, selectedProject, refreshProjects } = useProject();
  const [tasks, setTasks] = useState<KanbanTask[]>([]);
  const [phases, setPhases] = useState<Array<{ id: string; name: string }>>([]);
  const [wbsNodes, setWbsNodes] = useState<
    Array<{ id: string; wbsCode: string; title: string }>
  >([]);
  const [members, setMembers] = useState<Array<{ id: string; name: string }>>(
    []
  );

  const [memberFilter, setMemberFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [phaseFilter, setPhaseFilter] = useState("ALL");
  const [deadlineFilter, setDeadlineFilter] = useState("ALL");

  // Create task dialog state
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [newStatus, setNewStatus] = useState<KanbanTask["status"]>("TODO");
  const [priority, setPriority] = useState("MEDIUM");
  const [sdlcPhaseId, setSdlcPhaseId] = useState("NONE");
  const [wbsNodeId, setWbsNodeId] = useState("NONE");
  const [assigneeId, setAssigneeId] = useState("NONE");
  const [dueDate, setDueDate] = useState("");
  const [estimatedHours, setEstimatedHours] = useState("8");

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  const isPM = selectedProject?.userRole === "PROJECT_MANAGER";
  const canDrag = isPM || selectedProject?.userRole === "TEAM_MEMBER";

  const loadTasks = useCallback(async () => {
    if (!selectedProjectId) return;
    const res = await fetch(`/api/projects/${selectedProjectId}/tasks`);
    if (res.ok) {
      const data = await res.json();
      setTasks(data.tasks ?? []);
      setPhases(data.phases ?? []);
      setWbsNodes(data.wbsNodes ?? []);
      setMembers(data.members ?? []);
    }
  }, [selectedProjectId]);

  const openCreateDialog = (initialStatus: KanbanTask["status"] = "TODO") => {
    setNewStatus(initialStatus);
    setTitle("");
    setDescription("");
    setPriority("MEDIUM");
    setSdlcPhaseId("NONE");
    setWbsNodeId("NONE");
    setAssigneeId("NONE");
    setDueDate("");
    setEstimatedHours("8");
    setCreateOpen(true);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !title.trim()) return;
    const res = await fetch(`/api/projects/${selectedProjectId}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        description: description.trim() || undefined,
        status: newStatus,
        priority,
        sdlcPhaseId: sdlcPhaseId === "NONE" ? null : sdlcPhaseId,
        wbsNodeId: wbsNodeId === "NONE" ? null : wbsNodeId,
        assigneeId: assigneeId === "NONE" ? null : assigneeId,
        dueDate: dueDate || null,
        estimatedHours: Number(estimatedHours) || 8,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Failed to create task");
      return;
    }
    toast.success("Task created on Kanban board");
    setCreateOpen(false);
    await loadTasks();
    await refreshProjects();
  };

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const filteredTasks = useMemo(() => {
    const now = new Date();
    return tasks.filter((t) => {
      if (memberFilter !== "ALL" && t.assignee?.id !== memberFilter) {
        return false;
      }
      if (priorityFilter !== "ALL" && t.priority !== priorityFilter) {
        return false;
      }
      if (phaseFilter !== "ALL" && t.sdlcPhase?.id !== phaseFilter) {
        return false;
      }
      if (deadlineFilter === "OVERDUE") {
        if (!t.dueDate || new Date(t.dueDate) >= now || t.status === "COMPLETED")
          return false;
      }
      return true;
    });
  }, [tasks, memberFilter, priorityFilter, phaseFilter, deadlineFilter]);

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || !selectedProjectId || !canDrag) return;
    const taskId = String(active.id);
    const newStatus = String(over.id) as KanbanTask["status"];
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.status === newStatus) return;

    // Optimistic UI update
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              status: newStatus,
              completionPercentage:
                newStatus === "COMPLETED" ? 100 : t.completionPercentage,
            }
          : t
      )
    );

    const res = await fetch(
      `/api/projects/${selectedProjectId}/tasks/${taskId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      }
    );

    if (!res.ok) {
      const d = await res.json();
      toast.error(d.error ?? "Failed to move task");
      await loadTasks();
      return;
    }

    toast.success(`Moved "${task.title}" to ${newStatus.replace("_", " ")}`);
    await loadTasks();
    await refreshProjects();
  };

  if (!selectedProjectId) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Select a project to view its Kanban board.
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Kanban Board</h1>
          <p className="text-xs text-muted-foreground">
            Drag and drop task cards across stages to update PostgreSQL status
            and recalculate project progress.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={memberFilter} onValueChange={setMemberFilter}>
            <SelectTrigger className="w-36 h-8 text-xs">
              <SelectValue placeholder="Team Member" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Members</SelectItem>
              {members.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={priorityFilter} onValueChange={setPriorityFilter}>
            <SelectTrigger className="w-32 h-8 text-xs">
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

          <Select value={phaseFilter} onValueChange={setPhaseFilter}>
            <SelectTrigger className="w-40 h-8 text-xs">
              <SelectValue placeholder="SDLC Phase" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Phases</SelectItem>
              {phases.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={deadlineFilter} onValueChange={setDeadlineFilter}>
            <SelectTrigger className="w-32 h-8 text-xs">
              <SelectValue placeholder="Deadlines" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Deadlines</SelectItem>
              <SelectItem value="OVERDUE">Overdue Only</SelectItem>
            </SelectContent>
          </Select>

          {isPM && (
            <Button size="sm" className="h-8" onClick={() => openCreateDialog("TODO")}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              New Task
            </Button>
          )}
        </div>
      </div>

      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        <div className="flex gap-3 overflow-x-auto pb-4">
          {COLUMNS.map((col) => (
            <KanbanColumn
              key={col.key}
              colKey={col.key}
              label={col.label}
              tasks={filteredTasks.filter((t) => t.status === col.key)}
              canDrag={canDrag}
              isPM={isPM}
              onQuickAdd={openCreateDialog}
            />
          ))}
        </div>
      </DndContext>

      {/* Create Task Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Task on Kanban Board</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateTask} className="space-y-3">
            <div className="space-y-1">
              <Label>Task Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Implement Order Tracking Page"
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
                <Label>Column / Status</Label>
                <Select
                  value={newStatus}
                  onValueChange={(v) => setNewStatus(v as KanbanTask["status"])}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BACKLOG">Backlog</SelectItem>
                    <SelectItem value="TODO">To Do</SelectItem>
                    <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
                    <SelectItem value="UNDER_REVIEW">Under Review</SelectItem>
                    <SelectItem value="COMPLETED">Completed</SelectItem>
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
                <Label>Due Date</Label>
                <Input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>
              <div className="space-y-1 col-span-2">
                <Label>Estimated Hours</Label>
                <Input
                  type="number"
                  min={0}
                  value={estimatedHours}
                  onChange={(e) => setEstimatedHours(e.target.value)}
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
              <Button type="submit">Create Task</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
