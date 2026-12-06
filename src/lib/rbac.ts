import { NextResponse } from "next/server";
import { ProjectRole } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export class AuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function requireSession() {
  const session = await auth();
  if (!session?.user?.id) {
    throw new AuthError("Unauthorized: Please sign in", 401);
  }
  return session.user as {
    id: string;
    name?: string | null;
    email?: string | null;
    globalRole?: string;
    jobTitle?: string | null;
  };
}

export async function getUserProjectRole(
  projectId: string,
  userId: string
): Promise<ProjectRole | null> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { managerId: true },
  });
  if (!project) return null;
  if (project.managerId === userId) return ProjectRole.PROJECT_MANAGER;

  const membership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
    select: { role: true },
  });
  return membership?.role ?? null;
}

export async function requireProjectRole(
  projectId: string,
  allowedRoles: ProjectRole[] = [
    ProjectRole.PROJECT_MANAGER,
    ProjectRole.TEAM_MEMBER,
    ProjectRole.VIEWER,
  ]
) {
  const user = await requireSession();
  const role = await getUserProjectRole(projectId, user.id);
  if (!role) {
    throw new AuthError("Forbidden: You do not have access to this project", 403);
  }
  if (!allowedRoles.includes(role)) {
    throw new AuthError(
      "Forbidden: Insufficient project permissions for this action",
      403
    );
  }
  return { user, role };
}

export function handleApiError(error: unknown) {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof Error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json(
    { error: "An unexpected server error occurred" },
    { status: 500 }
  );
}
