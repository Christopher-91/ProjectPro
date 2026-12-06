import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type PrismaClientLike = Prisma.TransactionClient | typeof prisma;

/**
 * Checks whether setting `newParentId` as parent of `nodeId` would create a cycle.
 */
export async function wouldCreateWBSCycle(
  db: PrismaClientLike,
  projectId: string,
  nodeId: string,
  newParentId: string | null
): Promise<boolean> {
  if (!newParentId) return false;
  if (newParentId === nodeId) return true;

  const nodes = await db.wBSNode.findMany({
    where: { projectId },
    select: { id: true, parentId: true },
  });
  const parentMap = new Map<string, string | null>();
  for (const n of nodes) {
    parentMap.set(n.id, n.parentId);
  }

  let current: string | null = newParentId;
  const visited = new Set<string>();
  while (current) {
    if (current === nodeId) return true;
    if (visited.has(current)) return true;
    visited.add(current);
    current = parentMap.get(current) ?? null;
  }
  return false;
}

/**
 * Automatically recalculates hierarchical WBS codes (e.g., 1.0, 1.1, 1.1.1)
 * and levels for all nodes in a project.
 */
export async function recalculateWBSNumbers(
  db: PrismaClientLike,
  projectId: string
) {
  const nodes = await db.wBSNode.findMany({
    where: { projectId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  const childrenMap = new Map<string | null, typeof nodes>();
  for (const node of nodes) {
    const key = node.parentId ?? null;
    const list = childrenMap.get(key) ?? [];
    list.push(node);
    childrenMap.set(key, list);
  }

  const updates: Promise<unknown>[] = [];

  function assignCodes(
    parentId: string | null,
    prefix: string,
    level: number
  ) {
    const children = childrenMap.get(parentId) ?? [];
    children.forEach((child, idx) => {
      const num = idx + 1;
      const wbsCode = level === 1 ? `${num}.0` : `${prefix}.${num}`;
      const childPrefix = level === 1 ? `${num}` : wbsCode;

      if (
        child.wbsCode !== wbsCode ||
        child.level !== level ||
        child.sortOrder !== num
      ) {
        updates.push(
          db.wBSNode.update({
            where: { id: child.id },
            data: { wbsCode, level, sortOrder: num },
          })
        );
      }
      assignCodes(child.id, childPrefix, level + 1);
    });
  }

  assignCodes(null, "", 1);
  await Promise.all(updates);
}
