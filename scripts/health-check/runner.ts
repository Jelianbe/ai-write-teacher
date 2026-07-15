import { Rule, RuleResult, HealthReport, SEVERITY_WEIGHT } from "./types.js";
import { archRules } from "./rules/arch.js";
import { qualityRules } from "./rules/quality.js";
import { testRules } from "./rules/test.js";
import { dependencyRules } from "./rules/dependency.js";
import { androidRules } from "./rules/android.js";
import { securityRules } from "./rules/security.js";

const PROJECT_ROOT = "D:\\teacher\\yuesheng-android";

/**
 * Run all rules sequentially (each rule's check() can be async) and aggregate results.
 */
export async function runAllRules(): Promise<HealthReport> {
  const allRules: Rule[] = [
    ...archRules,
    ...qualityRules,
    ...testRules,
    ...dependencyRules,
    ...androidRules,
    ...securityRules,
  ];

  const results: RuleResult[] = [];

  for (const rule of allRules) {
    const result = await rule.check();
    results.push(result);
  }

  return buildReport(results);
}

function buildReport(results: RuleResult[]): HealthReport {
  const dimensionMap = new Map<string, { passed: number; total: number }>();

  let totalScoreDeduction = 0;
  let passed = 0;
  let failed = 0;

  for (const r of results) {
    totalScoreDeduction += r.score;
    if (r.passed) passed++;
    else failed++;

    const dim = dimensionMap.get(r.dimension) || { passed: 0, total: 0 };
    dim.total++;
    if (r.passed) dim.passed++;
    dimensionMap.set(r.dimension, dim);
  }

  const score = Math.max(0, 100 - totalScoreDeduction);

  const dimensionScores: Record<string, { score: number; max: number; passed: number; total: number }> = {};
  for (const [dim, stats] of dimensionMap) {
    // Deduction from rules in this dimension
    let dimDeduction = 0;
    for (const r of results.filter(r => r.dimension === dim)) {
      dimDeduction += r.score;
    }
    const dimMax = stats.total * 15; // Max deduction per rule worst-case
    dimensionScores[dim] = {
      score: Math.max(0, 100 - dimDeduction),
      max: 100,
      passed: stats.passed,
      total: stats.total,
    };
  }

  return {
    timestamp: new Date().toISOString(),
    projectRoot: PROJECT_ROOT,
    summary: {
      totalRules: results.length,
      passed,
      failed,
      score,
      maxScore: 100,
      dimensionScores,
    },
    results,
  };
}
