"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Flag, Plus, Trash2 } from "lucide-react";
import { useProject } from "@/components/project-context";
import { cn, formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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

interface MilestoneItem {
  id: string;
  name: string;
  description: string | null;
  targetDate: string;
  status: "UPCOMING" | "IN_PROGRESS" | "COMPLETED" | "OVERDUE";
  deliverables: string | null;
  sdlcPhase: { id: string; name: string } | null;
  owner: { id: string; name: string } | null;
}

export default function MilestonesPage() {
  const { selectedProjectId, selectedProject } = useProject();
  const [milestones, setMilestones] = useState<MilestoneItem[]>([]);
  const [phases, setPhases] = useState<Array<{ id: string; name: string }>>([]);
  const [members, setMembers] = useState<Array<{ id: string; name: string }>>(
    []
  );
  const [createOpen, setCreateOpen] = useState(false);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [sdlcPhaseId, setSdlcPhaseId] = useState("NONE");
  const [ownerId, setOwnerId] = useState("NONE");
  const [deliverables, setDeliverables] = useState("");

  const isPM = selectedProject?.userRole === "PROJECT_MANAGER";

  const loadMilestones = useCallback(async () => {
    if (!selectedProjectId) return;
    const res = await fetch(`/api/projects/${selectedProjectId}/milestones`);
    if (res.ok) {
      const data = await res.json();
      setMilestones(data.milestones ?? []);
      setPhases(data.phases ?? []);
      setMembers(data.members ?? []);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    loadMilestones();
  }, [loadMilestones]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    const res = await fetch(`/api/projects/${selectedProjectId}/milestones`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        description,
        targetDate,
        sdlcPhaseId: sdlcPhaseId === "NONE" ? null : sdlcPhaseId,
        ownerId: ownerId === "NONE" ? null : ownerId,
        deliverables,
      }),
    });
    if (res.ok) {
      toast.success("Milestone created");
      setCreateOpen(false);
      setName("");
      setDescription("");
      setDeliverables("");
      await loadMilestones();
    } else {
      const d = await res.json();
      toast.error(d.error ?? "Failed to create milestone");
    }
  };

  const toggleComplete = async (m: MilestoneItem) => {
    if (!selectedProjectId || !isPM) return;
    const next = m.status === "COMPLETED" ? "IN_PROGRESS" : "COMPLETED";
    const res = await fetch(`/api/projects/${selectedProjectId}/milestones`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ milestoneId: m.id, status: next }),
    });
    if (res.ok) {
      toast.success(`Milestone marked ${next.replace("_", " ")}`);
      await loadMilestones();
    }
  };

  const handleDelete = async (id: string) => {
    if (!selectedProjectId) return;
    const res = await fetch(
      `/api/projects/${selectedProjectId}/milestones?milestoneId=${id}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      toast.success("Milestone deleted");
      await loadMilestones();
    }
  };

  if (!selectedProjectId) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Select a project to manage milestones.
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Milestones</h1>
          <p className="text-xs text-muted-foreground">
            Track key project checkpoints, deliverables, and phase sign-offs.
          </p>
        </div>
        {isPM && (
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            New Milestone
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {milestones.map((m) => {
          const isOverdue =
            new Date(m.targetDate) < new Date() && m.status !== "COMPLETED";
          return (
            <Card
              key={m.id}
              className={cn(
                "p-4 space-y-3",
                isOverdue && "border-destructive/50"
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Flag
                    className={cn(
                      "h-4 w-4 shrink-0",
                      m.status === "COMPLETED"
                        ? "text-emerald-500"
                        : isOverdue
                          ? "text-destructive"
                          : "text-primary"
                    )}
                  />
                  <h3 className="text-sm font-semibold">{m.name}</h3>
                </div>
                <Badge
                  variant={
                    m.status === "COMPLETED"
                      ? "success"
                      : isOverdue
                        ? "destructive"
                        : "info"
                  }
                >
                  {isOverdue ? "OVERDUE" : m.status}
                </Badge>
              </div>

              <p className="text-xs text-muted-foreground">
                {m.description || "No description"}
              </p>

              <div className="text-xs space-y-1 border-t border-border pt-2">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Target Date:</span>
                  <span className="font-medium">{formatDate(m.targetDate)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">SDLC Phase:</span>
                  <span>{m.sdlcPhase?.name ?? "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Owner:</span>
                  <span>{m.owner?.name ?? "Unassigned"}</span>
                </div>
              </div>

              {isPM && (
                <div className="flex items-center justify-between pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => toggleComplete(m)}
                  >
                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                    {m.status === "COMPLETED" ? "Reopen" : "Complete"}
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-destructive"
                    onClick={() => handleDelete(m.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Milestone</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <Label>Milestone Name</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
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
                <Label>Target Date</Label>
                <Input
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  required
                />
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
                <Label>Responsible Member</Label>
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
                <Label>Deliverables</Label>
                <Input
                  value={deliverables}
                  onChange={(e) => setDeliverables(e.target.value)}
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
              <Button type="submit">Create Milestone</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
