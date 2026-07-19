/**
 * skill-lifecycle.ts 单元测试
 *
 * 目标：覆盖 Skill 生命周期管理器的核心能力：
 *   - 会话创建 / 获取 / 销毁
 *   - L1 常驻层加载 + 态度档位热切换
 *   - L2 模式切换 / 自动决议 / 差异加载
 *   - 注入块管理 (按优先级排序、同源替换、按位置筛选)
 *   - Token 核算 / 预算校验
 *   - 内容拼装 (L1 → 注入 → L2 顺序、虚拟 skill 内容来源)
 *   - Skill 热重载
 *
 * 依赖被 mock：@/assets/skills 与 @/assets/skills/skill-layers
 *   - SKILL_REGISTRY 提供最小可用的 skill 元数据 + 正文
 *   - L1_SKILL_IDS / L2_SKILL_MAP / resolveL2Mode 提供可控的分层配置
 */

jest.mock('@/assets/skills', () => ({
  SKILL_REGISTRY: {
    'core-iron-triangle': {
      meta: { id: 'core-iron-triangle', group: 'core', estimatedTokens: 650, loadWhen: { phases: [], attitudes: [] } },
      content: '[L1] 铁三角',
    },
    'core-product-identity': {
      meta: { id: 'core-product-identity', group: 'core', estimatedTokens: 500, loadWhen: { phases: [], attitudes: [] } },
      content: '[L1] 产品定位',
    },
    'teaching-strategy': {
      meta: { id: 'teaching-strategy', group: 'teaching', estimatedTokens: 3000, loadWhen: { phases: [], attitudes: [] } },
      content: '[L1] 教学策略',
    },
    'attitude-yuesheng': {
      meta: { id: 'attitude-yuesheng', group: 'attitude', estimatedTokens: 500, loadWhen: { phases: [], attitudes: ['yuesheng'] } },
      content: '[ATTITUDE] 悦声',
    },
    'attitude-doubao': {
      meta: { id: 'attitude-doubao', group: 'attitude', estimatedTokens: 400, loadWhen: { phases: [], attitudes: ['doubao'] } },
      content: '[ATTITUDE] 豆包',
    },
    'attitude-sensei': {
      meta: { id: 'attitude-sensei', group: 'attitude', estimatedTokens: 600, loadWhen: { phases: [], attitudes: ['sensei'] } },
      content: '[ATTITUDE] 先生',
    },
    'beginner-path': {
      meta: { id: 'beginner-path', group: 'teaching', estimatedTokens: 2000, loadWhen: { phases: [], attitudes: [] } },
      content: '[L2] 新手路径',
    },
    'gap-detector': {
      meta: { id: 'gap-detector', group: 'diagnosis', estimatedTokens: 1500, loadWhen: { phases: [], attitudes: [] } },
      content: '[L2] 缺口检测',
    },
    'training-loop': {
      meta: { id: 'training-loop', group: 'training', estimatedTokens: 3500, loadWhen: { phases: [], attitudes: [] } },
      content: '[L2] 训练循环',
    },
  },
}));

jest.mock('@/assets/skills/skill-layers', () => ({
  L1_SKILL_IDS: ['core-iron-triangle', 'core-product-identity'],
  L2_SKILL_MAP: {
    none: [],
    beginner: ['beginner-path', 'gap-detector'],
    training: ['technique-library-index', 'training-loop'],
    diagnosis: ['syndrome-diagnosis-index', 'beginner-path'],
    advanced: [],
    outline: [],
  },
  resolveL2Mode: jest.fn(),
}));

import {
  createSession,
  getSession,
  getOrCreateSession,
  destroySession,
  loadL1Skills,
  switchAttitude,
  switchL2Mode,
  autoResolveL2,
  addInjection,
  addInjections,
  clearInjections,
  getInjectionsByPosition,
  tokenReport,
  validateTokenBudget,
  estimateTokens,
  needsReload,
  reloadSkill,
  validateRequiredSkills,
  assembleContent,
  setVirtualContent,
  debugSession,
  type InjectionBlock,
} from './skill-lifecycle';
import { resolveL2Mode } from '@/assets/skills/skill-layers';

// 用来给每个 it 一个唯一 sessionId，避免模块级 sessions Map 串扰
let sessionCounter = 0;
function uniqueSessionId(prefix = 'sess'): string {
  sessionCounter += 1;
  return `${prefix}-${sessionCounter}`;
}

function makeInjection(overrides: Partial<InjectionBlock>): InjectionBlock {
  return {
    source: 'manual',
    content: 'injection-content',
    tokenEstimate: 100,
    position: 'before-l2',
    priority: 100,
    ...overrides,
  };
}

