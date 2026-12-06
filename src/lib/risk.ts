import { RiskSeverity } from "@prisma/client";

export function calculateRiskScore(probability: number, impact: number): number {
  const p = Math.min(5, Math.max(1, Math.round(probability)));
  const i = Math.min(5, Math.max(1, Math.round(impact)));
  return p * i;
}

export function classifyRiskSeverity(score: number): RiskSeverity {
  if (score >= 17) return RiskSeverity.CRITICAL;
  if (score >= 10) return RiskSeverity.HIGH;
  if (score >= 5) return RiskSeverity.MEDIUM;
  return RiskSeverity.LOW;
}
