/**
 * diagnosis-evaluator.ts 单元测试
 *
 * 测试目的：
 *   验证诊断一致性评测工具的正确性，覆盖：
 *   - Cohen's Kappa（无序分类一致性）
 *   - Quadratic Weighted Kappa（有序分类一致性）
 *   - evaluateDiagnosis 评测入口（ID 匹配、逐条对比、Kappa 汇总）
 *   - interpretKappa 解读阈值映射
 *
 *   Kappa 计算使用已知答案的测试用例（手算）验证正确性。
 *   所有函数均为纯函数，无需 mock 依赖。
 */

import {
  cohenKappa,
  evaluateDiagnosis,
  interpretKappa,
  quadraticWeightedKappa,
  type GoldenEntry,
  type LLMResult,
} from './diagnosis-evaluator';

describe('cohenKappa', () => {
  it('空数组返回 0', () => {
    expect(cohenKappa([], [], 3)).toBe(0);
  });

  it('完全一致返回 1', () => {
    // human 与 llm 完全相同
    const human = [0, 1, 2, 0, 1, 2];
    const llm = [0, 1, 2, 0, 1, 2];
    expect(cohenKappa(human, llm, 3)).toBe(1);
  });

  it('完全一致返回 1（p_e === 1 时的早返分支）', () => {
    // 全部样本同属一个类别，p_o = p_e = 1
    const human = [0, 0, 0];
    const llm = [0, 0, 0];
    expect(cohenKappa(human, llm, 3)).toBe(1);
  });

  it('部分一致返回已知值 0.75', () => {
    // 手算：
    //   matrix = [[4,0],[1,3]], N=8
    //   p_o = 7/8 = 0.875
    //   p_e = (4*5 + 1*3)/64 = 32/64 = 0.5
    //   kappa = (0.875 - 0.5) / (1 - 0.5) = 0.75
    const human = [0, 0, 0, 0, 1, 1, 1, 1];
    const llm = [0, 0, 0, 0, 0, 1, 1, 1];
    expect(cohenKappa(human, llm, 2)).toBeCloseTo(0.75, 10);
  });

  it('随机一致时返回 0', () => {
    // 手算：
    //   matrix = [[1,1],[1,1]], N=4
    //   p_o = 2/4 = 0.5
    //   p_e = (2*2 + 2*2)/16 = 8/16 = 0.5
    //   kappa = 0
    const human = [0, 0, 1, 1];
    const llm = [0, 1, 0, 1];
    expect(cohenKappa(human, llm, 2)).toBe(0);
  });

  it('完全不一致返回 -1', () => {
    // 手算：
    //   matrix = [[0,2],[2,0]], N=4
    //   p_o = 0
    //   p_e = (2*2 + 2*2)/16 = 0.5
    //   kappa = (0 - 0.5) / (1 - 0.5) = -1
    const human = [0, 0, 1, 1];
    const llm = [1, 1, 0, 0];
    expect(cohenKappa(human, llm, 2)).toBe(-1);
  });

  it('支持 3 类别的部分一致', () => {
    // 手算：
    //   matrix:
    //          llm=0 llm=1 llm=2
    //   human=0  1    0    0
    //   human=1  0    1    0
    //   human=2  0    1    0
    //   N=3, p_o = 2/3
    //   rowSum=[1,1,1], colSum=[1,2,0]
    //   p_e = (1*1 + 1*2 + 1*0)/9 = 3/9 = 1/3
    //   kappa = (2/3 - 1/3) / (1 - 1/3) = (1/3)/(2/3) = 0.5
    const human = [0, 1, 2];
    const llm = [0, 1, 1];
    expect(cohenKappa(human, llm, 3)).toBeCloseTo(0.5, 10);
  });
});