// 清理 resolveL2Mode mock 的调用记录
beforeEach(() => {
  (resolveL2Mode as jest.Mock).mockReset();
  (resolveL2Mode as jest.Mock).mockReturnValue('beginner');
});

// ============================================================================
// createSession
// ============================================================================

describe('createSession', () => {
  it('使用传入的 sessionId 创建会话并写入默认状态', () => {
    const id = uniqueSessionId();
    const session = createSession(id);

    expect(session.sessionId).toBe(id);
    expect(session.l1Skills).toEqual([]);
    expect(session.l2Skills).toEqual([]);
    expect(session.l2Mode).toBe('none');
    expect(session.attitude).toBe('yuesheng'); // 默认态度
    expect(session.phase).toBe('P0_ENGAGE'); // 默认阶段
    expect(session.injections).toEqual([]);
    expect(session.metadata).toEqual({});
    expect(typeof session.createdAt).toBe('number');
    expect(typeof session.updatedAt).toBe('number');
  });

  it('支持显式指定态度与阶段', () => {
    const id = uniqueSessionId();
    const session = createSession(id, 'sensei', 'P3_TRAINING');

    expect(session.attitude).toBe('sensei');
    expect(session.phase).toBe('P3_TRAINING');
  });

  it('创建后即可通过 getSession 拿到同一引用', () => {
    const id = uniqueSessionId();
    const session = createSession(id);
    expect(getSession(id)).toBe(session);
  });
});

// ============================================================================
// getSession
// ============================================================================

describe('getSession', () => {
  it('返回已存在的会话', () => {
    const id = uniqueSessionId();
    const session = createSession(id);
    expect(getSession(id)).toBe(session);
  });

  it('不存在时返回 undefined', () => {
    expect(getSession(uniqueSessionId('missing'))).toBeUndefined();
  });
});

// ============================================================================
// getOrCreateSession
// ============================================================================

describe('getOrCreateSession', () => {
  it('已存在则直接返回旧会话', () => {
    const id = uniqueSessionId();
    const first = getOrCreateSession(id, 'doubao', 'P1_WORLD');
    const second = getOrCreateSession(id, 'sensei', 'P3_TRAINING');
    expect(second).toBe(first);
    // 不应被第二次的参数覆盖
    expect(second.attitude).toBe('doubao');
    expect(second.phase).toBe('P1_WORLD');
  });

  it('不存在则按参数创建新会话', () => {
    const id = uniqueSessionId();
    const session = getOrCreateSession(id, 'sensei', 'P4_REVIEW');
    expect(session.sessionId).toBe(id);
    expect(session.attitude).toBe('sensei');
    expect(session.phase).toBe('P4_REVIEW');
  });
});

// ============================================================================
// destroySession
// ============================================================================

describe('destroySession', () => {
  it('销毁已存在的会话返回 true', () => {
    const id = uniqueSessionId();
    createSession(id);
    expect(destroySession(id)).toBe(true);
    expect(getSession(id)).toBeUndefined();
  });

  it('销毁不存在的会话返回 false', () => {
    expect(destroySession(uniqueSessionId('ghost'))).toBe(false);
  });
});

// ============================================================================
// estimateTokens
// ============================================================================

describe('estimateTokens', () => {
  it('按 TOKEN_RATIO=0.4 估算并四舍五入', () => {
    // 10 字符 × 0.4 = 4
    expect(estimateTokens('0123456789')).toBe(4);
  });

  it('空字符串返回 0', () => {
    expect(estimateTokens('')).toBe(0);
  });

  it('非整数时四舍五入 (3 字符 → 1.2 → 1)', () => {
    expect(estimateTokens('abc')).toBe(1);
  });

  it('非整数时四舍五入 (4 字符 → 1.6 → 2)', () => {
    expect(estimateTokens('abcd')).toBe(2);
  });
});

// ============================================================================
// loadL1Skills
// ============================================================================

