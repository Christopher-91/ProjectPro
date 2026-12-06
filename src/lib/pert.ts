export interface PERTInputActivity {
  id: string;
  code: string;
  name: string;
  optimisticTime: number;
  mostLikelyTime: number;
  pessimisticTime: number;
  predecessorIds: string[];
}

export interface PERTComputedActivity extends PERTInputActivity {
  expectedTime: number;
  variance: number;
  earliestStart: number;
  earliestFinish: number;
  latestStart: number;
  latestFinish: number;
  totalFloat: number;
  isCritical: boolean;
}

export interface PERTCalculationResult {
  activities: PERTComputedActivity[];
  criticalPathCodes: string[];
  projectDuration: number;
  projectVariance: number;
}

export function calculateExpectedTime(o: number, m: number, p: number): number {
  return Math.round(((o + 4 * m + p) / 6) * 100) / 100;
}

export function calculateVariance(o: number, p: number): number {
  return Math.round(Math.pow((p - o) / 6, 2) * 10000) / 10000;
}

export function validatePERTEstimates(o: number, m: number, p: number): string | null {
  if (o < 0 || m < 0 || p < 0) {
    return "Time estimates must be non-negative.";
  }
  if (o > m || m > p) {
    return "Estimates must satisfy Optimistic (O) <= Most Likely (M) <= Pessimistic (P).";
  }
  return null;
}

export function computePERTandCPM(
  inputs: PERTInputActivity[]
): PERTCalculationResult {
  if (inputs.length === 0) {
    return {
      activities: [],
      criticalPathCodes: [],
      projectDuration: 0,
      projectVariance: 0,
    };
  }

  const byId = new Map<string, PERTInputActivity>();
  const successors = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const act of inputs) {
    const err = validatePERTEstimates(
      act.optimisticTime,
      act.mostLikelyTime,
      act.pessimisticTime
    );
    if (err) {
      throw new Error(`Activity ${act.code}: ${err}`);
    }
    byId.set(act.id, act);
    successors.set(act.id, []);
    inDegree.set(act.id, 0);
  }

  for (const act of inputs) {
    for (const predId of act.predecessorIds) {
      if (!byId.has(predId)) continue;
      if (predId === act.id) {
        throw new Error(`Activity ${act.code} cannot depend on itself.`);
      }
      successors.get(predId)!.push(act.id);
      inDegree.set(act.id, (inDegree.get(act.id) ?? 0) + 1);
    }
  }

  // Topological sort (Kahn's algorithm) for cycle detection
  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const topoOrder: string[] = [];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    topoOrder.push(curr);
    for (const nextId of successors.get(curr) ?? []) {
      const nextDeg = (inDegree.get(nextId) ?? 0) - 1;
      inDegree.set(nextId, nextDeg);
      if (nextDeg === 0) queue.push(nextId);
    }
  }

  if (topoOrder.length !== inputs.length) {
    throw new Error(
      "Circular dependency detected in PERT activity network."
    );
  }

  const computedMap = new Map<string, PERTComputedActivity>();

  // Forward pass
  for (const id of topoOrder) {
    const act = byId.get(id)!;
    const expectedTime = calculateExpectedTime(
      act.optimisticTime,
      act.mostLikelyTime,
      act.pessimisticTime
    );
    const variance = calculateVariance(act.optimisticTime, act.pessimisticTime);

    let es = 0;
    for (const predId of act.predecessorIds) {
      const pred = computedMap.get(predId);
      if (pred && pred.earliestFinish > es) {
        es = pred.earliestFinish;
      }
    }
    es = Math.round(es * 100) / 100;
    const ef = Math.round((es + expectedTime) * 100) / 100;

    computedMap.set(id, {
      ...act,
      expectedTime,
      variance,
      earliestStart: es,
      earliestFinish: ef,
      latestStart: 0,
      latestFinish: 0,
      totalFloat: 0,
      isCritical: false,
    });
  }

  const projectDuration = Math.max(
    ...Array.from(computedMap.values()).map((a) => a.earliestFinish),
    0
  );

  // Backward pass
  for (let i = topoOrder.length - 1; i >= 0; i--) {
    const id = topoOrder[i];
    const curr = computedMap.get(id)!;
    const succs = successors.get(id) ?? [];

    let lf = projectDuration;
    if (succs.length > 0) {
      lf = Math.min(
        ...succs.map((sId) => computedMap.get(sId)!.latestStart)
      );
    }
    lf = Math.round(lf * 100) / 100;
    const ls = Math.round((lf - curr.expectedTime) * 100) / 100;
    const totalFloat = Math.round((ls - curr.earliestStart) * 100) / 100;
    const isCritical = Math.abs(totalFloat) < 0.01;

    curr.latestFinish = lf;
    curr.latestStart = ls;
    curr.totalFloat = totalFloat;
    curr.isCritical = isCritical;
  }

  const activities = topoOrder.map((id) => computedMap.get(id)!);
  const criticalActivities = activities.filter((a) => a.isCritical);
  const criticalPathCodes = criticalActivities.map((a) => a.code);
  const projectVariance =
    Math.round(
      criticalActivities.reduce((sum, a) => sum + a.variance, 0) * 10000
    ) / 10000;

  return {
    activities,
    criticalPathCodes,
    projectDuration: Math.round(projectDuration * 100) / 100,
    projectVariance,
  };
}
