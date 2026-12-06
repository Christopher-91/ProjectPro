"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  Controls,
  Edge,
  Handle,
  MiniMap,
  Node,
  NodeProps,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { toPng } from "html-to-image";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronRight,
  Download,
  Edit2,
  GitBranch,
  LayoutList,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useProject } from "@/components/project-context";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

interface WBSNodeItem {
  id: string;
  parentId: string | null;
  sdlcPhaseId: string | null;
  ownerId: string | null;
  wbsCode: string;
  title: string;
  description: string | null;
  level: number;
  sortOrder: number;
  estimatedHours: number;
  estimatedCost: number;
  deadline: string | null;
  completionPercentage: number;
  owner: { id: string; name: string } | null;
  sdlcPhase: { id: string; name: string } | null;
  _count: { tasks: number; children: number };
}

interface WBSFlowData extends Record<string, unknown> {
  node: WBSNodeItem;
  currency: string;
  isPM: boolean;
  collapsed: boolean;
  hasChildren: boolean;
  onToggleCollapse: (id: string) => void;
  onAddChild: (parentId: string) => void;
  onEdit: (node: WBSNodeItem) => void;
}

function WBSFlowNode({ data }: NodeProps<Node<WBSFlowData>>) {
  const {
    node,
    currency,
    isPM,
    collapsed,
    hasChildren,
    onToggleCollapse,
    onAddChild,
    onEdit,
  } = data;

  return (
    <div className="w-60 rounded-lg border border-border bg-card p-3 shadow-sm text-card-foreground">
      <Handle type="target" position={Position.Top} className="!bg-primary" />
      <div className="flex items-center justify-between gap-1 mb-1">
        <Badge variant="info" className="font-mono text-[10px] px-1.5 py-0">
          {node.wbsCode}
        </Badge>
        <div className="flex items-center gap-0.5">
          {hasChildren && (
            <button
              onClick={() => onToggleCollapse(node.id)}
              className="rounded p-0.5 hover:bg-secondary cursor-pointer"
              title={collapsed ? "Expand" : "Collapse"}
            >
              {collapsed ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          {isPM && (
            <>
              <button
                onClick={() => onAddChild(node.id)}
                className="rounded p-0.5 hover:bg-secondary cursor-pointer"
                title="Add child node"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => onEdit(node)}
                className="rounded p-0.5 hover:bg-secondary cursor-pointer"
                title="Edit node"
              >
                <Edit2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      <div className="text-xs font-semibold line-clamp-2">{node.title}</div>

      <div className="mt-2 space-y-1">
        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
          <span>{node.owner?.name ?? "Unassigned"}</span>
          <span className="font-medium text-foreground">
            {Math.round(node.completionPercentage)}%
          </span>
        </div>
        <Progress value={node.completionPercentage} className="h-1.5" />
      </div>

      <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground border-t border-border pt-1.5">
        <span>{node.estimatedHours}h</span>
        <span>{formatCurrency(node.estimatedCost, currency)}</span>
      </div>
      <Handle type="source" position={Position.Bottom} className="!bg-primary" />
    </div>
  );
}

const nodeTypes = { wbsNode: WBSFlowNode };

function layoutWBSTree(
  nodes: WBSNodeItem[],
  collapsedIds: Set<string>,
  currency: string,
  isPM: boolean,
  onToggleCollapse: (id: string) => void,
  onAddChild: (parentId: string) => void,
  onEdit: (node: WBSNodeItem) => void
): { flowNodes: Node<WBSFlowData>[]; flowEdges: Edge[] } {
  if (nodes.length === 0) return { flowNodes: [], flowEdges: [] };

  const childrenMap = new Map<string | null, WBSNodeItem[]>();
  for (const n of nodes) {
    const key = n.parentId ?? null;
    const list = childrenMap.get(key) ?? [];
    list.push(n);
    childrenMap.set(key, list);
  }

  const NODE_WIDTH = 260;
  const H_GAP = 32;
  const V_GAP = 165;

  const widthCache = new Map<string, number>();
  function getSubtreeWidth(id: string): number {
    if (widthCache.has(id)) return widthCache.get(id)!;
    const children = collapsedIds.has(id) ? [] : childrenMap.get(id) ?? [];
    if (children.length === 0) {
      widthCache.set(id, NODE_WIDTH);
      return NODE_WIDTH;
    }
    const total =
      children.reduce((s, c) => s + getSubtreeWidth(c.id), 0) +
      (children.length - 1) * H_GAP;
    const w = Math.max(NODE_WIDTH, total);
    widthCache.set(id, w);
    return w;
  }

  const flowNodes: Node<WBSFlowData>[] = [];
  const flowEdges: Edge[] = [];

  function placeNode(node: WBSNodeItem, xCenter: number, y: number) {
    const allChildren = childrenMap.get(node.id) ?? [];
    flowNodes.push({
      id: node.id,
      type: "wbsNode",
      position: { x: xCenter - NODE_WIDTH / 2, y },
      data: {
        node,
        currency,
        isPM,
        collapsed: collapsedIds.has(node.id),
        hasChildren: allChildren.length > 0,
        onToggleCollapse,
        onAddChild,
        onEdit,
      },
    });

    if (collapsedIds.has(node.id)) return;

    const totalW =
      allChildren.reduce((s, c) => s + getSubtreeWidth(c.id), 0) +
      Math.max(0, allChildren.length - 1) * H_GAP;
    let cursorX = xCenter - totalW / 2;

    for (const child of allChildren) {
      const cw = getSubtreeWidth(child.id);
      const childCenter = cursorX + cw / 2;
      flowEdges.push({
        id: `${node.id}-${child.id}`,
        source: node.id,
        target: child.id,
        type: "smoothstep",
      });
      placeNode(child, childCenter, y + V_GAP);
      cursorX += cw + H_GAP;
    }
  }

  const roots = childrenMap.get(null) ?? [];
  let rootCursor = 0;
  for (const r of roots) {
    const rw = getSubtreeWidth(r.id);
    placeNode(r, rootCursor + rw / 2, 0);
    rootCursor += rw + H_GAP;
  }

  return { flowNodes, flowEdges };
}

function WBSContent() {
  const { selectedProjectId, selectedProject } = useProject();
  const { fitView } = useReactFlow();
  const flowRef = useRef<HTMLDivElement>(null);

  const [nodes, setNodes] = useState<WBSNodeItem[]>([]);
  const [phases, setPhases] = useState<Array<{ id: string; name: string }>>([]);
  const [members, setMembers] = useState<Array<{ id: string; name: string }>>(
    []
  );
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingNode, setEditingNode] = useState<WBSNodeItem | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [parentId, setParentId] = useState<string>("NONE");
  const [sdlcPhaseId, setSdlcPhaseId] = useState<string>("NONE");
  const [ownerId, setOwnerId] = useState<string>("NONE");
  const [estimatedHours, setEstimatedHours] = useState("16");
  const [estimatedCost, setEstimatedCost] = useState("20000");
  const [deadline, setDeadline] = useState("");

  const isPM = selectedProject?.userRole === "PROJECT_MANAGER";
  const currency = selectedProject?.currency ?? "INR";

  const loadWBS = useCallback(async () => {
    if (!selectedProjectId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${selectedProjectId}/wbs`);
      if (res.ok) {
        const data = await res.json();
        setNodes(data.nodes ?? []);
        setPhases(data.phases ?? []);
        setMembers(data.members ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    loadWBS();
  }, [loadWBS]);

  const openAddDialog = useCallback((pId?: string) => {
    setEditingNode(null);
    setTitle("");
    setDescription("");
    setParentId(pId ?? "NONE");
    setSdlcPhaseId("NONE");
    setOwnerId("NONE");
    setEstimatedHours("16");
    setEstimatedCost("15000");
    setDeadline("");
    setDialogOpen(true);
  }, []);

  const openEditDialog = useCallback((node: WBSNodeItem) => {
    setEditingNode(node);
    setTitle(node.title);
    setDescription(node.description ?? "");
    setParentId(node.parentId ?? "NONE");
    setSdlcPhaseId(node.sdlcPhaseId ?? "NONE");
    setOwnerId(node.ownerId ?? "NONE");
    setEstimatedHours(String(node.estimatedHours));
    setEstimatedCost(String(node.estimatedCost));
    setDeadline(node.deadline ? node.deadline.split("T")[0] : "");
    setDialogOpen(true);
  }, []);

  const toggleCollapse = useCallback((id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const { flowNodes, flowEdges } = useMemo(
    () =>
      layoutWBSTree(
        nodes,
        collapsedIds,
        currency,
        isPM,
        toggleCollapse,
        openAddDialog,
        openEditDialog
      ),
    [
      nodes,
      collapsedIds,
      currency,
      isPM,
      toggleCollapse,
      openAddDialog,
      openEditDialog,
    ]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !title.trim()) return;

    const payload = {
      title,
      description,
      parentId: parentId === "NONE" ? null : parentId,
      sdlcPhaseId: sdlcPhaseId === "NONE" ? null : sdlcPhaseId,
      ownerId: ownerId === "NONE" ? null : ownerId,
      estimatedHours: Number(estimatedHours) || 0,
      estimatedCost: Number(estimatedCost) || 0,
      deadline: deadline || null,
    };

    const res = await fetch(`/api/projects/${selectedProjectId}/wbs`, {
      method: editingNode ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        editingNode ? { nodeId: editingNode.id, ...payload } : payload
      ),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Failed to save WBS node");
      return;
    }
    toast.success(
      editingNode
        ? "WBS node updated & numbering recalculated"
        : "WBS node added & numbering recalculated"
    );
    setDialogOpen(false);
    await loadWBS();
  };

  const handleDelete = async () => {
    if (!selectedProjectId || !deleteId) return;
    const res = await fetch(
      `/api/projects/${selectedProjectId}/wbs?nodeId=${deleteId}`,
      { method: "DELETE" }
    );
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Failed to delete WBS node");
      return;
    }
    toast.success("WBS node deleted & numbering recalculated");
    setDeleteId(null);
    await loadWBS();
  };

  const handleExportImage = async () => {
    if (!flowRef.current) return;
    try {
      const dataUrl = await toPng(flowRef.current, {
        backgroundColor: "#ffffff",
        pixelRatio: 2,
      });
      const link = document.createElement("a");
      link.download = `${selectedProject?.name ?? "wbs"}-diagram.png`;
      link.href = dataUrl;
      link.click();
      toast.success("WBS diagram exported as PNG");
    } catch {
      toast.error("Failed to export WBS image");
    }
  };

  if (!selectedProjectId) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Select a project to view and edit its Work Breakdown Structure.
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Work Breakdown Structure (WBS)
          </h1>
          <p className="text-xs text-muted-foreground">
            Hierarchical project decomposition following the 100% rule with
            automatic WBS numbering.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fitView({ padding: 0.2, duration: 300 })}
          >
            <Sparkles className="mr-1.5 h-3.5 w-3.5" />
            Auto-Arrange
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportImage}>
            <Download className="mr-1.5 h-3.5 w-3.5" />
            Export PNG
          </Button>
          {isPM && (
            <Button
              size="sm"
              onClick={() => openAddDialog(nodes[0]?.id ?? undefined)}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Add WBS Node
            </Button>
          )}
        </div>
      </div>

      <Tabs defaultValue="diagram">
        <TabsList>
          <TabsTrigger value="diagram">
            <GitBranch className="mr-1.5 h-3.5 w-3.5" />
            Interactive Tree Diagram
          </TabsTrigger>
          <TabsTrigger value="table">
            <LayoutList className="mr-1.5 h-3.5 w-3.5" />
            Hierarchical Table View
          </TabsTrigger>
        </TabsList>

        <TabsContent value="diagram">
          <Card className="h-[620px] w-full overflow-hidden" ref={flowRef}>
            {loading ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                Loading WBS hierarchy...
              </div>
            ) : (
              <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                nodeTypes={nodeTypes}
                fitView
                fitViewOptions={{ padding: 0.2 }}
                nodesDraggable={false}
              >
                <Background gap={16} size={1} />
                <Controls />
                <MiniMap zoomable pannable />
              </ReactFlow>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="table">
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="p-3 font-medium">WBS Code</th>
                    <th className="p-3 font-medium">Deliverable / Work Package</th>
                    <th className="p-3 font-medium">SDLC Phase</th>
                    <th className="p-3 font-medium">Owner</th>
                    <th className="p-3 font-medium">Est. Hours</th>
                    <th className="p-3 font-medium">Est. Cost</th>
                    <th className="p-3 font-medium">Deadline</th>
                    <th className="p-3 font-medium">Progress</th>
                    {isPM && <th className="p-3 font-medium text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {nodes.map((n) => (
                    <tr
                      key={n.id}
                      className="border-b border-border last:border-0 hover:bg-muted/30"
                    >
                      <td className="p-3 font-mono font-semibold text-primary">
                        {n.wbsCode}
                      </td>
                      <td
                        className="p-3 font-medium"
                        style={{ paddingLeft: `${(n.level - 1) * 18 + 12}px` }}
                      >
                        {n.title}
                      </td>
                      <td className="p-3 text-muted-foreground">
                        {n.sdlcPhase?.name ?? "—"}
                      </td>
                      <td className="p-3">{n.owner?.name ?? "Unassigned"}</td>
                      <td className="p-3">{n.estimatedHours}h</td>
                      <td className="p-3">
                        {formatCurrency(n.estimatedCost, currency)}
                      </td>
                      <td className="p-3">{formatDate(n.deadline)}</td>
                      <td className="p-3 w-32">
                        <div className="flex items-center gap-2">
                          <Progress
                            value={n.completionPercentage}
                            className="h-1.5"
                          />
                          <span>{Math.round(n.completionPercentage)}%</span>
                        </div>
                      </td>
                      {isPM && (
                        <td className="p-3 text-right space-x-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => openAddDialog(n.id)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => openEditDialog(n)}
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                          {n.level > 1 && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-destructive"
                              onClick={() => setDeleteId(n.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Add / Edit WBS Node Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingNode ? `Edit WBS ${editingNode.wbsCode}` : "Add WBS Node"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-3">
            <div className="space-y-1">
              <Label>Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., 1.4.1 Frontend Development"
                required
              />
            </div>

            {(!editingNode || editingNode.level > 1) && (
              <div className="space-y-1">
                <Label>Parent WBS Node</Label>
                <Select value={parentId} onValueChange={setParentId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Root Level</SelectItem>
                    {nodes
                      .filter((n) => n.id !== editingNode?.id)
                      .map((n) => (
                        <SelectItem key={n.id} value={n.id}>
                          {n.wbsCode} — {n.title}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>SDLC Phase</Label>
                <Select value={sdlcPhaseId} onValueChange={setSdlcPhaseId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">None</SelectItem>
                    {phases.map((ph) => (
                      <SelectItem key={ph.id} value={ph.id}>
                        {ph.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label>Owner</Label>
                <Select value={ownerId} onValueChange={setOwnerId}>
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
                <Label>Estimated Hours</Label>
                <Input
                  type="number"
                  min={0}
                  value={estimatedHours}
                  onChange={(e) => setEstimatedHours(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label>Estimated Cost ({currency})</Label>
                <Input
                  type="number"
                  min={0}
                  value={estimatedCost}
                  onChange={(e) => setEstimatedCost(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Deadline</Label>
              <Input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label>Description</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Save Node</Button>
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
            <AlertDialogTitle>Delete WBS Node?</AlertDialogTitle>
            <AlertDialogDescription>
              This deletes the WBS node and its child work packages, and
              automatically recalculates sibling WBS codes.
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

export default function WBSPage() {
  return (
    <ReactFlowProvider>
      <WBSContent />
    </ReactFlowProvider>
  );
}
