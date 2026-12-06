"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarRange, Flag } from "lucide-react";
import { useProject } from "@/components/project-context";
import { cn, formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface GanttTask {
  id: string;
  title: string;
  status: string;
  priority: string;
  startDate: string | null;
  dueDate: string | null;
  completionPercentage: number;
  sdlcPhase: { id: string; name: string } | null;
}

interface GanttMilestone {
  id: string;
  name: string;
  targetDate: string;
  status: string;
}

type ViewScale = "day" | "week" | "month";

export default function GanttPage() {
  const { selectedProjectId, selectedProject } = useProject();
  const [tasks, setTasks] = useState<GanttTask[]>([]);
  const [milestones, setMilestones] = useState<GanttMilestone[]>([]);
  const [scale, setScale] = useState<ViewScale>("week");
  const [editingTask, setEditingTask] = useState<GanttTask | null>(null);
  const [editStart, setEditStart] = useState("");
  const [editEnd, setEditEnd] = useState("");

  const isPM = selectedProject?.userRole === "PROJECT_MANAGER";

  const loadData = useCallback(async () => {
    if (!selectedProjectId) return;
    const [tRes, mRes] = await Promise.all([
      fetch(`/api/projects/${selectedProjectId}/tasks`),
      fetch(`/api/projects/${selectedProjectId}/milestones`),
    ]);
    if (tRes.ok) {
      const td = await tRes.json();
      setTasks(td.tasks ?? []);
    }
    if (mRes.ok) {
      const md = await mRes.json();
      setMilestones(md.milestones ?? []);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const { minDate, totalDays, pxPerDay } = useMemo(() => {
    const dates: number[] = [Date.now()];
    for (const t of tasks) {
      if (t.startDate) dates.push(new Date(t.startDate).getTime());
      if (t.dueDate) dates.push(new Date(t.dueDate).getTime());
    }
    for (const m of milestones) {
      dates.push(new Date(m.targetDate).getTime());
    }
    const min = Math.min(...dates) - 3 * 86400000;
    const max = Math.max(...dates) + 7 * 86400000;
    const days = Math.max(14, Math.ceil((max - min) / 86400000));
    const px = scale === "day" ? 28 : scale === "week" ? 14 : 6;
    return { minDate: min, totalDays: days, pxPerDay: px };
  }, [tasks, milestones, scale]);

  const todayOffset = ((Date.now() - minDate) / 86400000) * pxPerDay;

  const openEdit = (t: GanttTask) => {
    if (!isPM) return;
    setEditingTask(t);
    setEditStart(
      t.startDate
        ? t.startDate.split("T")[0]
        : new Date().toISOString().split("T")[0]
    );
    setEditEnd(
      t.dueDate
        ? t.dueDate.split("T")[0]
        : new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0]
    );
  };

  const saveDates = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !editingTask) return;
    const res = await fetch(
      `/api/projects/${selectedProjectId}/tasks/${editingTask.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startDate: editStart, dueDate: editEnd }),
      }
    );
    if (res.ok) {
      toast.success("Task schedule updated");
      setEditingTask(null);
      await loadData();
    } else {
      const d = await res.json();
      toast.error(d.error ?? "Failed to update dates");
    }
  };

  if (!selectedProjectId) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Select a project to view its Gantt schedule.
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Gantt Chart</h1>
          <p className="text-xs text-muted-foreground">
            Interactive project schedule showing tasks, durations, milestones,
            overdue items, and today&apos;s indicator.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-md border border-border bg-card p-0.5">
          {(["day", "week", "month"] as ViewScale[]).map((s) => (
            <Button
              key={s}
              size="sm"
              variant={scale === s ? "secondary" : "ghost"}
              className="h-7 text-xs capitalize"
              onClick={() => setScale(s)}
            >
              {s}
            </Button>
          ))}
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="flex overflow-x-auto">
          {/* Left Labels */}
          <div className="w-64 shrink-0 border-r border-border bg-card">
            <div className="h-10 border-b border-border px-3 flex items-center text-xs font-semibold text-muted-foreground">
              Task / Milestone
            </div>
            {tasks.map((t) => (
              <div
                key={t.id}
                onClick={() => openEdit(t)}
                className={cn(
                  "h-10 border-b border-border px-3 flex items-center justify-between text-xs",
                  isPM && "cursor-pointer hover:bg-muted/30"
                )}
              >
                <span className="truncate font-medium pr-2">{t.title}</span>
                <span className="text-[10px] text-muted-foreground shrink-0">
                  {Math.round(t.completionPercentage)}%
                </span>
              </div>
            ))}
            {milestones.map((m) => (
              <div
                key={m.id}
                className="h-10 border-b border-border px-3 flex items-center gap-1.5 text-xs bg-accent/20"
              >
                <Flag className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="truncate font-medium">{m.name}</span>
              </div>
            ))}
          </div>

          {/* Timeline Grid */}
          <div
            className="relative flex-1"
            style={{ minWidth: `${totalDays * pxPerDay}px` }}
          >
            {/* Header Dates */}
            <div className="h-10 border-b border-border flex items-center relative bg-muted/20">
              {Array.from({ length: Math.ceil(totalDays / 7) }).map((_, i) => {
                const d = new Date(minDate + i * 7 * 86400000);
                return (
                  <div
                    key={i}
                    style={{ left: `${i * 7 * pxPerDay}px` }}
                    className="absolute text-[10px] text-muted-foreground border-l border-border pl-1.5 h-full flex items-center"
                  >
                    {formatDate(d)}
                  </div>
                );
              })}
            </div>

            {/* Today Vertical Line */}
            {todayOffset >= 0 && (
              <div
                style={{ left: `${todayOffset}px` }}
                className="absolute top-0 bottom-0 w-0.5 bg-red-500/70 z-10 pointer-events-none"
                title="Today"
              />
            )}

            {/* Task Bars */}
            {tasks.map((t) => {
              const s = t.startDate
                ? new Date(t.startDate).getTime()
                : Date.now();
              const e = t.dueDate
                ? new Date(t.dueDate).getTime()
                : s + 5 * 86400000;
              const left = Math.max(0, ((s - minDate) / 86400000) * pxPerDay);
              const width = Math.max(
                20,
                ((Math.max(e, s + 86400000) - s) / 86400000) * pxPerDay
              );
              const isOverdue =
                t.dueDate &&
                new Date(t.dueDate) < new Date() &&
                t.status !== "COMPLETED";

              return (
                <div
                  key={t.id}
                  className="h-10 border-b border-border relative flex items-center"
                >
                  <div
                    onClick={() => openEdit(t)}
                    style={{ left: `${left}px`, width: `${width}px` }}
                    title={`${t.title} (${Math.round(
                      t.completionPercentage
                    )}%)`}
                    className={cn(
                      "absolute h-6 rounded-md overflow-hidden border text-[10px] flex items-center px-2 text-white shadow-xs",
                      isPM && "cursor-pointer",
                      isOverdue
                        ? "bg-red-500/80 border-red-600"
                        : t.priority === "CRITICAL"
                          ? "bg-amber-600/85 border-amber-700"
                          : "bg-indigo-600/80 border-indigo-700"
                    )}
                  >
                    <div
                      style={{ width: `${t.completionPercentage}%` }}
                      className="absolute inset-y-0 left-0 bg-black/20"
                    />
                    <span className="relative z-10 truncate font-medium">
                      {t.title}
                    </span>
                  </div>
                </div>
              );
            })}

            {/* Milestones */}
            {milestones.map((m) => {
              const offset =
                ((new Date(m.targetDate).getTime() - minDate) / 86400000) *
                pxPerDay;
              return (
                <div
                  key={m.id}
                  className="h-10 border-b border-border relative flex items-center bg-accent/10"
                >
                  <div
                    style={{ left: `${Math.max(4, offset - 8)}px` }}
                    title={`${m.name} (${formatDate(m.targetDate)})`}
                    className="absolute h-4 w-4 rotate-45 bg-primary border border-primary-foreground shadow-xs"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-indigo-600" /> Standard Task
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-amber-600" /> Critical Priority
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-red-500" /> Overdue Task
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rotate-45 bg-primary" /> Milestone
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-0.5 bg-red-500" /> Current Date
        </span>
      </div>

      {/* Edit Dates Dialog */}
      <Dialog
        open={Boolean(editingTask)}
        onOpenChange={(open) => !open && setEditingTask(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarRange className="h-4 w-4" />
              Reschedule Task
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={saveDates} className="space-y-3">
            <div className="text-xs font-medium">{editingTask?.title}</div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Start Date</Label>
                <Input
                  type="date"
                  value={editStart}
                  onChange={(e) => setEditStart(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Due Date</Label>
                <Input
                  type="date"
                  value={editEnd}
                  onChange={(e) => setEditEnd(e.target.value)}
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingTask(null)}
              >
                Cancel
              </Button>
              <Button type="submit">Save Schedule</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