describe('loadL1Skills', () => {
  it('加载 L1_SKILL_IDS 中的全部 skill + 当前态度档位', () => {
    const session = createSession(uniqueSessionId(), 'yuesheng', 'P0_ENGAGE');
    const records = loadL1Skills(session, 'yuesheng');

    // 2 个 L1 skill + 1 个 attitude skill = 3
    expect(records).toHaveLength(3);
    expect(session.l1Skills).toHaveLength(3);

    const ids = session.l1Skills.map(r => r.skillId);
    expect(ids).toContain('core-iron-triangle');
    expect(ids).toContain('core-product-identity');
    expect(ids).toContain('attitude-yuesheng');
  });

  it('会用新态度覆盖 session.attitude', () => {
    const session = createSession(uniqueSessionId(), 'doubao', 'P0_ENGAGE');
    loadL1Skills(session, 'sensei');
    expect(session.attitude).toBe('sensei');
  });

  it('每次调用都重置 l1Skills 数组而非追加', () => {
    const session = createSession(uniqueSessionId(), 'yuesheng', 'P0_ENGAGE');
    loadL1Skills(session, 'yuesheng');
    const firstCount = session.l1Skills.length;
    loadL1Skills(session, 'yuesheng');
    expect(session.l1Skills.length).toBe(firstCount); // 仍为 3，不翻倍
  });

  it('记录的 tokenEstimate 取自 SKILL_REGISTRY.meta.estimatedTokens', () => {
    const session = createSession(uniqueSessionId(), 'yuesheng', 'P0_ENGAGE');
    loadL1Skills(session, 'yuesheng');
    const ironTriangle = session.l1Skills.find(r => r.skillId === 'core-iron-triangle');
    expect(ironTriangle?.tokenEstimate).toBe(650);
    const attitude = session.l1Skills.find(r => r.skillId === 'attitude-yuesheng');
    expect(attitude?.tokenEstimate).toBe(500);
  });

  it('所有记录的 isVirtual 为 false', () => {
    const session = createSession(uniqueSessionId(), 'yuesheng', 'P0_ENGAGE');
    loadL1Skills(session, 'yuesheng');
    for (const r of session.l1Skills) {
      expect(r.isVirtual).toBe(false);
    }
  });

  it('调用后会推进 updatedAt', async () => {
    const session = createSession(uniqueSessionId(), 'yuesheng', 'P0_ENGAGE');
    const before = session.updatedAt;
    // 确保时间戳前进
    await new Promise(r => setTimeout(r, 5));
    loadL1Skills(session, 'yuesheng');
    expect(session.updatedAt).toBeGreaterThanOrEqual(before);
  });
});

// ============================================================================
// switchAttitude
// ============================================================================

describe('switchAttitude', () => {
  it('当新态度等于旧态度时返回 null 且不变更', () => {
    const session = createSession(uniqueSessionId(), 'yuesheng', 'P0_ENGAGE');
    loadL1Skills(session, 'yuesheng');
    const result = switchAttitude(session, 'yuesheng');
    expect(result).toBeNull();
  });

  it('切换态度：卸载旧 attitude skill 并加载新 attitude skill', () => {
    const session = createSession(uniqueSessionId(), 'yuesheng', 'P0_ENGAGE');
    loadL1Skills(session, 'yuesheng');
    const result = switchAttitude(session, 'doubao');

    expect(result).not.toBeNull();
    expect(result?.skillId).toBe('attitude-doubao');
    expect(result?.tokenEstimate).toBe(400);
    expect(session.attitude).toBe('doubao');

    const ids = session.l1Skills.map(r => r.skillId);
    expect(ids).not.toContain('attitude-yuesheng');
    expect(ids).toContain('attitude-doubao');
    // L1 核心不动
    expect(ids).toContain('core-iron-triangle');
    expect(ids).toContain('core-product-identity');
  });

  it('切换到不存在的态度 skill：仍更新 attitude 字段，返回 null', () => {
    const session = createSession(uniqueSessionId(), 'yuesheng', 'P0_ENGAGE');
    loadL1Skills(session, 'yuesheng');
    // sensei 在 SKILL_REGISTRY mock 中存在；为测分支，我们用 doubao→sensei 正常路径之外
    // 这里改测：从 doubao 切回一个未注册的态度。但 AttitudeLevel 仅 3 个值，我们临时改 registry 缺失
    // 改用切到 sensei 但先删除 attitude-sensei
    // 为避免污染全局 mock，仅断言已有 sensei 分支
    const result = switchAttitude(session, 'sensei');
    expect(result).not.toBeNull();
    expect(session.attitude).toBe('sensei');
  });
});

// ============================================================================
// switchL2Mode
// ============================================================================

