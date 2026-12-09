"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Background,
  Connection,
  Controls,
  Edge,
  Handle,
  Node,
  NodeProps,
  Position,
  ReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { toast } from "sonner";
import { Edit2, Plus, Trash2 } from "lucide-react";
import { useProject } from "@/components/project-context";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

interface PERTActivityItem {
  id: string;
  code: string;
  name: string;
  optimisticTime: number;
  mostLikelyTime: number;
  pessimisticTime: number;
  expectedTime: number;
  variance: number;
  earliestStart: number;
  earliestFinish: number;
  latestStart: number;
  latestFinish: number;
  totalFloat: number;
  isCritical: boolean;
  dependencies: Array<{ predecessor: { id: string; code: string } }>;
}

interface AONData extends Record<string, unknown> {
  act: PERTActivityItem;
}

function AONNode({ data }: NodeProps<Node<AONData>>) {
  const { act } = data;
  return (
    <div
      className={cn(
        "w-52 rounded-lg border-2 p-2.5 shadow-sm text-[11px] bg-card",
        act.isCritical
          ? "border-red-500 ring-1 ring-red-500/30"
          : "border-border"
      )}
    >
      <Handle type="target" position={Position.Left} className="!bg-primary" />
      <div className="flex items-center justify-between border-b border-border pb-1 mb-1">
        <span className="font-mono font-bold">
          {act.code} ({act.expectedTime}d)
        </span>
        {act.isCritical && (
          <Badge variant="destructive" className="text-[9px] px-1 py-0">
            CRITICAL
          </Badge>
        )}
      </div>
      <div className="font-medium truncate mb-1.5" title={act.name}>
        {act.name}
      </div>
      <div className="grid grid-cols-2 gap-1 text-[10px] font-mono text-muted-foreground border-t border-border pt-1">
        <span>ES: {act.earliestStart}</span>
        <span>EF: {act.earliestFinish}</span>
        <span>LS: {act.latestStart}</span>
        <span>LF: {act.latestFinish}</span>
      </div>
      <div className="mt-1 text-[10px] font-mono text-center bg-muted/50 rounded py-0.5">
        Float: {act.totalFloat}d
      </div>
      <Handle type="source" position={Position.Right} className="!bg-primary" />
    </div>
  );
}

const nodeTypes = { aon: AONNode };

