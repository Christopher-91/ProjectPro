import { NotificationType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type PrismaClientLike = Prisma.TransactionClient | typeof prisma;

export async function logActivity(
  db: PrismaClientLike,
  params: {
    projectId?: string | null;
    userId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    details?: string | null;
  }
) {
  return db.activityLog.create({
    data: {
      projectId: params.projectId ?? null,
      userId: params.userId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      details: params.details ?? null,
    },
  });
}

export async function createNotification(
  db: PrismaClientLike,
  params: {
    userId: string;
    projectId?: string | null;
    title: string;
    message: string;
    type?: NotificationType;
    link?: string | null;
  }
) {
  return db.notification.create({
    data: {
      userId: params.userId,
      projectId: params.projectId ?? null,
      title: params.title,
      message: params.message,
      type: params.type ?? NotificationType.GENERAL,
      link: params.link ?? null,
    },
  });
}