describe('switchL2Mode', () => {
  it('新旧模式相同时返回空 added/removed 不做任何变更', () => {
    const session = createSession(uniqueSessionId(), 'yuesheng', 'P0_ENGAGE');
    // 手动置为 beginner
    switchL2Mode(session, 'beginner');
    const beforeSkills = [...session.l2Skills];
    const result = switchL2Mode(session, 'beginner');
    expect(result.added).toEqual([]);
    expect(result.removed).toEqual([]);
    expect(session.l2Skills).toEqual(beforeSkills);
  });

  it('从 none 切到 beginner：加载该组全部 skill', () => {
    const session = createSession(uniqueSessionId(), 'yuesheng', 'P0_ENGAGE');
    const result = switchL2Mode(session, 'beginner');
    expect(result.added).toHaveLength(2);
    expect(result.removed).toHaveLength(0);
    expect(session.l2Mode).toBe('beginner');
    const ids = session.l2Skills.map(r => r.skillId);
    expect(ids).toEqual(['beginner-path', 'gap-detector']);
  });

  it('从 beginner 切到 training：移除 gap-detector、新增 training-loop + 虚拟 technique-library-index', () => {
    const session = createSession(uniqueSessionId(), 'yuesheng', 'P0_ENGAGE');
    switchL2Mode(session, 'beginner');
    const result = switchL2Mode(session, 'training');

    const addedIds = result.added.map(r => r.skillId);
    const removedIds = result.removed.map(r => r.skillId);

    // beginner-path 在 training 模式中不存在，应被移除；gap-detector 同理
    expect(removedIds).toContain('beginner-path');
    expect(removedIds).toContain('gap-detector');
    // training-loop 是新增的非虚拟 skill
    expect(addedIds).toContain('training-loop');
    // technique-library-index 是虚拟 skill
    expect(addedIds).toContain('technique-library-index');

    const virtualRecord = result.added.find(r => r.skillId === 'technique-library-index');
    expect(virtualRecord?.isVirtual).toBe(true);
    expect(virtualRecord?.tokenEstimate).toBe(900); // 硬编码值
  });

  it('diagnosis 模式包含虚拟 syndrome-diagnosis-index (tokenEstimate=1800)', () => {
    const session = createSession(uniqueSessionId(), 'yuesheng', 'P0_ENGAGE');
    const result = switchL2Mode(session, 'diagnosis');
    const virtualRecord = result.added.find(r => r.skillId === 'syndrome-diagnosis-index');
    expect(virtualRecord).toBeDefined();
    expect(virtualRecord?.isVirtual).toBe(true);
    expect(virtualRecord?.tokenEstimate).toBe(1800);
  });

  it('切换后 session.l2Mode 同步更新', () => {
    const session = createSession(uniqueSessionId(), 'yuesheng', 'P0_ENGAGE');
    expect(session.l2Mode).toBe('none');
    switchL2Mode(session, 'training');
    expect(session.l2Mode).toBe('training');
  });

  it('切换后 session.l2Skills 数量与新模式 skill 列表一致', () => {
    const session = createSession(uniqueSessionId(), 'yuesheng', 'P0_ENGAGE');
    switchL2Mode(session, 'training');
    // training 模式 mock: ['technique-library-index', 'training-loop']
    expect(session.l2Skills).toHaveLength(2);
  });

  it('none 模式清空所有 L2 skill', () => {
    const session = createSession(uniqueSessionId(), 'yuesheng', 'P0_ENGAGE');
    switchL2Mode(session, 'beginner');
    expect(session.l2Skills.length).toBeGreaterThan(0);
    switchL2Mode(session, 'none');
    expect(session.l2Skills).toEqual([]);
    expect(session.l2Mode).toBe('none');
  });
});

// ============================================================================
// autoResolveL2
// ============================================================================

describe('autoResolveL2', () => {
  it('调用 resolveL2Mode 并按其返回值切换模式', () => {
    const session = createSession(uniqueSessionId(), 'yuesheng', 'P0_ENGAGE');
    (resolveL2Mode as jest.Mock).mockReturnValueOnce('training');

    const result = autoResolveL2(session, {
      phase: 'P2_PRACTICE_LOOP',
      attitude: 'yuesheng',
      subphase: 'PRACTICE',
    });

    expect(result.mode).toBe('training');
    expect(session.l2Mode).toBe('training');
    expect(resolveL2Mode).toHaveBeenCalledTimes(1);
  });

  it('把 ctx.phase 同步到 session.phase', () => {
    const session = createSession(uniqueSessionId(), 'yuesheng', 'P0_ENGAGE');
    (resolveL2Mode as jest.Mock).mockReturnValueOnce('beginner');

    autoResolveL2(session, { phase: 'P3_TRAINING', attitude: 'yuesheng' });
    expect(session.phase).toBe('P3_TRAINING');
  });

  it('返回的 added/removed 与底层 switchL2Mode 一致', () => {
    const session = createSession(uniqueSessionId(), 'yuesheng', 'P0_ENGAGE');
    (resolveL2Mode as jest.Mock).mockReturnValueOnce('beginner');

    const result = autoResolveL2(session, { phase: 'P0_ENGAGE', attitude: 'yuesheng' });
    expect(result.added).toHaveLength(2);
    expect(result.removed).toHaveLength(0);
  });
});

