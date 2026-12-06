import { NextResponse } from "next/server";
import { ProjectRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireProjectRole } from "@/lib/rbac";

const commentSchema = z.object({
  content: z.string().min(1, "Comment cannot be empty"),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string; taskId: string }> }
) {
  try {
    const { id, taskId } = await context.params;
    const { user } = await requireProjectRole(id, [
      ProjectRole.PROJECT_MANAGER,
      ProjectRole.TEAM_MEMBER,
    ]);

    const body = await req.json();
    const parsed = commentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid comment" },
        { status: 400 }
      );
    }

    const comment = await prisma.taskComment.create({
      data: {
        taskId,
        userId: user.id,
        content: parsed.data.content.trim(),
      },
      include: { user: { select: { id: true, name: true } } },
    });

    return NextResponse.json({ comment }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