export default function PERTPage() {
  const { selectedProjectId, selectedProject } = useProject();
  const [activities, setActivities] = useState<PERTActivityItem[]>([]);
  const [criticalPathCodes, setCriticalPathCodes] = useState<string[]>([]);
  const [projectDuration, setProjectDuration] = useState(0);
  const [calculatedDuration, setCalculatedDuration] = useState(0);
  const [isOverridden, setIsOverridden] = useState(false);
  const [durationDialogOpen, setDurationDialogOpen] = useState(false);
  const [customDuration, setCustomDuration] = useState("0");
  const [projectVariance, setProjectVariance] = useState(0);

  const [addOpen, setAddOpen] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [oTime, setOTime] = useState("2");
  const [mTime, setMTime] = useState("4");
  const [pTime, setPTime] = useState("6");
  const [selectedPreds, setSelectedPreds] = useState<string[]>([]);
  const [editingAct, setEditingAct] = useState<PERTActivityItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editO, setEditO] = useState("2");
  const [editM, setEditM] = useState("4");
  const [editP, setEditP] = useState("6");

  const isPM = selectedProject?.userRole === "PROJECT_MANAGER";

  const loadPERT = useCallback(async () => {
    if (!selectedProjectId) return;
    const res = await fetch(`/api/projects/${selectedProjectId}/pert`);
    if (res.ok) {
      const data = await res.json();
      setActivities(data.activities ?? []);
      setCriticalPathCodes(data.criticalPathCodes ?? []);
      setProjectDuration(data.projectDuration ?? 0);
      setCalculatedDuration(data.calculatedDuration ?? data.projectDuration ?? 0);
      setIsOverridden(Boolean(data.isOverridden));
      setProjectVariance(data.projectVariance ?? 0);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    loadPERT();
  }, [loadPERT]);

  const { flowNodes, flowEdges } = useMemo(() => {
    // Compute topological depth (column) for clean AON layout
    const depthMap = new Map<string, number>();
    const actMap = new Map(activities.map((a) => [a.id, a]));
    const getDepth = (id: string, seen = new Set<string>()): number => {
      if (depthMap.has(id)) return depthMap.get(id)!;
      if (seen.has(id)) return 0;
      seen.add(id);
      const act = actMap.get(id);
      if (!act || act.dependencies.length === 0) {
        depthMap.set(id, 0);
        return 0;
      }
      const d =
        1 +
        Math.max(
          ...act.dependencies.map((dep) => getDepth(dep.predecessor.id, seen))
        );
      depthMap.set(id, d);
      return d;
    };

    const rowMap = new Map<number, number>();
    const flowNodes: Node<AONData>[] = activities.map((act) => {
      const col = getDepth(act.id);
      const row = rowMap.get(col) ?? 0;
      rowMap.set(col, row + 1);
      return {
        id: act.id,
        type: "aon",
        position: { x: col * 260, y: row * 165 },
        data: { act },
      };
    });

    const flowEdges: Edge[] = [];
    for (const act of activities) {
      for (const dep of act.dependencies) {
        const predAct = activities.find((a) => a.id === dep.predecessor.id);
        const bothCritical = act.isCritical && predAct?.isCritical;
        flowEdges.push({
          id: `${dep.predecessor.id}-${act.id}`,
          source: dep.predecessor.id,
          target: act.id,
          animated: !!bothCritical,
          style: bothCritical
            ? { stroke: "#ef4444", strokeWidth: 2.5 }
            : { strokeWidth: 1.5 },
        });
      }
    }
    return { flowNodes, flowEdges };
  }, [activities]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    const res = await fetch(`/api/projects/${selectedProjectId}/pert`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        name,
        optimisticTime: Number(oTime),
        mostLikelyTime: Number(mTime),
        pessimisticTime: Number(pTime),
        predecessorIds: selectedPreds,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Failed to add PERT activity");
      return;
    }
    toast.success("PERT activity added and Critical Path recalculated");
    setAddOpen(false);
    setCode("");
    setName("");
    setSelectedPreds([]);
    await loadPERT();
  };

  const handleDelete = async (activityId: string) => {
    if (!selectedProjectId) return;
    const res = await fetch(
      `/api/projects/${selectedProjectId}/pert?activityId=${activityId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      toast.success("Activity removed & Critical Path recalculated");
      await loadPERT();
    }
  };

  const handleConnect = useCallback(
    async (connection: Connection) => {
      if (!selectedProjectId || !isPM) return;
      if (!connection.source || !connection.target) return;
      const res = await fetch(`/api/projects/${selectedProjectId}/pert`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceId: connection.source,
          targetId: connection.target,
          action: "connect",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Could not connect activities");
        return;
      }
      toast.success("Dependency linked & Critical Path recalculated");
      await loadPERT();
    },
    [selectedProjectId, isPM, loadPERT]
  );

  const handleEdgeClick = useCallback(
    async (_event: React.MouseEvent, edge: Edge) => {
      if (!selectedProjectId || !isPM) return;
      const res = await fetch(`/api/projects/${selectedProjectId}/pert`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceId: edge.source,
          targetId: edge.target,
          action: "disconnect",
        }),
      });
      if (res.ok) {
        toast.success("Dependency removed & Critical Path recalculated");
        await loadPERT();
      }
    },
    [selectedProjectId, isPM, loadPERT]
  );

  const saveCustomDuration = async (val: number | null) => {
    if (!selectedProjectId) return;
    const res = await fetch(`/api/projects/${selectedProjectId}/pert`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectDuration: val }),
    });
    if (res.ok) {
      toast.success(
        val === null
          ? "Reset to CPM calculated duration"
          : `Expected Project Duration updated to ${val} days`
      );
      setDurationDialogOpen(false);
      await loadPERT();
    }
  };

  const openEditDialog = (act: PERTActivityItem) => {
    setEditingAct(act);
    setEditName(act.name);
    setEditO(String(act.optimisticTime));
    setEditM(String(act.mostLikelyTime));
    setEditP(String(act.pessimisticTime));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !editingAct) return;
    const res = await fetch(`/api/projects/${selectedProjectId}/pert`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        activityId: editingAct.id,
        name: editName,
        optimisticTime: Number(editO),
        mostLikelyTime: Number(editM),
        pessimisticTime: Number(editP),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Failed to update activity");
      return;
    }
    toast.success("Activity updated & Critical Path recalculated");
    setEditingAct(null);
    await loadPERT();
  };

  const openAddDialog = () => {
    const used = new Set(activities.map((a) => a.code.toUpperCase()));
    let nextCode = "A";
    for (let i = 0; i < 26; i++) {
      const candidate = String.fromCharCode(65 + i);
      if (!used.has(candidate)) {
        nextCode = candidate;
        break;
      }
    }
    setCode(nextCode);
    setName("");
    setSelectedPreds([]);
    setAddOpen(true);
  };

  if (!selectedProjectId) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Select a project to view PERT &amp; Critical Path analysis.
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            PERT &amp; Critical Path Method (CPM)
          </h1>
          <p className="text-xs text-muted-foreground">
            Three-point estimation (O, M, P), forward/backward pass scheduling,
            total float, and critical path network.
          </p>
        </div>
        {isPM && (
          <Button size="sm" onClick={openAddDialog}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add Activity
          </Button>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-1 flex flex-row items-center justify-between">
            <CardTitle className="text-xs text-muted-foreground font-medium">
              Expected Project Duration
            </CardTitle>
            {isPM && (
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                title="Edit Expected Project Duration"
                onClick={() => {
                  setCustomDuration(String(projectDuration));
                  setDurationDialogOpen(true);
                }}
              >
                <Edit2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{projectDuration} days</div>
            {isOverridden && (
              <div className="text-[11px] text-muted-foreground mt-0.5">
                CPM calculated: {calculatedDuration} days
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-muted-foreground font-medium">
              Critical Path
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm font-mono font-semibold text-red-600 dark:text-red-400">
            {criticalPathCodes.length > 0
              ? criticalPathCodes.join(" → ")
              : "—"}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-muted-foreground font-medium">
              Path Variance (σ²)
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {projectVariance.toFixed(2)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-muted-foreground font-medium">
              Standard Deviation (σ)
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {Math.sqrt(projectVariance).toFixed(2)} days
          </CardContent>
        </Card>
      </div>

      {/* Activity-on-Node Network Diagram */}
      <Card className="h-[420px] w-full overflow-hidden">
        {flowNodes.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            No PERT activities yet. Click &ldquo;Add Activity&rdquo; to build
            your network diagram.
          </div>
        ) : (
          <ReactFlow
            key={flowNodes.map((n) => n.id).join("-")}
            nodes={flowNodes}
            edges={flowEdges}
            nodeTypes={nodeTypes}
            nodesConnectable={isPM}
            onConnect={handleConnect}
            onEdgeClick={handleEdgeClick}
            fitView
            fitViewOptions={{ padding: 0.2 }}
          >
            <Background gap={16} size={1} />
            <Controls />
          </ReactFlow>
        )}
      </Card>

      {/* Academic Calculation Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">
            PERT / CPM Calculation Table (Time Unit: Days)
          </CardTitle>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="p-3 font-medium">Code</th>
                <th className="p-3 font-medium">Activity</th>
                <th className="p-3 font-medium">Predecessors</th>
                <th className="p-3 font-medium">O</th>
                <th className="p-3 font-medium">M</th>
                <th className="p-3 font-medium">P</th>
                <th className="p-3 font-medium">Te = (O+4M+P)/6</th>
                <th className="p-3 font-medium">Var ((P-O)/6)²</th>
                <th className="p-3 font-medium">ES</th>
                <th className="p-3 font-medium">EF</th>
                <th className="p-3 font-medium">LS</th>
                <th className="p-3 font-medium">LF</th>
                <th className="p-3 font-medium">Float</th>
                <th className="p-3 font-medium">Critical</th>
                {isPM && <th className="p-3 font-medium text-right">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {activities.map((a) => (
                <tr
                  key={a.id}
                  className={cn(
                    "border-b border-border last:border-0",
                    a.isCritical && "bg-red-500/5"
                  )}
                >
                  <td className="p-3 font-mono font-bold">{a.code}</td>
                  <td className="p-3 font-medium">{a.name}</td>
                  <td className="p-3 font-mono text-muted-foreground">
                    {a.dependencies.length > 0
                      ? a.dependencies.map((d) => d.predecessor.code).join(", ")
                      : "—"}
                  </td>
                  <td className="p-3">{a.optimisticTime}</td>
                  <td className="p-3">{a.mostLikelyTime}</td>
                  <td className="p-3">{a.pessimisticTime}</td>
                  <td className="p-3 font-semibold">{a.expectedTime}</td>
                  <td className="p-3">{a.variance}</td>
                  <td className="p-3">{a.earliestStart}</td>
                  <td className="p-3">{a.earliestFinish}</td>
                  <td className="p-3">{a.latestStart}</td>
                  <td className="p-3">{a.latestFinish}</td>
                  <td className="p-3 font-mono">{a.totalFloat}</td>
                  <td className="p-3">
                    {a.isCritical ? (
                      <Badge variant="destructive">Yes</Badge>
                    ) : (
                      <Badge variant="secondary">No</Badge>
                    )}
                  </td>
                  {isPM && (
                    <td className="p-3 text-right space-x-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        title="Edit activity estimates"
                        onClick={() => openEditDialog(a)}
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive"
                        onClick={() => handleDelete(a.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Edit Expected Project Duration Dialog */}
      <Dialog open={durationDialogOpen} onOpenChange={setDurationDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Expected Project Duration</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveCustomDuration(Number(customDuration) || 0);
            }}
            className="space-y-3"
          >
            <div className="space-y-1">
              <Label>Expected Project Duration (Days)</Label>
              <Input
                type="number"
                step="0.01"
                min={0}
                value={customDuration}
                onChange={(e) => setCustomDuration(e.target.value)}
                required
              />
              <p className="text-[11px] text-muted-foreground">
                CPM calculated duration from activities: {calculatedDuration}{" "}
                days
              </p>
            </div>
            <DialogFooter>
              {isOverridden && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => saveCustomDuration(null)}
                >
                  Reset to CPM ({calculatedDuration}d)
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => setDurationDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Save Duration</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit PERT Activity Dialog */}
      <Dialog
        open={Boolean(editingAct)}
        onOpenChange={(open) => !open && setEditingAct(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Edit PERT Activity {editingAct?.code}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveEdit} className="space-y-3">
            <div className="space-y-1">
              <Label>Activity Name</Label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Optimistic (O)</Label>
                <Input
                  type="number"
                  step="0.5"
                  min={0}
                  value={editO}
                  onChange={(e) => setEditO(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Most Likely (M)</Label>
                <Input
                  type="number"
                  step="0.5"
                  min={0}
                  value={editM}
                  onChange={(e) => setEditM(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Pessimistic (P)</Label>
                <Input
                  type="number"
                  step="0.5"
                  min={0}
                  value={editP}
                  onChange={(e) => setEditP(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingAct(null)}
              >
                Cancel
              </Button>
              <Button type="submit">Save &amp; Recalculate</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add PERT Activity Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add PERT Activity</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAdd} className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Code</Label>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="H"
                  required
                />
              </div>
              <div className="space-y-1 col-span-2">
                <Label>Activity Name</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Security Audit"
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Optimistic (O)</Label>
                <Input
                  type="number"
                  step="0.5"
                  min={0}
                  value={oTime}
                  onChange={(e) => setOTime(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Most Likely (M)</Label>
                <Input
                  type="number"
                  step="0.5"
                  min={0}
                  value={mTime}
                  onChange={(e) => setMTime(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Pessimistic (P)</Label>
                <Input
                  type="number"
                  step="0.5"
                  min={0}
                  value={pTime}
                  onChange={(e) => setPTime(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Predecessor Activities</Label>
              <div className="flex flex-wrap gap-2 rounded-md border border-border p-2 max-h-32 overflow-y-auto">
                {activities.map((a) => {
                  const checked = selectedPreds.includes(a.id);
                  return (
                    <button
                      type="button"
                      key={a.id}
                      onClick={() =>
                        setSelectedPreds((prev) =>
                          checked
                            ? prev.filter((id) => id !== a.id)
                            : [...prev, a.id]
                        )
                      }
                      className={cn(
                        "rounded border px-2 py-1 text-xs cursor-pointer",
                        checked
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-card border-border"
                      )}
                    >
                      {a.code}: {a.name}
                    </button>
                  );
                })}
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Add &amp; Calculate</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