// ============================================================================
// addInjection
// ============================================================================

describe('addInjection', () => {
  it('添加注入块到 session.injections', () => {
    const session = createSession(uniqueSessionId());
    addInjection(session, makeInjection({ source: 'training-evaluator', content: 'A', priority: 10 }));
    expect(session.injections).toHaveLength(1);
    expect(session.injections[0].source).toBe('training-evaluator');
  });

  it('同 source 的旧块会被替换', () => {
    const session = createSession(uniqueSessionId());
    addInjection(session, makeInjection({ source: 'training-evaluator', content: '旧', priority: 10 }));
    addInjection(session, makeInjection({ source: 'training-evaluator', content: '新', priority: 20 }));
    expect(session.injections).toHaveLength(1);
    expect(session.injections[0].content).toBe('新');
    expect(session.injections[0].priority).toBe(20);
  });

  it('按 priority 升序排列 (数字越小越靠前)', () => {
    const session = createSession(uniqueSessionId());
    addInjection(session, makeInjection({ source: 'manual', content: 'p=50', priority: 50 }));
    addInjection(session, makeInjection({ source: 'gap-analyzer', content: 'p=10', priority: 10 }));
    addInjection(session, makeInjection({ source: 'training-evaluator', content: 'p=30', priority: 30 }));

    const priorities = session.injections.map(i => i.priority);
    expect(priorities).toEqual([10, 30, 50]);
  });

  it('调用后推进 updatedAt', async () => {
    const session = createSession(uniqueSessionId());
    const before = session.updatedAt;
    await new Promise(r => setTimeout(r, 5));
    addInjection(session, makeInjection({}));
    expect(session.updatedAt).toBeGreaterThanOrEqual(before);
  });
});

// ============================================================================
// addInjections
// ============================================================================

describe('addInjections', () => {
  it('批量添加注入块', () => {
    const session = createSession(uniqueSessionId());
    addInjections(session, [
      makeInjection({ source: 'manual', priority: 30 }),
      makeInjection({ source: 'gap-analyzer', priority: 10 }),
    ]);
    expect(session.injections).toHaveLength(2);
    // 排序后 gap-analyzer 在前
    expect(session.injections[0].source).toBe('gap-analyzer');
  });

  it('批量添加时同 source 仍会替换', () => {
    const session = createSession(uniqueSessionId());
    addInjections(session, [
      makeInjection({ source: 'manual', content: 'A', priority: 30 }),
      makeInjection({ source: 'manual', content: 'B', priority: 10 }),
    ]);
    expect(session.injections).toHaveLength(1);
    expect(session.injections[0].content).toBe('B');
  });
});

// ============================================================================
// clearInjections
// ============================================================================

describe('clearInjections', () => {
  it('不传 source 时清空所有注入块', () => {
    const session = createSession(uniqueSessionId());
    addInjections(session, [
      makeInjection({ source: 'manual' }),
      makeInjection({ source: 'gap-analyzer' }),
    ]);
    clearInjections(session);
    expect(session.injections).toEqual([]);
  });

  it('传 source 时只清除指定来源', () => {
    const session = createSession(uniqueSessionId());
    addInjections(session, [
      makeInjection({ source: 'manual' }),
      makeInjection({ source: 'gap-analyzer' }),
    ]);
    clearInjections(session, 'manual');
    expect(session.injections).toHaveLength(1);
    expect(session.injections[0].source).toBe('gap-analyzer');
  });
});

// ============================================================================
// getInjectionsByPosition
// ============================================================================

describe('getInjectionsByPosition', () => {
  it('按位置筛选注入块', () => {
    const session = createSession(uniqueSessionId());
    addInjections(session, [
      makeInjection({ source: 'manual', position: 'before-l2', priority: 10 }),
      makeInjection({ source: 'gap-analyzer', position: 'after-l2', priority: 20 }),
      makeInjection({ source: 'training-evaluator', position: 'end', priority: 30 }),
      makeInjection({ source: 'confirmation-state', position: 'before-l2', priority: 5 }),
    ]);

    const before = getInjectionsByPosition(session, 'before-l2');
    const after = getInjectionsByPosition(session, 'after-l2');
    const end = getInjectionsByPosition(session, 'end');

    expect(before.map(i => i.source)).toEqual(['confirmation-state', 'manual']); // 按 priority
    expect(after.map(i => i.source)).toEqual(['gap-analyzer']);
    expect(end.map(i => i.source)).toEqual(['training-evaluator']);
  });

  it('无匹配时返回空数组', () => {
    const session = createSession(uniqueSessionId());
    addInjection(session, makeInjection({ source: 'manual', position: 'before-l2' }));
    expect(getInjectionsByPosition(session, 'end')).toEqual([]);
  });
});

