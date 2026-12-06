import { NextResponse } from "next/server";
import {
  NotificationType,
  ProjectRole,
  RiskSeverity,
  RiskStatus,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireProjectRole } from "@/lib/rbac";
import { calculateRiskScore, classifyRiskSeverity } from "@/lib/risk";
import { createNotification, logActivity } from "@/lib/activity";

const riskSchema = z.object({
  title: z.string().min(2),
  description: z.string().optional(),
  category: z.string().default("Technical"),
  probability: z.coerce.number().int().min(1).max(5),
  impact: z.coerce.number().int().min(1).max(5),
  ownerId: z.string().nullable().optional(),
  mitigationStrategy: z.string().optional(),
  contingencyPlan: z.string().optional(),
  status: z.nativeEnum(RiskStatus).default(RiskStatus.IDENTIFIED),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await requireProjectRole(id);

    const [risks, members] = await Promise.all([
      prisma.risk.findMany({
        where: { projectId: id },
        orderBy: [{ riskScore: "desc" }, { createdAt: "desc" }],
        include: { owner: { select: { id: true, name: true } } },
      }),
      prisma.projectMember.findMany({
        where: { projectId: id },
        include: { user: { select: { id: true, name: true } } },
      }),
    ]);

    return NextResponse.json({
      risks,
      members: members.map((m) => m.user),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { user } = await requireProjectRole(id, [ProjectRole.PROJECT_MANAGER]);

    const body = await req.json();
    const parsed = riskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid risk input" },
        { status: 400 }
      );
    }

    const score = calculateRiskScore(parsed.data.probability, parsed.data.impact);
    const severity = classifyRiskSeverity(score);
    const count = await prisma.risk.count({ where: { projectId: id } });
    const code = `RSK-${String(count + 1).padStart(3, "0")}`;

    const risk = await prisma.$transaction(async (tx) => {
      const r = await tx.risk.create({
        data: {
          projectId: id,
          code,
          title: parsed.data.title.trim(),
          description: parsed.data.description?.trim() || null,
          category: parsed.data.category,
          probability: parsed.data.probability,
          impact: parsed.data.impact,
          riskScore: score,
          severity,
          ownerId: parsed.data.ownerId || null,
          mitigationStrategy: parsed.data.mitigationStrategy?.trim() || null,
          contingencyPlan: parsed.data.contingencyPlan?.trim() || null,
          status: parsed.data.status,
        },
      });

      if (severity === RiskSeverity.CRITICAL) {
        await createNotification(tx, {
          userId: user.id,
          projectId: id,
          title: "Critical Risk Identified",
          message: `${code}: ${r.title} (Score ${score}/25)`,
          type: NotificationType.CRITICAL_RISK,
          link: "/risks",
        });
      }

      await logActivity(tx, {
        projectId: id,
        userId: user.id,
        action: "RISK_CREATED",
        entityType: "Risk",
        entityId: r.id,
        details: `Logged ${severity} risk ${code}: "${r.title}"`,
      });

      return r;
    });

    return NextResponse.json({ risk }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { user } = await requireProjectRole(id, [ProjectRole.PROJECT_MANAGER]);

    const body = await req.json();
    const { riskId, status, probability, impact } = body as {
      riskId: string;
      status?: RiskStatus;
      probability?: number;
      impact?: number;
    };

    const existing = await prisma.risk.findFirst({
      where: { id: riskId, projectId: id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Risk not found" }, { status: 404 });
    }

    const nextProb = probability ?? existing.probability;
    const nextImp = impact ?? existing.impact;
    const nextScore = calculateRiskScore(nextProb, nextImp);
    const nextSeverity = classifyRiskSeverity(nextScore);

    const risk = await prisma.$transaction(async (tx) => {
      const r = await tx.risk.update({
        where: { id: riskId },
        data: {
          status: status ?? existing.status,
          probability: nextProb,
          impact: nextImp,
          riskScore: nextScore,
          severity: nextSeverity,
        },
      });
      await logActivity(tx, {
        projectId: id,
        userId: user.id,
        action: "RISK_UPDATED",
        entityType: "Risk",
        entityId: r.id,
        details: `Updated risk ${r.code} (${r.status}, Score ${r.riskScore})`,
      });
      return r;
    });

    return NextResponse.json({ risk });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await requireProjectRole(id, [ProjectRole.PROJECT_MANAGER]);
    const { searchParams } = new URL(req.url);
    const riskId = searchParams.get("riskId");
    if (!riskId) {
      return NextResponse.json({ error: "riskId is required" }, { status: 400 });
    }
    await prisma.risk.delete({ where: { id: riskId } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
