/** Severity levels for health check rules */
export type Severity = "error" | "warn" | "info";

/** Severity priority: error=P0, warn=P1, info=P2 */
export const SEVERITY_WEIGHT: Record<Severity, number> = {
  error: 15,  // P0
  warn: 5,    // P1
  info: 2,    // P2
};

export const SEVERITY_LABEL: Record<Severity, string> = {
  error: "P0",
  warn: "P1",
  info: "P2",
};

/** A single rule definition */
export interface Rule {
  id: string;
  name: string;
  dimension: string;
  severity: Severity;
  description: string;
  check: () => Promise<RuleResult> | RuleResult;
}

/** Result of executing a single rule */
export interface RuleResult {
  ruleId: string;
  name: string;
  dimension: string;
  severity: Severity;
  passed: boolean;
  score: number;          // Points deducted: 0 if passed, positive if issues found
  message: string;        // Human-readable summary
  details?: RuleDetail[]; // Specific findings for the report
}

/** A single finding detail */
export interface RuleDetail {
  file: string;    // Relative path from src root
  line?: number;
  message: string;
  severity: Severity;
}

/** Aggregated health report */
export interface HealthReport {
  timestamp: string;
  projectRoot: string;
  summary: {
    totalRules: number;
    passed: number;
    failed: number;
    score: number;          // 0-100
    maxScore: number;       // 100
    dimensionScores: Record<string, { score: number; max: number; passed: number; total: number }>;
  };
  results: RuleResult[];
}

/** Import graph node */
export interface FileNode {
  path: string;           // Absolute path
  relativePath: string;   // Relative to src/
  imports: string[];      // Resolved absolute paths of imported local files
}