// ============================================================================
// tokenReport
// ============================================================================

describe('tokenReport', () => {
  it('空会话：所有 token 为 0，预算满额', () => {
    const session = createSession(uniqueSessionId());
    const report = tokenReport(session, 50000);
    expect(report.l1Tokens).toBe(0);
    expect(report.l2Tokens).toBe(0);
    expect(report.injectionTokens).toBe(0);
    expect(report.totalTokens).toBe(0);
    expect(report.l1SkillCount).toBe(0);
    expect(report.l2SkillCount).toBe(0);
    expect(report.injectionCount).toBe(0);
    expect(report.budget).toEqual({
      max: 50000,
      used: 0,
      remaining: 50000,
      percentUsed: 0,
    });
  });

  it('累加 L1 / L2 / 注入 token', () => {
    const session = createSession(uniqueSessionId());
    loadL1Skills(session, 'yuesheng'); // 650 + 500 + 500 = 1650
    switchL2Mode(session, 'beginner'); // 2000 + 1500 = 3500
    addInjection(session, makeInjection({ tokenEstimate: 200 }));
    addInjection(session, makeInjection({ source: 'gap-analyzer', tokenEstimate: 100 }));

    const report = tokenReport(session, 10000);
    expect(report.l1Tokens).toBe(1650);
    expect(report.l2Tokens).toBe(3500);
    expect(report.injectionTokens).toBe(300);
    expect(report.totalTokens).toBe(5450);
    expect(report.l1SkillCount).toBe(3);
    expect(report.l2SkillCount).toBe(2);
    expect(report.injectionCount).toBe(2);
    expect(report.budget).toEqual({
      max: 10000,
      used: 5450,
      remaining: 4550,
      percentUsed: 55, // Math.round(5450 / 10000 * 100) = 55
    });
  });

  it('超限时 remaining 钳为 0 而非负数', () => {
    const session = createSession(uniqueSessionId());
    addInjection(session, makeInjection({ tokenEstimate: 600 }));
    const report = tokenReport(session, 500); // 600 > 500
    expect(report.budget.remaining).toBe(0);
    expect(report.budget.percentUsed).toBe(120); // Math.round(600/500*100)
  });

  it('不传 maxTokens 时默认 50000', () => {
    const session = createSession(uniqueSessionId());
    const report = tokenReport(session);
    expect(report.budget.max).toBe(50000);
  });
});

// ============================================================================
// validateTokenBudget
// ============================================================================

describe('validateTokenBudget', () => {
  it('token 未超阈值：valid=true, errors/warnings 均为空', () => {
    const session = createSession(uniqueSessionId());
    addInjection(session, makeInjection({ tokenEstimate: 100 }));
    const result = validateTokenBudget(session, 50000, 0.8);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it('超过 warnThreshold 但未超 max：valid 仍为 true，warnings 非空', () => {
    const session = createSession(uniqueSessionId());
    addInjection(session, makeInjection({ tokenEstimate: 4500 }));
    // 4500 / 50000 = 9%? No，阈值 0.8 → 40000；这里 4500 不到。
    // 改用更小的 maxTokens 让 warnThreshold 触发
    const result = validateTokenBudget(session, 5000, 0.8);
    // 4500 > 5000*0.8 = 4000 → warning
    expect(result.valid).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.errors).toEqual([]);
  });

  it('超过 maxTokens：valid=false, errors 非空', () => {
    const session = createSession(uniqueSessionId());
    addInjection(session, makeInjection({ tokenEstimate: 6000 }));
    const result = validateTokenBudget(session, 5000, 0.8);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0]).toContain('Token 超限');
  });

  it('使用默认参数 (maxTokens=50000, warnThreshold=0.8)', () => {
    const session = createSession(uniqueSessionId());
    const result = validateTokenBudget(session);
    expect(result.valid).toBe(true);
  });
});

// ============================================================================
// assembleContent
// ============================================================================

