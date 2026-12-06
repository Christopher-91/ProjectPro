import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireSession } from "@/lib/rbac";

export async function GET(req: Request) {
  try {
    const user = await requireSession();
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") ?? "").trim();
    if (q.length < 2) {
      return NextResponse.json({ results: [] });
    }

    const accessFilter = {
      OR: [{ managerId: user.id }, { members: { some: { userId: user.id } } }],
    };

    const [projects, tasks, risks, milestones] = await Promise.all([
      prisma.project.findMany({
        where: {
          ...accessFilter,
          name: { contains: q, mode: "insensitive" },
        },
        select: { id: true, name: true, status: true },
        take: 4,
      }),
      prisma.task.findMany({
        where: {
          project: accessFilter,
          title: { contains: q, mode: "insensitive" },
        },
        select: {
          id: true,
          title: true,
          status: true,
          project: { select: { name: true } },
        },
        take: 5,
      }),
      prisma.risk.findMany({
        where: {
          project: accessFilter,
          title: { contains: q, mode: "insensitive" },
        },
        select: {
          id: true,
          title: true,
          severity: true,
          project: { select: { name: true } },
        },
        take: 4,
      }),
      prisma.milestone.findMany({
        where: {
          project: accessFilter,
          name: { contains: q, mode: "insensitive" },
        },
        select: {
          id: true,
          name: true,
          status: true,
          project: { select: { name: true } },
        },
        take: 4,
      }),
    ]);

    const results = [
      ...projects.map((p) => ({
        id: p.id,
        type: "project" as const,
        title: p.name,
        subtitle: `Status: ${p.status.replace("_", " ")}`,
        href: `/projects/${p.id}`,
      })),
      ...tasks.map((t) => ({
        id: t.id,
        type: "task" as const,
        title: t.title,
        subtitle: `${t.project.name} • ${t.status.replace("_", " ")}`,
        href: "/tasks",
      })),
      ...risks.map((r) => ({
        id: r.id,
        type: "risk" as const,
        title: r.title,
        subtitle: `${r.project.name} • ${r.severity} Risk`,
        href: "/risks",
      })),
      ...milestones.map((m) => ({
        id: m.id,
        type: "milestone" as const,
        title: m.name,
        subtitle: `${m.project.name} • ${m.status}`,
        href: "/milestones",
      })),
    ];

    return NextResponse.json({ results });
  } catch (error) {
    return handleApiError(error);
  }
}
