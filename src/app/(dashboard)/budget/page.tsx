"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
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
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { useProject } from "@/components/project-context";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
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

interface ExpenseItem {
  id: string;
  category: string;
  description: string;
  estimatedAmount: number;
  amount: number;
  expenseDate: string;
  recordedBy: { id: string; name: string } | null;
}

interface BudgetSummary {
  totalBudget: number;
  actualExpenditure: number;
  estimatedExpenseTotal: number;
  remainingBudget: number;
  costVariance: number;
  utilizationPct: number;
  currency: string;
  isOverBudget: boolean;
}

export default function BudgetPage() {
  const { selectedProjectId, selectedProject } = useProject();
  const [summary, setSummary] = useState<BudgetSummary | null>(null);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [addOpen, setAddOpen] = useState(false);

  const [category, setCategory] = useState("Development");
  const [description, setDescription] = useState("");
  const [estimatedAmount, setEstimatedAmount] = useState("50000");
  const [amount, setAmount] = useState("45000");

  const isPM = selectedProject?.userRole === "PROJECT_MANAGER";

  const loadBudget = useCallback(async () => {
    if (!selectedProjectId) return;
    const res = await fetch(`/api/projects/${selectedProjectId}/budget`);
    if (res.ok) {
      const data = await res.json();
      setSummary(data.summary);
      setExpenses(data.expenses ?? []);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    loadBudget();
  }, [loadBudget]);

  const categoryChartData = useMemo(() => {
    const map = new Map<string, { category: string; Planned: number; Actual: number }>();
    for (const e of expenses) {
      const curr = map.get(e.category) ?? {
        category: e.category,
        Planned: 0,
        Actual: 0,
      };
      curr.Planned += e.estimatedAmount;
      curr.Actual += e.amount;
      map.set(e.category, curr);
    }
    return Array.from(map.values());
  }, [expenses]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    const res = await fetch(`/api/projects/${selectedProjectId}/budget`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category,
        description,
        estimatedAmount: Number(estimatedAmount) || 0,
        amount: Number(amount) || 0,
      }),
    });
    if (res.ok) {
      toast.success("Expense recorded");
      setAddOpen(false);
      setDescription("");
      await loadBudget();
    } else {
      const d = await res.json();
      toast.error(d.error ?? "Failed to record expense");
    }
  };

  const handleDelete = async (expenseId: string) => {
    if (!selectedProjectId) return;
    const res = await fetch(
      `/api/projects/${selectedProjectId}/budget?expenseId=${expenseId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      toast.success("Expense deleted");
      await loadBudget();
    }
  };

  if (!selectedProjectId || !summary) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Select a project to manage budgets and expenses.
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Budget &amp; Cost Management
          </h1>
          <p className="text-xs text-muted-foreground">
            Track planned vs. actual expenditure, cost variance, and category
            utilization ({summary.currency}).
          </p>
        </div>
        {isPM && (
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Record Expense
          </Button>
        )}
      </div>

      {summary.isOverBudget && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive font-medium">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          Budget Overrun Warning: Actual expenditure has exceeded the allocated
          project budget!
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-muted-foreground font-medium">
              Total Project Budget
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-bold">
            {formatCurrency(summary.totalBudget, summary.currency)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-muted-foreground font-medium">
              Actual Expenditure
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-bold">
            {formatCurrency(summary.actualExpenditure, summary.currency)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-muted-foreground font-medium">
              Remaining Budget
            </CardTitle>
          </CardHeader>
          <CardContent
            className={
              summary.remainingBudget < 0
                ? "text-xl font-bold text-destructive"
                : "text-xl font-bold text-emerald-600 dark:text-emerald-400"
            }
          >
            {formatCurrency(summary.remainingBudget, summary.currency)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs text-muted-foreground font-medium">
              Budget Utilisation
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="text-xl font-bold">{summary.utilizationPct}%</div>
            <Progress value={Math.min(100, summary.utilizationPct)} />
          </CardContent>
        </Card>
      </div>

      {/* Chart */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">
            Planned vs. Actual Expenditure by Category
          </CardTitle>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categoryChartData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="category" fontSize={11} />
              <YAxis fontSize={11} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              <Bar dataKey="Planned" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Actual" fill="#4f46e5" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Expense History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Expense Transaction History</CardTitle>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="p-3 font-medium">Date</th>
                <th className="p-3 font-medium">Category</th>
                <th className="p-3 font-medium">Description</th>
                <th className="p-3 font-medium">Estimated</th>
                <th className="p-3 font-medium">Actual</th>
                <th className="p-3 font-medium">Variance</th>
                <th className="p-3 font-medium">Recorded By</th>
                {isPM && <th className="p-3 font-medium text-right">Del</th>}
              </tr>
            </thead>
            <tbody>
              {expenses.map((e) => {
                const variance = e.estimatedAmount - e.amount;
                return (
                  <tr
                    key={e.id}
                    className="border-b border-border last:border-0"
                  >
                    <td className="p-3">{formatDate(e.expenseDate)}</td>
                    <td className="p-3">
                      <Badge variant="secondary">{e.category}</Badge>
                    </td>
                    <td className="p-3 font-medium">{e.description}</td>
                    <td className="p-3">
                      {formatCurrency(e.estimatedAmount, summary.currency)}
                    </td>
                    <td className="p-3 font-semibold">
                      {formatCurrency(e.amount, summary.currency)}
                    </td>
                    <td
                      className={
                        variance < 0
                          ? "p-3 text-destructive font-medium"
                          : "p-3 text-emerald-600 dark:text-emerald-400 font-medium"
                      }
                    >
                      {formatCurrency(variance, summary.currency)}
                    </td>
                    <td className="p-3">{e.recordedBy?.name ?? "—"}</td>
                    {isPM && (
                      <td className="p-3 text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive"
                          onClick={() => handleDelete(e.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Expense</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAdd} className="space-y-3">
            <div className="space-y-1">
              <Label>Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Infrastructure">Infrastructure</SelectItem>
                  <SelectItem value="Development">Development</SelectItem>
                  <SelectItem value="Design">Design</SelectItem>
                  <SelectItem value="Testing & QA">Testing &amp; QA</SelectItem>
                  <SelectItem value="Licensing">Licensing</SelectItem>
                  <SelectItem value="Operations">Operations</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Description</Label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Estimated Amount ({summary.currency})</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={estimatedAmount}
                  onChange={(e) => setEstimatedAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Actual Amount ({summary.currency})</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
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
              <Button type="submit">Save Expense</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