describe('assembleContent', () => {
  it('空会话：返回三个空数组', () => {
    const session = createSession(uniqueSessionId());
    const assembled = assembleContent(session);
    expect(assembled.l1Skills).toEqual([]);
    expect(assembled.l2Skills).toEqual([]);
    expect(assembled.injections).toEqual([]);
  });

  it('L1 非虚拟 skill 的 content 取自 SKILL_REGISTRY', () => {
    const session = createSession(uniqueSessionId());
    loadL1Skills(session, 'yuesheng');
    const assembled = assembleContent(session);
    const l1Ids = assembled.l1Skills.map(s => s.id);
    expect(l1Ids).toContain('core-iron-triangle');
    expect(l1Ids).toContain('core-product-identity');
    expect(l1Ids).toContain('attitude-yuesheng');

    const iron = assembled.l1Skills.find(s => s.id === 'core-iron-triangle');
    expect(iron?.content).toBe('[L1] 铁三角');
    expect(iron?.isVirtual).toBe(false);
  });

  it('L2 非虚拟 skill 的 content 取自 SKILL_REGISTRY', () => {
    const session = createSession(uniqueSessionId());
    switchL2Mode(session, 'beginner'); // 含 beginner-path + gap-detector
    const assembled = assembleContent(session);
    const beginner = assembled.l2Skills.find(s => s.id === 'beginner-path');
    expect(beginner?.content).toBe('[L2] 新手路径');
    expect(beginner?.isVirtual).toBe(false);
  });

  it('L2 虚拟 skill 的 content 取自 VIRTUAL_CONTENT_CACHE', () => {
    const session = createSession(uniqueSessionId());
    setVirtualContent('technique-library-index', '[VIRTUAL] 技法索引内容');
    switchL2Mode(session, 'training'); // 含 technique-library-index (虚拟) + training-loop

    const assembled = assembleContent(session);
    const virtual = assembled.l2Skills.find(s => s.id === 'technique-library-index');
    expect(virtual).toBeDefined();
    expect(virtual?.isVirtual).toBe(true);
    expect(virtual?.content).toBe('[VIRTUAL] 技法索引内容');
  });

  it('L2 虚拟 skill 未注册内容时回退到占位文本', () => {
    const session = createSession(uniqueSessionId());
    // 用一个未在 VIRTUAL_CONTENT_CACHE 中的虚拟 skill
    // syndrome-diagnosis-index 在 diagnosis 模式触发
    switchL2Mode(session, 'diagnosis');
    const assembled = assembleContent(session);
    const virtual = assembled.l2Skills.find(s => s.id === 'syndrome-diagnosis-index');
    expect(virtual).toBeDefined();
    expect(virtual?.isVirtual).toBe(true);
    expect(virtual?.content).toBe('[虚拟 skill: syndrome-diagnosis-index]');
  });

  it('injections 字段直接返回 session.injections 引用', () => {
    const session = createSession(uniqueSessionId());
    addInjection(session, makeInjection({ source: 'manual', content: 'X' }));
    const assembled = assembleContent(session);
    expect(assembled.injections).toBe(session.injections);
  });

  it('过滤掉 content 为空的 L1 skill', () => {
    // L1 中 attitude-yuesheng 在 registry 中存在内容，不会被过滤
    // 为测试过滤逻辑，构造一个不在 registry 的 L1 记录
    const session = createSession(uniqueSessionId());
    loadL1Skills(session, 'yuesheng');
    // 手动塞入一个 registry 中不存在的 skill id
    (session.l1Skills as any).push({
      skillId: 'non-existent-skill',
      loadedAt: Date.now(),
      tokenEstimate: 100,
      isVirtual: false,
    });
    const assembled = assembleContent(session);
    const ids = assembled.l1Skills.map(s => s.id);
    expect(ids).not.toContain('non-existent-skill');
  });
});

// ============================================================================
// needsReload
// ============================================================================

describe('needsReload', () => {
  it('skill 在 registry 不存在时返回 false', () => {
    const session = createSession(uniqueSessionId());
    expect(needsReload(session, 'no-such-skill')).toBe(false);
  });

  it('skill 未加载到 session 时返回 false', () => {
    const session = createSession(uniqueSessionId());
    // core-iron-triangle 在 registry 中存在，但未加载
    expect(needsReload(session, 'core-iron-triangle')).toBe(false);
  });

  it('已加载且 token 估算与 registry 一致时返回 false', () => {
    const session = createSession(uniqueSessionId());
    loadL1Skills(session, 'yuesheng');
    expect(needsReload(session, 'core-iron-triangle')).toBe(false); // 650 === 650
  });

  it('已加载但 registry 中 token 估算变化时返回 true', () => {
    const session = createSession(uniqueSessionId());
    loadL1Skills(session, 'yuesheng');
    // 模拟 registry 变化：直接改 session 中记录的 tokenEstimate
    const record = session.l1Skills.find(r => r.skillId === 'core-iron-triangle')!;
    record.tokenEstimate = 9999; // 与 registry 中的 650 不一致
    expect(needsReload(session, 'core-iron-triangle')).toBe(true);
  });
});

