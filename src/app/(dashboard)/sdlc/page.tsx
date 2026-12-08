"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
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
  const [pendingModel, setPendingModel] = useState<{
    key: string;
    label: string;
  } | null>(null);
  const [switchingModel, setSwitchingModel] = useState(false);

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

  const handleSwitchModel = async () => {
    if (!selectedProjectId || !pendingModel) return;
    setSwitchingModel(true);
    try {
      const res = await fetch(`/api/projects/${selectedProjectId}/sdlc`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ methodologyKey: pendingModel.key }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to switch SDLC model");
        return;
      }
      toast.success(`Switched SDLC methodology to ${pendingModel.label}`);
      setPendingModel(null);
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
                  onClick={() => setPendingModel(m)}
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
                {isIterative
                  ? "Iterative & Cyclical Lifecycle Flow"
                  : "Sequential Phase-Gated Stepper"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isIterative ? (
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
                        <span>Cycle {ph.iterationNumber}</span>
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
              ) : (
                <div className="overflow-x-auto pb-2">
                  <div className="flex items-center gap-2 min-w-max">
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
                            className={cn(
                              "w-48 rounded-lg border p-3 cursor-pointer transition-colors hover:border-primary/60",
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
                            <div className="h-0.5 w-5 bg-border shrink-0" />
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

      {/* Confirm SDLC Methodology Switch */}
      <AlertDialog
        open={Boolean(pendingModel)}
        onOpenChange={(open) => !open && setPendingModel(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Switch to {pendingModel?.label}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will replace the current project&apos;s SDLC phases with the{" "}
              <strong>{pendingModel?.label}</strong> lifecycle template.
              Existing tasks and WBS items will remain in the project.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleSwitchModel}>
              Switch Methodology
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
