import { describe, expect, it } from "vitest";
import { calculateEffortWeightedProgress } from "@/lib/progress";
import {
  calculateExpectedTime,
  calculateVariance,
  computePERTandCPM,
} from "@/lib/pert";
import { calculateRiskScore, classifyRiskSeverity } from "@/lib/risk";
import { SDLC_TEMPLATES } from "@/lib/sdlc";

describe("Progress Calculation Engine", () => {
  it("computes effort-weighted completion accurately", () => {
    const progress = calculateEffortWeightedProgress([
      { completionPercentage: 100, estimatedHours: 30 },
      { completionPercentage: 50, estimatedHours: 10 },
    ]);
    // (100*30 + 50*10) / 40 = 3500 / 40 = 87.5
    expect(progress).toBe(87.5);
  });

  it("falls back to equal weighting when estimatedHours sum to 0", () => {
    const progress = calculateEffortWeightedProgress([
      { completionPercentage: 100, estimatedHours: 0 },
      { completionPercentage: 0, estimatedHours: 0 },
    ]);
    expect(progress).toBe(50);
  });

  it("returns 0 for empty list", () => {
    expect(calculateEffortWeightedProgress([])).toBe(0);
  });
});

describe("PERT & Critical Path Method (CPM)", () => {
  it("calculates expected time and variance correctly", () => {
    expect(calculateExpectedTime(4, 6, 8)).toBe(6);
    expect(calculateVariance(4, 10)).toBe(1);
  });

  it("computes forward/backward pass, float, and critical path", () => {
    const result = computePERTandCPM([
      {
        id: "1",
        code: "A",
        name: "Start",
        optimisticTime: 2,
        mostLikelyTime: 4,
        pessimisticTime: 6,
        predecessorIds: [],
      },
      {
        id: "2",
        code: "B",
        name: "Path 1",
        optimisticTime: 4,
        mostLikelyTime: 6,
        pessimisticTime: 8,
        predecessorIds: ["1"],
      },
      {
        id: "3",
        code: "C",
        name: "Path 2 (Short)",
        optimisticTime: 1,
        mostLikelyTime: 2,
        pessimisticTime: 3,
        predecessorIds: ["1"],
      },
      {
        id: "4",
        code: "D",
        name: "Finish",
        optimisticTime: 2,
        mostLikelyTime: 3,
        pessimisticTime: 4,
        predecessorIds: ["2", "3"],
      },
    ]);

    expect(result.projectDuration).toBe(13); // 4 + 6 + 3
    expect(result.criticalPathCodes).toEqual(["A", "B", "D"]);

    const cNode = result.activities.find((a) => a.code === "C");
    expect(cNode?.totalFloat).toBe(4);
    expect(cNode?.isCritical).toBe(false);
  });

  it("rejects circular dependencies", () => {
    expect(() =>
      computePERTandCPM([
        {
          id: "1",
          code: "A",
          name: "Act A",
          optimisticTime: 1,
          mostLikelyTime: 2,
          pessimisticTime: 3,
          predecessorIds: ["2"],
        },
        {
          id: "2",
          code: "B",
          name: "Act B",
          optimisticTime: 1,
          mostLikelyTime: 2,
          pessimisticTime: 3,
          predecessorIds: ["1"],
        },
      ])
    ).toThrow(/Circular dependency/);
  });

  it("rejects invalid O > M > P estimates", () => {
    expect(() =>
      computePERTandCPM([
        {
          id: "1",
          code: "A",
          name: "Bad",
          optimisticTime: 10,
          mostLikelyTime: 5,
          pessimisticTime: 8,
          predecessorIds: [],
        },
      ])
    ).toThrow();
  });
});

describe("Risk Score & Severity Classification", () => {
  it("calculates score and classifies Low, Medium, High, Critical", () => {
    expect(calculateRiskScore(2, 2)).toBe(4);
    expect(classifyRiskSeverity(4)).toBe("LOW");

    expect(calculateRiskScore(3, 3)).toBe(9);
    expect(classifyRiskSeverity(9)).toBe("MEDIUM");

    expect(calculateRiskScore(4, 4)).toBe(16);
    expect(classifyRiskSeverity(16)).toBe("HIGH");

    expect(calculateRiskScore(5, 4)).toBe(20);
    expect(classifyRiskSeverity(20)).toBe("CRITICAL");
  });
});

describe("SDLC Methodology Templates", () => {
  it("provides 7 standard phases for Waterfall and distinct templates for Agile/Spiral/V-Model/Iterative", () => {
    expect(SDLC_TEMPLATES.WATERFALL.phases).toHaveLength(7);
    expect(SDLC_TEMPLATES.WATERFALL.isIterative).toBe(false);
    expect(SDLC_TEMPLATES.AGILE.isIterative).toBe(true);
    expect(SDLC_TEMPLATES.SPIRAL.isIterative).toBe(true);
    expect(SDLC_TEMPLATES.V_MODEL.phases.length).toBeGreaterThanOrEqual(6);
    expect(SDLC_TEMPLATES.ITERATIVE.isIterative).toBe(true);
  });
});