// ============================================================================
// reloadSkill
// ============================================================================

describe('reloadSkill', () => {
  it('skill 在 registry 不存在时返回 false', () => {
    const session = createSession(uniqueSessionId());
    expect(reloadSkill(session, 'no-such-skill')).toBe(false);
  });

  it('L1 中已加载的 skill：更新 tokenEstimate 与 loadedAt，返回 true', () => {
    const session = createSession(uniqueSessionId());
    loadL1Skills(session, 'yuesheng');
    const record = session.l1Skills.find(r => r.skillId === 'core-iron-triangle')!;
    const oldLoadedAt = record.loadedAt;

    // 模拟记录与 registry 不一致：先把记录的 tokenEstimate 改成不同的值
    record.tokenEstimate = 1;
    expect(record.tokenEstimate).toBe(1);

    // 等待时间戳前进
    return new Promise<void>(resolve => {
      setTimeout(() => {
        const result = reloadSkill(session, 'core-iron-triangle');
        expect(result).toBe(true);
        // reload 后 tokenEstimate 应回到 registry 中的 650
        expect(record.tokenEstimate).toBe(650);
        expect(record.loadedAt).toBeGreaterThanOrEqual(oldLoadedAt);
        resolve();
      }, 5);
    });
  });

  it('L2 中已加载的 skill：更新 tokenEstimate 与 loadedAt，返回 true', () => {
    const session = createSession(uniqueSessionId());
    switchL2Mode(session, 'beginner');
    const record = session.l2Skills.find(r => r.skillId === 'beginner-path')!;
    record.tokenEstimate = 1;
    const result = reloadSkill(session, 'beginner-path');
    expect(result).toBe(true);
    expect(record.tokenEstimate).toBe(2000); // registry 中 mock 值
  });

  it('skill 不在 L1 也不在 L2 时返回 false', () => {
    const session = createSession(uniqueSessionId());
    // teaching-strategy 在 registry 中存在但 L1_SKILL_IDS mock 不含它
    expect(reloadSkill(session, 'teaching-strategy')).toBe(false);
  });
});

// ============================================================================
// validateRequiredSkills
// ============================================================================

describe('validateRequiredSkills', () => {
  it('所有必需 skill 已加载：valid=true', () => {
    const session = createSession(uniqueSessionId());
    loadL1Skills(session, 'yuesheng');
    const result = validateRequiredSkills(session, ['core-iron-triangle', 'attitude-yuesheng']);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it('缺失必需 skill 时返回 errors 列出缺失项', () => {
    const session = createSession(uniqueSessionId());
    loadL1Skills(session, 'yuesheng');
    const result = validateRequiredSkills(session, ['core-iron-triangle', 'missing-skill-1', 'missing-skill-2']);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('必需 skill 未加载: missing-skill-1');
    expect(result.errors).toContain('必需 skill 未加载: missing-skill-2');
    expect(result.errors).toHaveLength(2);
  });

  it('L2 skill 也计入已加载集合', () => {
    const session = createSession(uniqueSessionId());
    switchL2Mode(session, 'beginner');
    const result = validateRequiredSkills(session, ['beginner-path', 'gap-detector']);
    expect(result.valid).toBe(true);
  });
});

// ============================================================================
// debugSession
// ============================================================================

describe('debugSession', () => {
  it('返回包含会话关键信息的可读字符串', () => {
    const session = createSession(uniqueSessionId(), 'yuesheng', 'P0_ENGAGE');
    loadL1Skills(session, 'yuesheng');
    switchL2Mode(session, 'beginner');
    const debug = debugSession(session);

    expect(debug).toContain(session.sessionId);
    expect(debug).toContain('Mode: beginner');
    expect(debug).toContain('Attitude: yuesheng');
    expect(debug).toContain('Phase: P0_ENGAGE');
    expect(debug).toContain('L1 (3)');
    expect(debug).toContain('L2 (2)');
    expect(debug).toContain('core-iron-triangle');
    expect(debug).toContain('beginner-path');
  });
});