describe('quadraticWeightedKappa', () => {
  it('空数组返回 0', () => {
    expect(quadraticWeightedKappa([], [], 3)).toBe(0);
  });

  it('完全一致返回 1', () => {
    const human = [0, 1, 2, 0, 1, 2];
    const llm = [0, 1, 2, 0, 1, 2];
    expect(quadraticWeightedKappa(human, llm, 3)).toBe(1);
  });

  it('单类别 numCategories=1 时返回 1（denominator=0 早返）', () => {
    // 所有样本同类别，denom = numCategories-1 = 0 → weights 全为 0
    // numerator = 0, denominator = 0 → 返回 1
    const human = [0, 0, 0];
    const llm = [0, 0, 0];
    expect(quadraticWeightedKappa(human, llm, 1)).toBe(1);
  });

  it('有序偏差返回已知值 0.75', () => {
    // 手算（numCategories=3, weights[i][j]=(i-j)^2/4）：
    //   matrix:
    //          llm=0 llm=1 llm=2
    //   human=0  1    1    0
    //   human=1  0    1    1
    //   human=2  0    0    2
    //   N=6, rowMarginal=[2,2,2], colMarginal=[1,2,3]
    //   numerator = 0.25*1 + 0.25*1 = 0.5
    //   denominator = 2
    //   QWK = 1 - 0.5/2 = 0.75
    const human = [0, 0, 1, 1, 2, 2];
    const llm = [0, 1, 1, 2, 2, 2];
    expect(quadraticWeightedKappa(human, llm, 3)).toBeCloseTo(0.75, 10);
  });

  it('单点偏差的已知值 0.8', () => {
    // 手算：
    //   matrix:
    //          llm=0 llm=1 llm=2
    //   human=0  1    0    0
    //   human=1  0    0    1
    //   human=2  0    0    1
    //   N=3, rowMarginal=[1,1,1], colMarginal=[1,0,2]
    //   numerator = w[1][2]*1 = 0.25
    //   denominator = 5/4 = 1.25
    //   QWK = 1 - 0.25/1.25 = 0.8
    const human = [0, 1, 2];
    const llm = [0, 2, 2];
    expect(quadraticWeightedKappa(human, llm, 3)).toBeCloseTo(0.8, 10);
  });

  it('完全倒置返回 -1', () => {
    // 手算：
    //   matrix:
    //          llm=0 llm=1 llm=2
    //   human=0  0    0    1
    //   human=1  0    1    0
    //   human=2  1    0    0
    //   N=3, rowMarginal=[1,1,1], colMarginal=[1,1,1]
    //   numerator = w[0][2]*1 + w[2][0]*1 = 1 + 1 = 2
    //   denominator = (1/3) * sum(all weights) = (1/3)*3 = 1
    //   QWK = 1 - 2/1 = -1
    const human = [0, 1, 2];
    const llm = [2, 1, 0];
    expect(quadraticWeightedKappa(human, llm, 3)).toBeCloseTo(-1, 10);
  });

  it('QWK 对距离 1 的偏差比对距离 2 的偏差更严厉', () => {
    // 完全一致时 QWK = 1；只有 1 处距离 1 偏差时 QWK 较高；
    // 同样 1 处偏差但距离为 2 时 QWK 较低。
    const perfectHuman = [0, 1, 2, 0, 1, 2];
    const devByOne = [0, 1, 2, 0, 1, 1]; // 末位 2→1，距离 1
    const devByTwo = [0, 1, 2, 0, 1, 0]; // 末位 2→0，距离 2

    const qwkPerfect = quadraticWeightedKappa(perfectHuman, perfectHuman, 3);
    const qwkByOne = quadraticWeightedKappa(perfectHuman, devByOne, 3);
    const qwkByTwo = quadraticWeightedKappa(perfectHuman, devByTwo, 3);

    expect(qwkPerfect).toBe(1);
    expect(qwkByOne).toBeGreaterThan(qwkByTwo);
    expect(qwkByOne).toBeLessThan(1);
    expect(qwkByTwo).toBeLessThan(qwkByOne);
  });
});

