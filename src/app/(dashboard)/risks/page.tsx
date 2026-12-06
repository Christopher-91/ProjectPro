"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { useProject } from "@/components/project-context";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

interface RiskItem {
  id: string;
  code: string;
  title: string;
  description: string | null;
  category: string;
  probability: number;
  impact: number;
  riskScore: number;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  mitigationStrategy: string | null;
  contingencyPlan: string | null;
  status: string;
  owner: { id: string; name: string } | null;
}

export default function RisksPage() {
  const { selectedProjectId, selectedProject } = useProject();
  const [risks, setRisks] = useState<RiskItem[]>([]);
  const [members, setMembers] = useState<Array<{ id: string; name: string }>>(
    []
  );
  const [selectedCell, setSelectedCell] = useState<{
    p: number;
    i: number;
  } | null>(null);
  const [severityFilter, setSeverityFilter] = useState("ALL");

  const [addOpen, setAddOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Technical");
  const [probability, setProbability] = useState("3");
  const [impact, setImpact] = useState("4");
  const [ownerId, setOwnerId] = useState("NONE");
  const [mitigationStrategy, setMitigationStrategy] = useState("");
  const [contingencyPlan, setContingencyPlan] = useState("");

  const isPM = selectedProject?.userRole === "PROJECT_MANAGER";

  const loadRisks = useCallback(async () => {
    if (!selectedProjectId) return;
    const res = await fetch(`/api/projects/${selectedProjectId}/risks`);
    if (res.ok) {
      const data = await res.json();
      setRisks(data.risks ?? []);
      setMembers(data.members ?? []);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    loadRisks();
  }, [loadRisks]);

  const filteredRisks = useMemo(() => {
    return risks.filter((r) => {
      if (selectedCell && (r.probability !== selectedCell.p || r.impact !== selectedCell.i)) {
        return false;
      }
      if (severityFilter !== "ALL" && r.severity !== severityFilter) {
        return false;
      }
      return true;
    });
  }, [risks, selectedCell, severityFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    const res = await fetch(`/api/projects/${selectedProjectId}/risks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        category,
        probability: Number(probability),
        impact: Number(impact),
        ownerId: ownerId === "NONE" ? null : ownerId,
        mitigationStrategy,
        contingencyPlan,
      }),
    });
    if (res.ok) {
      toast.success("Risk added to register");
      setAddOpen(false);
      setTitle("");
      setMitigationStrategy("");
      setContingencyPlan("");
      await loadRisks();
    } else {
      const d = await res.json();
      toast.error(d.error ?? "Failed to add risk");
    }
  };

  const updateStatus = async (riskId: string, status: string) => {
    if (!selectedProjectId) return;
    const res = await fetch(`/api/projects/${selectedProjectId}/risks`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ riskId, status }),
    });
    if (res.ok) {
      toast.success("Risk status updated");
      await loadRisks();
    }
  };

  const handleDelete = async (riskId: string) => {
    if (!selectedProjectId) return;
    const res = await fetch(
      `/api/projects/${selectedProjectId}/risks?riskId=${riskId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      toast.success("Risk deleted");
      await loadRisks();
    }
  };

  if (!selectedProjectId) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Select a project to view the risk register and 5×5 matrix.
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Risk Management
          </h1>
          <p className="text-xs text-muted-foreground">
            Interactive 5×5 Risk Assessment Matrix (Score = Probability × Impact)
            and mitigation tracking.
          </p>
        </div>
        {isPM && (
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Log Risk
          </Button>
        )}
      </div>

      {/* 5x5 Matrix + Filters */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm">
              5×5 Risk Assessment Matrix (Click a cell to filter)
            </CardTitle>
            {selectedCell && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setSelectedCell(null)}
              >
                Clear Cell Filter
              </Button>
            )}
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-6 gap-1.5 text-center text-[11px]">
              <div className="font-medium text-muted-foreground flex items-center justify-center">
                P \ I
              </div>
              {[1, 2, 3, 4, 5].map((imp) => (
                <div key={imp} className="font-semibold py-1">
                  Impact {imp}
                </div>
              ))}

              {[5, 4, 3, 2, 1].map((prob) => (
                <React.Fragment key={prob}>
                  <div className="font-semibold flex items-center justify-center">
                    Prob {prob}
                  </div>
                  {[1, 2, 3, 4, 5].map((imp) => {
                    const score = prob * imp;
                    const count = risks.filter(
                      (r) => r.probability === prob && r.impact === imp
                    ).length;
                    const isSelected =
                      selectedCell?.p === prob && selectedCell?.i === imp;
                    const bg =
                      score >= 17
                        ? "bg-red-500/20 border-red-500/40 text-red-700 dark:text-red-300"
                        : score >= 10
                          ? "bg-orange-500/20 border-orange-500/40 text-orange-700 dark:text-orange-300"
                          : score >= 5
                            ? "bg-amber-500/20 border-amber-500/40 text-amber-700 dark:text-amber-300"
                            : "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300";

                    return (
                      <button
                        key={`${prob}-${imp}`}
                        onClick={() =>
                          setSelectedCell(
                            isSelected ? null : { p: prob, i: imp }
                          )
                        }
                        className={cn(
                          "rounded-md border p-2 transition-all cursor-pointer flex flex-col items-center justify-center h-12",
                          bg,
                          isSelected && "ring-2 ring-primary"
                        )}
                      >
                        <span className="font-mono font-bold">{score}</span>
                        {count > 0 && (
                          <span className="text-[10px] font-semibold">
                            {count} risk{count > 1 ? "s" : ""}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Severity Legend &amp; Filter</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span>Low (1–4)</span>
                <Badge variant="success">
                  {risks.filter((r) => r.severity === "LOW").length}
                </Badge>
              </div>
              <div className="flex justify-between">
                <span>Medium (5–9)</span>
                <Badge variant="warning">
                  {risks.filter((r) => r.severity === "MEDIUM").length}
                </Badge>
              </div>
              <div className="flex justify-between">
                <span>High (10–16)</span>
                <Badge variant="warning">
                  {risks.filter((r) => r.severity === "HIGH").length}
                </Badge>
              </div>
              <div className="flex justify-between">
                <span>Critical (17–25)</span>
                <Badge variant="destructive">
                  {risks.filter((r) => r.severity === "CRITICAL").length}
                </Badge>
              </div>
            </div>
            <div className="pt-2 border-t border-border space-y-1">
              <Label>Filter by Severity</Label>
              <Select value={severityFilter} onValueChange={setSeverityFilter}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Severities</SelectItem>
                  <SelectItem value="CRITICAL">Critical</SelectItem>
                  <SelectItem value="HIGH">High</SelectItem>
                  <SelectItem value="MEDIUM">Medium</SelectItem>
                  <SelectItem value="LOW">Low</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Risk Register Table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="p-3 font-medium">ID</th>
                <th className="p-3 font-medium">Risk Title &amp; Mitigation</th>
                <th className="p-3 font-medium">Category</th>
                <th className="p-3 font-medium">P × I = Score</th>
                <th className="p-3 font-medium">Severity</th>
                <th className="p-3 font-medium">Owner</th>
                <th className="p-3 font-medium">Status</th>
                {isPM && <th className="p-3 font-medium text-right">Del</th>}
              </tr>
            </thead>
            <tbody>
              {filteredRisks.map((r) => (
                <tr key={r.id} className="border-b border-border last:border-0">
                  <td className="p-3 font-mono font-semibold">{r.code}</td>
                  <td className="p-3 max-w-xs">
                    <div className="font-medium">{r.title}</div>
                    {r.mitigationStrategy && (
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        Mitigation: {r.mitigationStrategy}
                      </div>
                    )}
                  </td>
                  <td className="p-3">{r.category}</td>
                  <td className="p-3 font-mono">
                    {r.probability} × {r.impact} ={" "}
                    <span className="font-bold">{r.riskScore}</span>
                  </td>
                  <td className="p-3">
                    <Badge
                      variant={
                        r.severity === "CRITICAL"
                          ? "destructive"
                          : r.severity === "HIGH" || r.severity === "MEDIUM"
                            ? "warning"
                            : "success"
                      }
                    >
                      {r.severity}
                    </Badge>
                  </td>
                  <td className="p-3">{r.owner?.name ?? "Unassigned"}</td>
                  <td className="p-3">
                    {isPM ? (
                      <Select
                        value={r.status}
                        onValueChange={(val) => updateStatus(r.id, val)}
                      >
                        <SelectTrigger className="h-7 w-28 text-[11px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="IDENTIFIED">Identified</SelectItem>
                          <SelectItem value="MITIGATING">Mitigating</SelectItem>
                          <SelectItem value="MONITORING">Monitoring</SelectItem>
                          <SelectItem value="RESOLVED">Resolved</SelectItem>
                          <SelectItem value="OCCURRED">Occurred</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <Badge variant="outline">{r.status}</Badge>
                    )}
                  </td>
                  {isPM && (
                    <td className="p-3 text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive"
                        onClick={() => handleDelete(r.id)}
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

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Log Project Risk</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <Label>Risk Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Category</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Technical">Technical</SelectItem>
                    <SelectItem value="Schedule">Schedule</SelectItem>
                    <SelectItem value="Budget">Budget</SelectItem>
                    <SelectItem value="Security">Security</SelectItem>
                    <SelectItem value="Resource">Resource</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Risk Owner</Label>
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
                <Label>Probability (1–5)</Label>
                <Input
                  type="number"
                  min={1}
                  max={5}
                  value={probability}
                  onChange={(e) => setProbability(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Impact (1–5)</Label>
                <Input
                  type="number"
                  min={1}
                  max={5}
                  value={impact}
                  onChange={(e) => setImpact(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Mitigation Strategy</Label>
              <Textarea
                value={mitigationStrategy}
                onChange={(e) => setMitigationStrategy(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Contingency Plan</Label>
              <Textarea
                value={contingencyPlan}
                onChange={(e) => setContingencyPlan(e.target.value)}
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
              <Button type="submit">Log Risk</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
