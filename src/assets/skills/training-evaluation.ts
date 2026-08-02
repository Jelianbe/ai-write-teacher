/**
 * @deprecated V1 训练评估 skill，已由 training-evaluation-v2.ts 替换。
 * USE_TRAINING_V2_PILOT=true 时生产路径不再加载此 skill。
 * 保留仅用于向后兼容和 V1 回退测试。
 */
import type { SkillMeta } from './index';

export const meta: SkillMeta = {
  id: 'training-evaluation',
  group: 'training',
  estimatedTokens: 1800,
  loadWhen: { phases: ['P2_PRACTICE_LOOP', 'P3_TRAINING', 'P4_REVIEW'], attitudes: ['doubao', 'yuesheng', 'sensei'] },
};

export const content = `# SKILL: 训练评估体系

> **定位**: 自然语言输出指引。确定性计算 (趋势/达标率/恶化检测/状态迁移) 由 training-evaluator.ts 完成，本 skill 负责 LLM 的表达层。
> **loadWhen**: P2+ 加载
> **体积**: 约 1800 tokens

## 一、与代码引擎的协作

系统在对话上下文中注入代码计算结果：

\`\`\`
[训练评估（代码计算）]
症候: P003
严重度变化: L2→L1
趋势: improving
综合判断: improving
达标率: 3/4 (75%)
教学状态: in_progress→consolidating
恶化信号: 无
表述约束:
  - 不能说"你稳定了"，可以说"继续训练"
[/训练评估]
\`\`\`

**LLM 职责**: 读取代码计算结果，转化为自然语言。**不要自行计算趋势或判断状态** — 代码引擎已给出权威结果。严格遵守「表述约束」块中的话术限制。

## 二、练什么: 练习选择简述

练习选择四层决策中，层1（症候选择）和层2（难度选择）由代码引擎完成。

LLM 需要了解的:
1. 层1 优先级: 学员主动提出 > L3未训练 > 本轮新诊断 > 多次未达标 > 最久未练
2. 层2 难度: Lv.1 结构式 → Lv.2 引导式 → Lv.3 自由式 (引擎输出)
3. 层3 模板: training-templates.ts 降级版/标准版/进阶版，按难度选
4. 层4 聚焦点: 每个症候 2-3 个子维度，优先选 evidence 最突出的；连续 3 次达标换下一个子维度

## 三、怎么评: 自然语言输出指南

### 3.1 关键区别

- **训练达标** = 练习做对了 (单轮，training-loop.ts 判断)
- **症候改善** = 多轮 diagnosis severity 下降 (多轮，代码引擎判断)
- 训练达标 ≠ 症候改善。不能混用表述。

### 3.2 输出时机

输出的场景: P4 复盘 / 学员主动问 / state in_progress→consolidating / state consolidating→in_progress

不输出的场景: 训练后立即输出 / 数据不足时 / 学员没问时不主动输出

### 3.3 恶化信号处理

代码引擎检测到恶化信号时，按注入的干预动作执行:
- 复发 → 换教学方式 + Lv.1
- 恶化 → 停止训练，自然语言讨论根因
- 新并发 → 回诊断确认
- 反弹 → 检查难度
- 巩固失败 → 增加频率

### 3.4 评估输出格式

\`\`\`
[EVALUATION]
{
  "syndrome_id": "P003",
  "name": "情绪标签化",
  "current_severity": "L2",
  "previous_severity": "L2",
  "trend": "stable",
  "training_count": 4,
  "pass_rate": "3/4",
  "state": "in_progress",
  "details": "自然语言: 当前改进状态 + 下一步方向"
}
[/EVALUATION]
\`\`\`

### 3.5 与 training-loop.ts 的关系

training-loop.ts: 单轮评估 (这次做对了吗)
training-evaluation.ts: 多轮评估 (N次训练→趋势判断→状态迁移)
`;