describe('evaluateDiagnosis', () => {
  it('完美匹配：所有 Kappa=1，sampleCount 与 details 正确', () => {
    const golden: GoldenEntry[] = [
      { id: 'a', text: 't1', humanSyndromeId: 's1', humanSeverity: 'L1' },
      { id: 'b', text: 't2', humanSyndromeId: 's2', humanSeverity: 'L2' },
      { id: 'c', text: 't3', humanSyndromeId: 's3', humanSeverity: 'L3' },
    ];
    const llmResults: LLMResult[] = [
      { id: 'a', llmSyndromeId: 's1', llmSeverity: 'L1' },
      { id: 'b', llmSyndromeId: 's2', llmSeverity: 'L2' },
      { id: 'c', llmSyndromeId: 's3', llmSeverity: 'L3' },
    ];

    const result = evaluateDiagnosis(golden, llmResults);

    expect(result.sampleCount).toBe(3);
    expect(result.severityKappa).toBe(1);
    expect(result.severityQWK).toBe(1);
    expect(result.syndromeKappa).toBe(1);
    expect(result.details).toHaveLength(3);
    for (const d of result.details) {
      expect(d.severityMatch).toBe(true);
      expect(d.syndromeMatch).toBe(true);
    }
  });

  it('缺失 ID 被跳过，sampleCount 减少', () => {
    const golden: GoldenEntry[] = [
      { id: 'a', text: 't1', humanSyndromeId: 's1', humanSeverity: 'L1' },
      { id: 'b', text: 't2', humanSyndromeId: 's2', humanSeverity: 'L2' },
      { id: 'c', text: 't3', humanSyndromeId: 's3', humanSeverity: 'L3' },
    ];
    const llmResults: LLMResult[] = [
      { id: 'a', llmSyndromeId: 's1', llmSeverity: 'L1' },
      { id: 'c', llmSyndromeId: 's3', llmSeverity: 'L3' },
    ];

    const result = evaluateDiagnosis(golden, llmResults);

    expect(result.sampleCount).toBe(2);
    expect(result.details.map((d) => d.id).sort()).toEqual(['a', 'c']);
  });

  it('llmResults 为空时返回空 details 与 0 样本', () => {
    const golden: GoldenEntry[] = [
      { id: 'a', text: 't1', humanSyndromeId: 's1', humanSeverity: 'L1' },
    ];
    const result = evaluateDiagnosis(golden, []);
    expect(result.sampleCount).toBe(0);
    expect(result.details).toEqual([]);
    expect(result.severityKappa).toBe(0);
    expect(result.severityQWK).toBe(0);
    expect(result.syndromeKappa).toBe(0);
  });

  it('混合匹配：severityMatch 与 syndromeMatch 正确', () => {
    const golden: GoldenEntry[] = [
      { id: 'a', text: 't1', humanSyndromeId: 's1', humanSeverity: 'L1' },
      { id: 'b', text: 't2', humanSyndromeId: 's2', humanSeverity: 'L2' },
      { id: 'c', text: 't3', humanSyndromeId: 's1', humanSeverity: 'L3' },
    ];
    const llmResults: LLMResult[] = [
      { id: 'a', llmSyndromeId: 's1', llmSeverity: 'L1' }, // 两者都匹配
      { id: 'b', llmSyndromeId: 's1', llmSeverity: 'L2' }, // 仅严重度匹配
      { id: 'c', llmSyndromeId: 's1', llmSeverity: 'L2' }, // 仅症候匹配
    ];

    const result = evaluateDiagnosis(golden, llmResults);

    expect(result.sampleCount).toBe(3);
    expect(result.details).toHaveLength(3);

    const byId = new Map(result.details.map((d) => [d.id, d]));
    expect(byId.get('a')?.severityMatch).toBe(true);
    expect(byId.get('a')?.syndromeMatch).toBe(true);
    expect(byId.get('b')?.severityMatch).toBe(true);
    expect(byId.get('b')?.syndromeMatch).toBe(false);
    expect(byId.get('c')?.severityMatch).toBe(false);
    expect(byId.get('c')?.syndromeMatch).toBe(true);

    // details 内字段（human/llm）保留原始字符串
    expect(byId.get('b')?.human.syndromeId).toBe('s2');
    expect(byId.get('b')?.llm.syndromeId).toBe('s1');
    expect(byId.get('b')?.human.severity).toBe('L2');
    expect(byId.get('b')?.llm.severity).toBe('L2');
  });

  it('混合匹配下 Kappa 值符合手算', () => {
    // 同上数据：human=[L1,L2,L3]=[0,1,2], llm=[L1,L2,L2]=[0,1,1]
    //   severityKappa = 0.5（见 cohenKappa 用例手算）
    //   severityQWK   = 2/3 ≈ 0.6667
    //   syndrome: human=[s1,s2,s1]=[0,1,0], llm=[s1,s1,s1]=[0,0,0]
    //     matrix=[[2,0],[1,0]], N=3, p_o=2/3, p_e=(2*3+1*0)/9=2/3 → kappa=0
    const golden: GoldenEntry[] = [
      { id: 'a', text: 't1', humanSyndromeId: 's1', humanSeverity: 'L1' },
      { id: 'b', text: 't2', humanSyndromeId: 's2', humanSeverity: 'L2' },
      { id: 'c', text: 't3', humanSyndromeId: 's1', humanSeverity: 'L3' },
    ];
    const llmResults: LLMResult[] = [
      { id: 'a', llmSyndromeId: 's1', llmSeverity: 'L1' },
      { id: 'b', llmSyndromeId: 's1', llmSeverity: 'L2' },
      { id: 'c', llmSyndromeId: 's1', llmSeverity: 'L2' },
    ];

    const result = evaluateDiagnosis(golden, llmResults);

    expect(result.severityKappa).toBeCloseTo(0.5, 10);
    expect(result.severityQWK).toBeCloseTo(2 / 3, 10);
    expect(result.syndromeKappa).toBe(0);
  });

  it('details 顺序与 golden 中能匹配上的条目顺序一致', () => {
    const golden: GoldenEntry[] = [
      { id: 'x1', text: 't1', humanSyndromeId: 's1', humanSeverity: 'L1' },
      { id: 'x2', text: 't2', humanSyndromeId: 's2', humanSeverity: 'L2' },
      { id: 'x3', text: 't3', humanSyndromeId: 's3', humanSeverity: 'L3' },
    ];
    // llmResults 顺序与 golden 不同
    const llmResults: LLMResult[] = [
      { id: 'x3', llmSyndromeId: 's3', llmSeverity: 'L3' },
      { id: 'x1', llmSyndromeId: 's1', llmSeverity: 'L1' },
      { id: 'x2', llmSyndromeId: 's2', llmSeverity: 'L2' },
    ];

    const result = evaluateDiagnosis(golden, llmResults);
    expect(result.details.map((d) => d.id)).toEqual(['x1', 'x2', 'x3']);
  });
});

