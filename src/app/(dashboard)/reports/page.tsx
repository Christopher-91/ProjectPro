"use client";

import React, { useEffect, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";
import { Download, FileSpreadsheet, Printer } from "lucide-react";
import { useProject } from "@/components/project-context";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type ReportType =
  | "STATUS"
  | "SDLC"
  | "WBS"
  | "TASKS"
  | "TEAM"
  | "RISKS"
  | "BUDGET"
  | "SCHEDULE"
  | "PERT";

const REPORT_OPTIONS: Array<{ value: ReportType; label: string }> = [
  { value: "STATUS", label: "Project Status Report" },
  { value: "SDLC", label: "SDLC Progress Report" },
  { value: "WBS", label: "Work Breakdown Structure Report" },
  { value: "TASKS", label: "Task Completion Report" },
  { value: "TEAM", label: "Team Performance Report" },
  { value: "RISKS", label: "Risk Assessment Report" },
  { value: "BUDGET", label: "Budget Utilisation Report" },
  { value: "SCHEDULE", label: "Project Schedule Report" },
  { value: "PERT", label: "PERT & Critical Path Report" },
];

interface ReportPayload {
  generatedAt: string;
  project: {
    name: string;
    status: string;
    progress: number;
    currency: string;
    estimatedBudget: number;
    startDate: string;
    expectedEndDate: string;
    methodology: { name: string };
    manager: { name: string };
    phases: Array<{
      orderIndex: number;
      name: string;
      status: string;
      approvalStatus: string;
      completionPercentage: number;
    }>;
    wbsNodes: Array<{
      wbsCode: string;
      title: string;
      level: number;
      estimatedHours: number;
      estimatedCost: number;
      completionPercentage: number;
      owner: { name: string } | null;
    }>;
    tasks: Array<{
      title: string;
      status: string;
      priority: string;
      estimatedHours: number;
      actualHours: number;
      completionPercentage: number;
      dueDate: string | null;
      assignee: { name: string } | null;
    }>;
    members: Array<{
      role: string;
      allocatedHoursPerWeek: number;
      user: { id: string; name: string; jobTitle: string | null };
    }>;
    risks: Array<{
      code: string;
      title: string;
      category: string;
      probability: number;
      impact: number;
      riskScore: number;
      severity: string;
      status: string;
    }>;
    expenses: Array<{
      category: string;
      description: string;
      estimatedAmount: number;
      amount: number;
      expenseDate: string;
    }>;
    milestones: Array<{
      name: string;
      targetDate: string;
      status: string;
    }>;
    pertActivities: Array<{
      code: string;
      name: string;
      expectedTime: number;
      earliestStart: number;
      earliestFinish: number;
      latestStart: number;
      latestFinish: number;
      totalFloat: number;
      isCritical: boolean;
    }>;
  };
}

export default function ReportsPage() {
  const { selectedProjectId } = useProject();
  const [reportType, setReportType] = useState<ReportType>("STATUS");
  const [data, setData] = useState<ReportPayload | null>(null);

  useEffect(() => {
    if (!selectedProjectId) return;
    fetch(`/api/projects/${selectedProjectId}/reports`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d));
  }, [selectedProjectId]);

  if (!selectedProjectId || !data) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Select a project to generate reports.
      </Card>
    );
  }

  const { project } = data;

  const getTableForReport = (): { headers: string[]; rows: string[][] } => {
    switch (reportType) {
      case "SDLC":
        return {
          headers: ["#", "Phase", "Status", "Approval Gate", "Completion %"],
          rows: project.phases.map((p) => [
            String(p.orderIndex),
            p.name,
            p.status,
            p.approvalStatus,
            `${Math.round(p.completionPercentage)}%`,
          ]),
        };
      case "WBS":
        return {
          headers: ["Code", "Deliverable", "Owner", "Est. Hours", "Est. Cost", "Progress"],
          rows: project.wbsNodes.map((w) => [
            w.wbsCode,
            w.title,
            w.owner?.name ?? "Unassigned",
            `${w.estimatedHours}h`,
            formatCurrency(w.estimatedCost, project.currency),
            `${Math.round(w.completionPercentage)}%`,
          ]),
        };
      case "TASKS":
        return {
          headers: ["Title", "Assignee", "Priority", "Status", "Hours", "Progress"],
          rows: project.tasks.map((t) => [
            t.title,
            t.assignee?.name ?? "Unassigned",
            t.priority,
            t.status,
            `${t.actualHours}/${t.estimatedHours}h`,
            `${Math.round(t.completionPercentage)}%`,
          ]),
        };
      case "TEAM":
        return {
          headers: ["Member", "Role", "Weekly Cap.", "Assigned Tasks", "Completed"],
          rows: project.members.map((m) => {
            const mt = project.tasks.filter(
              (t) => t.assignee?.name === m.user.name
            );
            const done = mt.filter((t) => t.status === "COMPLETED").length;
            return [
              m.user.name,
              m.role,
              `${m.allocatedHoursPerWeek}h`,
              String(mt.length),
              String(done),
            ];
          }),
        };
      case "RISKS":
        return {
          headers: ["Code", "Risk", "Category", "P×I", "Score", "Severity", "Status"],
          rows: project.risks.map((r) => [
            r.code,
            r.title,
            r.category,
            `${r.probability}×${r.impact}`,
            String(r.riskScore),
            r.severity,
            r.status,
          ]),
        };
      case "BUDGET":
        return {
          headers: ["Date", "Category", "Description", "Planned", "Actual"],
          rows: project.expenses.map((e) => [
            formatDate(e.expenseDate),
            e.category,
            e.description,
            formatCurrency(e.estimatedAmount, project.currency),
            formatCurrency(e.amount, project.currency),
          ]),
        };
      case "SCHEDULE":
        return {
          headers: ["Milestone", "Target Date", "Status"],
          rows: project.milestones.map((m) => [
            m.name,
            formatDate(m.targetDate),
            m.status,
          ]),
        };
      case "PERT":
        return {
          headers: ["Code", "Activity", "Te", "ES", "EF", "LS", "LF", "Float", "Critical"],
          rows: project.pertActivities.map((a) => [
            a.code,
            a.name,
            String(a.expectedTime),
            String(a.earliestStart),
            String(a.earliestFinish),
            String(a.latestStart),
            String(a.latestFinish),
            String(a.totalFloat),
            a.isCritical ? "YES" : "NO",
          ]),
        };
      default:
        return {
          headers: ["Metric", "Value"],
          rows: [
            ["Project Name", project.name],
            ["SDLC Methodology", project.methodology.name],
            ["Project Manager", project.manager.name],
            ["Status", project.status],
            ["Overall Progress", `${Math.round(project.progress)}%`],
            ["Allocated Budget", formatCurrency(project.estimatedBudget, project.currency)],
            ["Total Tasks", String(project.tasks.length)],
            ["Total Risks", String(project.risks.length)],
          ],
        };
    }
  };

  const { headers, rows } = getTableForReport();
  const reportTitle =
    REPORT_OPTIONS.find((r) => r.value === reportType)?.label ?? "Report";

  const exportCSV = () => {
    const csvContent = [
      headers.join(","),
      ...rows.map((r) =>
        r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
      ),
    ].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.name}-${reportType}.csv`;
    a.click();
    toast.success("CSV exported");
  };

  const exportPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(15);
    doc.text(`OpenPro — ${reportTitle}`, 14, 18);
    doc.setFontSize(10);
    doc.text(
      `Project: ${project.name} | Generated: ${formatDate(data.generatedAt)}`,
      14,
      25
    );
    autoTable(doc, {
      startY: 32,
      head: [headers],
      body: rows,
      styles: { fontSize: 8 },
    });
    doc.save(`${project.name}-${reportType}.pdf`);
    toast.success("PDF exported");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Reports &amp; Exports
          </h1>
          <p className="text-xs text-muted-foreground">
            Generate print-ready, CSV, and PDF project reports from live
            PostgreSQL records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={reportType}
            onValueChange={(v) => setReportType(v as ReportType)}
          >
            <SelectTrigger className="w-60 h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REPORT_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button variant="outline" size="sm" onClick={exportCSV}>
            <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
            CSV
          </Button>
          <Button variant="outline" size="sm" onClick={exportPDF}>
            <Download className="mr-1.5 h-3.5 w-3.5" />
            PDF
          </Button>
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="mr-1.5 h-3.5 w-3.5" />
            Print
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="border-b border-border pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">{reportTitle}</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Project: <span className="font-medium">{project.name}</span> •
                Methodology: {project.methodology.name} • Generated:{" "}
                {formatDate(data.generatedAt)}
              </p>
            </div>
            <Badge variant="info">{Math.round(project.progress)}% Complete</Badge>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground bg-muted/20">
                  {headers.map((h) => (
                    <th key={h} className="p-3 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className="border-b border-border last:border-0"
                  >
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="p-3">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
