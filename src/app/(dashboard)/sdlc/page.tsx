"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit2,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useProject } from "@/components/project-context";
import { cn, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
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

const SDLC_MODEL_BUTTONS = [
  { key: "WATERFALL", label: "Waterfall Model" },
  { key: "AGILE", label: "Agile Model" },
  { key: "SPIRAL", label: "Spiral Model" },
  { key: "V_MODEL", label: "V-Model" },
  { key: "ITERATIVE", label: "Iterative Model" },
] as const;

interface SDLCPhaseItem {
  id: string;
  name: string;
  description: string | null;
  orderIndex: number;
  iterationNumber: number;
  startDate: string | null;
  endDate: string | null;
  deliverables: string | null;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "BLOCKED";
  approvalStatus: "PENDING" | "APPROVED" | "REJECTED";
  approvalGateRequired: boolean;
  completionPercentage: number;
  dependencies: Array<{
    predecessor: {
      id: string;
      name: string;
      approvalStatus: string;
      approvalGateRequired: boolean;
    };
  }>;
  wbsNodes: Array<{
    id: string;
    wbsCode: string;
    title: string;
    completionPercentage: number;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    status: string;
    priority: string;
    completionPercentage: number;
    assignee: { id: string; name: string } | null;
  }>;
}

export default function SDLCPage() {
  const { selectedProjectId, selectedProject, refreshProjects } = useProject();
  const [phases, setPhases] = useState<SDLCPhaseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newIteration, setNewIteration] = useState(1);
  const [newDeliverables, setNewDeliverables] = useState("");
  const [switchingModel, setSwitchingModel] = useState(false);

  const [editingPhase, setEditingPhase] = useState<SDLCPhaseItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editDeliverables, setEditDeliverables] = useState("");
  const [editStartDate, setEditStartDate] = useState("");
  const [editEndDate, setEditEndDate] = useState("");
  const [editGateRequired, setEditGateRequired] = useState(false);

  const loadPhases = useCallback(async () => {
    if (!selectedProjectId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${selectedProjectId}/sdlc`);
      if (res.ok) {
        const data = await res.json();
        setPhases(data.phases ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    loadPhases();
  }, [loadPhases]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const updatePhase = async (
    phaseId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    if (!selectedProjectId) return;
    const res = await fetch(`/api/projects/${selectedProjectId}/sdlc`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phaseId, ...payload }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Failed to update SDLC phase");
      return;
    }
    toast.success(successMsg);
    await loadPhases();
    await refreshProjects();
  };

  const handleAddPhase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !newName.trim()) return;
    const res = await fetch(`/api/projects/${selectedProjectId}/sdlc`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newName,
        description: newDesc,
        iterationNumber: newIteration,
        deliverables: newDeliverables,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Failed to add phase");
      return;
    }
    toast.success("SDLC phase / sprint added");
    setAddOpen(false);
    setNewName("");
    setNewDesc("");
    setNewDeliverables("");
    await loadPhases();
  };

  const openEditPhase = (ph: SDLCPhaseItem) => {
    setEditingPhase(ph);
    setEditName(ph.name);
    setEditDesc(ph.description ?? "");
    setEditDeliverables(ph.deliverables ?? "");
    setEditStartDate(ph.startDate ? ph.startDate.split("T")[0] : "");
    setEditEndDate(ph.endDate ? ph.endDate.split("T")[0] : "");
    setEditGateRequired(ph.approvalGateRequired);
  };

  const handleSavePhaseEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPhase) return;
    await updatePhase(
      editingPhase.id,
      {
        name: editName.trim(),
        description: editDesc.trim() || null,
        deliverables: editDeliverables.trim() || null,
        startDate: editStartDate || null,
        endDate: editEndDate || null,
        approvalGateRequired: editGateRequired,
      },
      `Updated "${editName.trim()}"`
    );
    setEditingPhase(null);
  };

  const handleSwitchModel = async (modelKey: string) => {
    if (!selectedProjectId) return;
    setSwitchingModel(true);
    try {
      const res = await fetch(`/api/projects/${selectedProjectId}/sdlc`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ methodologyKey: modelKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to switch SDLC model");
        return;
      }
      await refreshProjects();
      await loadPhases();
    } finally {
      setSwitchingModel(false);
    }
  };

  const isPM = selectedProject?.userRole === "PROJECT_MANAGER";
  const isIterative = selectedProject?.methodology.isIterative ?? false;

  if (!selectedProjectId) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Select or create a project to manage its SDLC lifecycle.
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">
              SDLC Management
            </h1>
            {selectedProject && (
              <Badge variant="info">{selectedProject.methodology.name}</Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {isIterative
              ? "Iterative / cyclical lifecycle with sprints, deliverables, and continuous progress."
              : "Sequential phase-gated lifecycle with predecessor approval gates."}
          </p>
        </div>

        {isPM && (
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            {isIterative ? "Add Sprint / Cycle" : "Add Phase"}
          </Button>
        )}
      </div>

      {/* Separate Buttons for Each SDLC Model */}
      <Card className="p-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Select SDLC Methodology:
          </span>
          <div className="flex flex-wrap gap-2">
            {SDLC_MODEL_BUTTONS.map((m) => {
              const isCurrent = selectedProject?.methodology.key === m.key;
              return (
                <Button
                  key={m.key}
                  size="sm"
                  variant={isCurrent ? "default" : "outline"}
                  disabled={!isPM || isCurrent || switchingModel}
                  onClick={() => handleSwitchModel(m.key)}
                  className="h-8 text-xs"
                >
                  {m.label}
                </Button>
              );
            })}
          </div>
        </div>
      </Card>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : (
        <>
          {/* Interactive Lifecycle Visualisation */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                {isIterative && <RefreshCw className="h-4 w-4 text-primary" />}
                {selectedProject?.methodology.key === "V_MODEL"
                  ? "V-Model: Verification (Left) ↔ Coding (Base) ↔ Validation (Right)"
                  : selectedProject?.methodology.key === "SPIRAL"
                    ? "Spiral Model: 4-Quadrant Risk-Driven Cycles"
                    : selectedProject?.methodology.key === "AGILE"
                      ? "Agile Scrum Loop & Sprint Increments"
                      : selectedProject?.methodology.key === "ITERATIVE"
                        ? "Iterative Incremental Refinement Cycles"
                        : "Waterfall Model: Cascading Phase-Gated Flow"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {selectedProject?.methodology.key === "V_MODEL" ? (
                <div className="space-y-3">
                  {/* Top pairs: Left (Verification) <---> Right (Validation) */}
                  {[0, 1, 2].map((rowIdx) => {
                    const leftPhase = phases[rowIdx];
                    const rightPhase = phases[phases.length - 1 - rowIdx];
                    if (!leftPhase && !rightPhase) return null;
                    return (
                      <div
                        key={rowIdx}
                        className="grid grid-cols-1 md:grid-cols-11 items-center gap-2"
                        style={{
                          paddingLeft: `${rowIdx * 24}px`,
                          paddingRight: `${rowIdx * 24}px`,
                        }}
                      >
                        <div className="md:col-span-4">
                          {leftPhase && (
                            <div
                              onClick={() => toggleExpand(leftPhase.id)}
                              className={cn(
                                "rounded-lg border p-3 cursor-pointer hover:border-primary/60",
                                leftPhase.status === "COMPLETED"
                                  ? "border-emerald-500/40 bg-emerald-500/5"
                                  : leftPhase.status === "IN_PROGRESS"
                                    ? "border-primary bg-primary/5"
                                    : "border-border bg-card"
                              )}
                            >
                              <div className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400">
                                Verification • Phase {leftPhase.orderIndex}
                              </div>
                              <div className="text-xs font-semibold truncate">
                                {leftPhase.name}
                              </div>
                              <Progress
                                value={leftPhase.completionPercentage}
                                className="h-1.5 mt-2"
                              />
                            </div>
                          )}
                        </div>
                        <div className="hidden md:flex md:col-span-3 items-center justify-center text-[10px] text-muted-foreground">
                          <div className="w-full border-t border-dashed border-primary/50 text-center pt-1">
                            verifies / validates
                          </div>
                        </div>
                        <div className="md:col-span-4">
                          {rightPhase && rightPhase.id !== leftPhase?.id && (
                            <div
                              onClick={() => toggleExpand(rightPhase.id)}
                              className={cn(
                                "rounded-lg border p-3 cursor-pointer hover:border-primary/60",
                                rightPhase.status === "COMPLETED"
                                  ? "border-emerald-500/40 bg-emerald-500/5"
                                  : rightPhase.status === "IN_PROGRESS"
                                    ? "border-primary bg-primary/5"
                                    : "border-border bg-card"
                              )}
                            >
                              <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                                Validation • Phase {rightPhase.orderIndex}
                              </div>
                              <div className="text-xs font-semibold truncate">
                                {rightPhase.name}
                              </div>
                              <Progress
                                value={rightPhase.completionPercentage}
                                className="h-1.5 mt-2"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {/* Bottom vertex of V: Coding & Implementation */}
                  {phases[3] && (
                    <div className="max-w-xs mx-auto pt-1">
                      <div
                        onClick={() => toggleExpand(phases[3].id)}
                        className="rounded-lg border-2 border-primary/50 bg-primary/5 p-3 text-center cursor-pointer"
                      >
                        <div className="text-[10px] font-mono text-primary">
                          V-Base • Phase {phases[3].orderIndex}
                        </div>
                        <div className="text-xs font-semibold">
                          {phases[3].name}
                        </div>
                        <Progress
                          value={phases[3].completionPercentage}
                          className="h-1.5 mt-2"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : selectedProject?.methodology.key === "SPIRAL" ? (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-center">
                  {/* 4-Quadrant Spiral Diagram */}
                  <div className="grid grid-cols-2 gap-2 rounded-lg border border-border p-3 bg-muted/20 text-[11px]">
                    <div className="rounded border border-border bg-card p-2.5">
                      <div className="font-semibold text-indigo-600 dark:text-indigo-400">
                        Q1. Objectives
                      </div>
                      <p className="text-muted-foreground text-[10px] mt-0.5">
                        Define goals, constraints &amp; alternatives
                      </p>
                    </div>
                    <div className="rounded border border-border bg-card p-2.5">
                      <div className="font-semibold text-amber-600 dark:text-amber-400">
                        Q2. Risk Analysis
                      </div>
                      <p className="text-muted-foreground text-[10px] mt-0.5">
                        Identify risks &amp; build prototypes
                      </p>
                    </div>
                    <div className="rounded border border-border bg-card p-2.5">
                      <div className="font-semibold text-emerald-600 dark:text-emerald-400">
                        Q4. Plan Next Cycle
                      </div>
                      <p className="text-muted-foreground text-[10px] mt-0.5">
                        Review with client &amp; plan next spiral
                      </p>
                    </div>
                    <div className="rounded border border-border bg-card p-2.5">
                      <div className="font-semibold text-blue-600 dark:text-blue-400">
                        Q3. Engineering
                      </div>
                      <p className="text-muted-foreground text-[10px] mt-0.5">
                        Develop, integrate &amp; test increment
                      </p>
                    </div>
                  </div>
                  {/* Spiral Cycles */}
                  <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {phases.map((ph, idx) => (
                      <div
                        key={ph.id}
                        onClick={() => toggleExpand(ph.id)}
                        className={cn(
                          "rounded-lg border p-3.5 cursor-pointer hover:border-primary/60",
                          ph.status === "COMPLETED"
                            ? "border-emerald-500/40 bg-emerald-500/5"
                            : ph.status === "IN_PROGRESS"
                              ? "border-primary bg-primary/5"
                              : "border-border bg-card"
                        )}
                      >
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground mb-1">
                          <span>Spiral Loop {ph.iterationNumber}</span>
                          <Badge variant="outline" className="text-[10px]">
                            #{idx + 1}
                          </Badge>
                        </div>
                        <div className="text-xs font-semibold truncate">
                          {ph.name}
                        </div>
                        <div className="mt-2 space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span>{ph.status.replace("_", " ")}</span>
                            <span>{Math.round(ph.completionPercentage)}%</span>
                          </div>
                          <Progress
                            value={ph.completionPercentage}
                            className="h-1.5"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : isIterative ? (
                <div className="space-y-4">
                  {/* Agile / Iterative Cycle Ribbon */}
                  <div className="flex flex-wrap items-center justify-center gap-2 rounded-lg border border-border bg-muted/20 p-2.5 text-[11px] font-medium">
                    {(selectedProject?.methodology.key === "AGILE"
                      ? [
                          "Product Backlog",
                          "Sprint Planning",
                          "Daily Build & Standup",
                          "Sprint Review",
                          "Retrospective ↻",
                        ]
                      : [
                          "Requirements",
                          "Design",
                          "Implementation",
                          "Testing & Evaluation",
                          "Next Increment ↻",
                        ]
                    ).map((step, i, arr) => (
                      <React.Fragment key={step}>
                        <span className="rounded-md bg-card border border-border px-2.5 py-1">
                          {step}
                        </span>
                        {i < arr.length - 1 && (
                          <span className="text-muted-foreground">→</span>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {phases.map((ph, idx) => (
                      <div
                        key={ph.id}
                        onClick={() => toggleExpand(ph.id)}
                        className={cn(
                          "relative rounded-lg border p-3.5 cursor-pointer transition-colors hover:border-primary/60",
                          ph.status === "COMPLETED"
                            ? "border-emerald-500/40 bg-emerald-500/5"
                            : ph.status === "IN_PROGRESS"
                              ? "border-primary bg-primary/5"
                              : "border-border bg-card"
                        )}
                      >
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground mb-1">
                          <span>
                            {selectedProject?.methodology.key === "AGILE"
                              ? `Sprint ${ph.iterationNumber}`
                              : `Iteration ${ph.iterationNumber}`}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            #{idx + 1}
                          </Badge>
                        </div>
                        <div className="text-xs font-semibold line-clamp-1">
                          {ph.name}
                        </div>
                        <div className="mt-2 space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span>{ph.status.replace("_", " ")}</span>
                            <span>{Math.round(ph.completionPercentage)}%</span>
                          </div>
                          <Progress
                            value={ph.completionPercentage}
                            className="h-1.5"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                /* Waterfall Cascading Stepper */
                <div className="overflow-x-auto pb-2">
                  <div className="flex items-start gap-2 min-w-max">
                    {phases.map((ph, idx) => {
                      const blocked = ph.dependencies.some(
                        (d) =>
                          d.predecessor.approvalGateRequired &&
                          d.predecessor.approvalStatus !== "APPROVED"
                      );
                      return (
                        <React.Fragment key={ph.id}>
                          <div
                            onClick={() => toggleExpand(ph.id)}
                            style={{ marginTop: `${idx * 14}px` }}
                            className={cn(
                              "w-44 rounded-lg border p-3 cursor-pointer transition-colors hover:border-primary/60",
                              ph.status === "COMPLETED"
                                ? "border-emerald-500/40 bg-emerald-500/5"
                                : ph.status === "IN_PROGRESS"
                                  ? "border-primary bg-primary/5"
                                  : "border-border bg-card"
                            )}
                          >
                            <div className="flex items-center justify-between text-[11px] mb-1">
                              <span className="font-mono text-muted-foreground">
                                Phase {ph.orderIndex}
                              </span>
                              {blocked ? (
                                <Lock className="h-3.5 w-3.5 text-amber-500" />
                              ) : ph.approvalStatus === "APPROVED" ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                              ) : (
                                <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                              )}
                            </div>
                            <div className="text-xs font-semibold truncate">
                              {ph.name}
                            </div>
                            <div className="mt-2 space-y-1">
                              <div className="flex justify-between text-[10px] text-muted-foreground">
                                <span>{ph.status.replace("_", " ")}</span>
                                <span>
                                  {Math.round(ph.completionPercentage)}%
                                </span>
                              </div>
                              <Progress
                                value={ph.completionPercentage}
                                className="h-1.5"
                              />
                            </div>
                          </div>
                          {idx < phases.length - 1 && (
                            <div
                              style={{ marginTop: `${idx * 14 + 34}px` }}
                              className="text-muted-foreground text-xs font-bold shrink-0"
                            >
                              ↘
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Expandable Phase Details */}
          <div className="space-y-3">
            {phases.map((ph) => {
              const isOpen = !!expandedIds[ph.id];
              const blocked = ph.dependencies.some(
                (d) =>
                  d.predecessor.approvalGateRequired &&
                  d.predecessor.approvalStatus !== "APPROVED"
              );

              return (
                <Card key={ph.id}>
                  <div
                    onClick={() => toggleExpand(ph.id)}
                    className="flex flex-wrap items-center justify-between gap-3 p-4 cursor-pointer hover:bg-muted/30"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {isOpen ? (
                        <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                      )}
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold">
                            {ph.orderIndex}. {ph.name}
                          </span>
                          <Badge
                            variant={
                              ph.status === "COMPLETED"
                                ? "success"
                                : ph.status === "IN_PROGRESS"
                                  ? "info"
                                  : "secondary"
                            }
                          >
                            {ph.status.replace("_", " ")}
                          </Badge>
                          {ph.approvalGateRequired && (
                            <Badge
                              variant={
                                ph.approvalStatus === "APPROVED"
                                  ? "success"
                                  : ph.approvalStatus === "REJECTED"
                                    ? "destructive"
                                    : "warning"
                              }
                            >
                              Gate: {ph.approvalStatus}
                            </Badge>
                          )}
                          {blocked && (
                            <Badge variant="warning">
                              <Lock className="mr-1 h-3 w-3" />
                              Blocked by Predecessor
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {formatDate(ph.startDate)} – {formatDate(ph.endDate)} •{" "}
                          {ph.tasks.length} tasks • {ph.wbsNodes.length} WBS
                          packages
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 w-40">
                      <Progress
                        value={ph.completionPercentage}
                        className="h-2"
                      />
                      <span className="text-xs font-medium w-10 text-right">
                        {Math.round(ph.completionPercentage)}%
                      </span>
                    </div>
                  </div>

                  {isOpen && (
                    <CardContent className="border-t border-border pt-4 space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        <div>
                          <div className="font-medium text-foreground mb-1">
                            Description
                          </div>
                          <p className="text-muted-foreground">
                            {ph.description || "No description provided."}
                          </p>
                        </div>
                        <div>
                          <div className="font-medium text-foreground mb-1">
                            Key Deliverables
                          </div>
                          <p className="text-muted-foreground">
                            {ph.deliverables || "No deliverables listed."}
                          </p>
                        </div>
                      </div>

                      {isPM && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openEditPhase(ph)}
                          >
                            <Edit2 className="mr-1.5 h-3.5 w-3.5" />
                            Edit Phase
                          </Button>
                          {ph.status === "NOT_STARTED" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                updatePhase(
                                  ph.id,
                                  { status: "IN_PROGRESS" },
                                  `Started "${ph.name}"`
                                )
                              }
                            >
                              Start Phase
                            </Button>
                          )}
                          {ph.status !== "COMPLETED" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                updatePhase(
                                  ph.id,
                                  { status: "COMPLETED" },
                                  `Marked "${ph.name}" completed`
                                )
                              }
                            >
                              Mark Completed
                            </Button>
                          )}
                          {ph.approvalGateRequired &&
                            ph.approvalStatus !== "APPROVED" && (
                              <Button
                                size="sm"
                                onClick={() =>
                                  updatePhase(
                                    ph.id,
                                    { approvalStatus: "APPROVED" },
                                    `Approved gate for "${ph.name}"`
                                  )
                                }
                              >
                                <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                                Approve Phase Gate
                              </Button>
                            )}
                          {ph.approvalGateRequired &&
                            ph.approvalStatus === "PENDING" && (
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() =>
                                  updatePhase(
                                    ph.id,
                                    { approvalStatus: "REJECTED" },
                                    `Rejected gate for "${ph.name}"`
                                  )
                                }
                              >
                                <XCircle className="mr-1.5 h-3.5 w-3.5" />
                                Reject Gate
                              </Button>
                            )}
                        </div>
                      )}

                      {/* Associated Tasks */}
                      <div>
                        <div className="text-xs font-medium mb-2">
                          Associated Tasks ({ph.tasks.length})
                        </div>
                        {ph.tasks.length === 0 ? (
                          <p className="text-xs text-muted-foreground">
                            No tasks linked to this phase yet.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {ph.tasks.map((t) => (
                              <div
                                key={t.id}
                                className="flex items-center justify-between rounded-md border border-border p-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="font-medium truncate">
                                    {t.title}
                                  </div>
                                  <div className="text-[11px] text-muted-foreground">
                                    {t.assignee?.name ?? "Unassigned"} •{" "}
                                    {Math.round(t.completionPercentage)}%
                                  </div>
                                </div>
                                <Badge variant="secondary" className="text-[10px]">
                                  {t.status.replace("_", " ")}
                                </Badge>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </CardContent>
                  )}
                </Card>
              );
            })}
          </div>
        </>
      )}

      {/* Add Phase/Sprint Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {isIterative ? "Add Sprint / Iteration" : "Add SDLC Phase"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddPhase} className="space-y-3">
            <div className="space-y-1">
              <Label>Phase / Sprint Name</Label>
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., Sprint 4: Analytics & Polish"
                required
              />
            </div>
            {isIterative && (
              <div className="space-y-1">
                <Label>Iteration Number</Label>
                <Input
                  type="number"
                  min={1}
                  value={newIteration}
                  onChange={(e) => setNewIteration(Number(e.target.value))}
                />
              </div>
            )}
            <div className="space-y-1">
              <Label>Description</Label>
              <Textarea
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Deliverables</Label>
              <Input
                value={newDeliverables}
                onChange={(e) => setNewDeliverables(e.target.value)}
                placeholder="Comma-separated deliverables"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Add Phase</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Phase Dialog */}
      <Dialog
        open={Boolean(editingPhase)}
        onOpenChange={(open) => !open && setEditingPhase(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit SDLC Phase</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSavePhaseEdit} className="space-y-3">
            <div className="space-y-1">
              <Label>Phase Name</Label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Description</Label>
              <Textarea
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Deliverables</Label>
              <Input
                value={editDeliverables}
                onChange={(e) => setEditDeliverables(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Start Date</Label>
                <Input
                  type="date"
                  value={editStartDate}
                  onChange={(e) => setEditStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>End Date</Label>
                <Input
                  type="date"
                  value={editEndDate}
                  onChange={(e) => setEditEndDate(e.target.value)}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={editGateRequired}
                onChange={(e) => setEditGateRequired(e.target.checked)}
                className="rounded border-border"
              />
              Require Phase Approval Gate before next phase starts
            </label>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingPhase(null)}
              >
                Cancel
              </Button>
              <Button type="submit">Save Phase</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