describe('interpretKappa', () => {
  it('kappa < 0 返回「低于随机一致（不一致）」', () => {
    expect(interpretKappa(-1)).toBe('低于随机一致（不一致）');
    expect(interpretKappa(-0.001)).toBe('低于随机一致（不一致）');
  });

  it('0 <= kappa < 0.2 返回「极低一致」', () => {
    expect(interpretKappa(0)).toBe('极低一致');
    expect(interpretKappa(0.1)).toBe('极低一致');
    expect(interpretKappa(0.19999)).toBe('极低一致');
  });

  it('0.2 <= kappa < 0.4 返回「低一致」', () => {
    expect(interpretKappa(0.2)).toBe('低一致');
    expect(interpretKappa(0.3)).toBe('低一致');
    expect(interpretKappa(0.39999)).toBe('低一致');
  });

  it('0.4 <= kappa < 0.6 返回「中等一致」', () => {
    expect(interpretKappa(0.4)).toBe('中等一致');
    expect(interpretKappa(0.5)).toBe('中等一致');
    expect(interpretKappa(0.59999)).toBe('中等一致');
  });

  it('0.6 <= kappa < 0.8 返回「较高一致」', () => {
    expect(interpretKappa(0.6)).toBe('较高一致');
    expect(interpretKappa(0.7)).toBe('较高一致');
    expect(interpretKappa(0.79999)).toBe('较高一致');
  });

  it('kappa >= 0.8 返回「高度一致」', () => {
    expect(interpretKappa(0.8)).toBe('高度一致');
    expect(interpretKappa(0.9)).toBe('高度一致');
    expect(interpretKappa(1)).toBe('高度一致');
  });
});
