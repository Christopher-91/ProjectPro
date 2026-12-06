"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { AlertTriangle, Plus, Trash2, Users } from "lucide-react";
import { useProject } from "@/components/project-context";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface MemberItem {
  id: string;
  role: string;
  responsibilities: string | null;
  allocatedHoursPerWeek: number;
  user: {
    id: string;
    name: string;
    email: string;
    jobTitle: string | null;
  };
  stats: {
    totalTasks: number;
    completedTasks: number;
    assignedHours: number;
    actualHours: number;
    overloaded: boolean;
  };
}

export default function TeamPage() {
  const { selectedProjectId, selectedProject } = useProject();
  const [members, setMembers] = useState<MemberItem[]>([]);
  const [addOpen, setAddOpen] = useState(false);

  const [email, setEmail] = useState("");
  const [role, setRole] = useState("TEAM_MEMBER");
  const [responsibilities, setResponsibilities] = useState("");
  const [allocatedHoursPerWeek, setAllocatedHoursPerWeek] = useState("40");

  const isPM = selectedProject?.userRole === "PROJECT_MANAGER";

  const loadTeam = useCallback(async () => {
    if (!selectedProjectId) return;
    const res = await fetch(`/api/projects/${selectedProjectId}/team`);
    if (res.ok) {
      const data = await res.json();
      setMembers(data.members ?? []);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    const res = await fetch(`/api/projects/${selectedProjectId}/team`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        role,
        responsibilities,
        allocatedHoursPerWeek: Number(allocatedHoursPerWeek) || 40,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Failed to add team member");
      return;
    }
    toast.success("Team member added");
    setAddOpen(false);
    setEmail("");
    setResponsibilities("");
    await loadTeam();
  };

  const handleRemove = async (memberId: string) => {
    if (!selectedProjectId) return;
    const res = await fetch(
      `/api/projects/${selectedProjectId}/team?memberId=${memberId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      toast.success("Member removed");
      await loadTeam();
    }
  };

  if (!selectedProjectId) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Select a project to manage team members and resource allocation.
      </Card>
    );
  }

  const chartData = members.map((m) => ({
    name: m.user.name.split(" ")[0],
    Capacity: m.allocatedHoursPerWeek * 2,
    Assigned: m.stats.assignedHours,
    Actual: m.stats.actualHours,
  }));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Team &amp; Resource Management
          </h1>
          <p className="text-xs text-muted-foreground">
            Manage project roles, weekly capacity, workload distribution, and
            overloaded resources.
          </p>
        </div>
        {isPM && (
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add Team Member
          </Button>
        )}
      </div>

      {/* Resource Allocation Chart */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            Resource Allocation vs. Assigned Effort (Hours)
          </CardTitle>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="name" fontSize={11} />
              <YAxis fontSize={11} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              <Bar dataKey="Capacity" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Assigned" fill="#4f46e5" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Actual" fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Team Members Table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="p-3 font-medium">Member</th>
                <th className="p-3 font-medium">Project Role</th>
                <th className="p-3 font-medium">Responsibilities</th>
                <th className="p-3 font-medium">Weekly Capacity</th>
                <th className="p-3 font-medium">Tasks (Done/Total)</th>
                <th className="p-3 font-medium">Workload Status</th>
                {isPM && <th className="p-3 font-medium text-right">Remove</th>}
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id} className="border-b border-border last:border-0">
                  <td className="p-3">
                    <div className="font-medium">{m.user.name}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {m.user.email} • {m.user.jobTitle}
                    </div>
                  </td>
                  <td className="p-3">
                    <Badge variant="outline">{m.role.replace("_", " ")}</Badge>
                  </td>
                  <td className="p-3 text-muted-foreground">
                    {m.responsibilities || "—"}
                  </td>
                  <td className="p-3">{m.allocatedHoursPerWeek}h / wk</td>
                  <td className="p-3">
                    {m.stats.completedTasks} / {m.stats.totalTasks} (
                    {m.stats.assignedHours}h open)
                  </td>
                  <td className="p-3">
                    {m.stats.overloaded ? (
                      <Badge variant="destructive">
                        <AlertTriangle className="mr-1 h-3 w-3" />
                        Overloaded
                      </Badge>
                    ) : (
                      <Badge variant="success">Balanced</Badge>
                    )}
                  </td>
                  {isPM && (
                    <td className="p-3 text-right">
                      {m.role !== "PROJECT_MANAGER" && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive"
                          onClick={() => handleRemove(m.id)}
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

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add / Invite Team Member</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAdd} className="space-y-3">
            <div className="space-y-1">
              <Label>User Email</Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="member@openpro.dev"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Project Role</Label>
                <Select value={role} onValueChange={setRole}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PROJECT_MANAGER">
                      Project Manager
                    </SelectItem>
                    <SelectItem value="TEAM_MEMBER">Team Member</SelectItem>
                    <SelectItem value="VIEWER">Viewer</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Weekly Hours</Label>
                <Input
                  type="number"
                  min={1}
                  max={80}
                  value={allocatedHoursPerWeek}
                  onChange={(e) => setAllocatedHoursPerWeek(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Responsibilities</Label>
              <Input
                value={responsibilities}
                onChange={(e) => setResponsibilities(e.target.value)}
                placeholder="e.g., Backend APIs & Database"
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
              <Button type="submit">Add Member</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
