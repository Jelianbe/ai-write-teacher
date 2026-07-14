import type { SkillMeta } from './index';

export const meta: SkillMeta = {
  id: 'phase-mapper',
  group: 'core',
  estimatedTokens: 800,
  loadWhen: { phases: ['P1_WORLD', 'P2_PRACTICE_LOOP', 'P3_TRAINING', 'P4_REVIEW'], attitudes: ['doubao', 'yuesheng', 'sensei'] },
};

export const content = `# SKILL: N 系与 P 系阶段映射矩阵

> **来源**: 后端审计（Phase 2 修复 F7）
> **定位**: 解决 beginner-path.ts（N0-N4 五阶段）和 teaching-strategy.ts（P0-P4 五阶段）两套生命周期之间的结构性矛盾
> **loadWhen**: P1+ 加载。仅当学员同时被标注了 N 系阶段和 P 系阶段时全量激活
> **体积**: 约 800 tokens

## 问题

两套生命周期从未被显式映射：

\`\`\`
beginner-path.ts  N系：N0（建立投入）  -> N1（基础元件）  -> N2（场景构建）  -> N3（问题诊断）  -> N4（独立创作）
teaching-strategy  P系：P0（首次交互）    -> P1（世界观）    -> P2（练习循环）  -> P3（训练）      -> P4（复盘）
\`\`\`

如果学员处于 N2 但系统 phase = P1——AI 收到的指令是矛盾的：beginner-path 说 N2阶段"不诊断"，teaching-strategy 说 P1 可以开始"隐性诊断"。

## 15 格决策矩阵

\`\`\`
        | P0 首次交互 | P1 世界观 | P2 练习循环   | P3 训练     | P4 复盘
────────┼────────────┼───────────┼───────────────┼────────────┼──────────
N0 投入  | 保持 N0     | 保持 N0    | 保持 N0       | 保持 N0     | 保持 N0
N1 元件  | 保持 N1     | 保持 N1    | 保持 N1       | 保持 N1     | 保持 N1
N2 场景  | 保持 N2     | 保持 N2    | **使用 N2**   | 保持 N2     | 保持 N2
N3 诊断  | 使用 P      | 使用 P     | 使用 P        | 使用 P      | 使用 P
N4 创作  | 使用 P      | 使用 P     | 使用 P        | 使用 P      | 使用 P
\`\`\`

## 决策规则

### 规则1：N 系优先（学员处于 N0-N2 时）

如果学员处于 N0/N1/N2，无论系统 phase 是什么——**教学行为以 N 系为准**。
- N0-N2 的 P 系 phase 被"虚拟挂起"——不执行 P 系的教学策略
- 例外：如果系统 phase = P0（首次交互），且学员处于 N0——两者都指向"建立投入"，行为一致，不冲突

### 规则2：N3-N4 切换到 P 系

如果学员处于 N3/N4——**教学行为以 P 系为准**。
- N3 的"问题诊断"阶段对应 P2（练习循环）
- N4 的"独立创作"阶段对应 P3/P4（训练/复盘）
- beginner-path.ts 中 N3 的约束已不再适用（"不诊断"→改为"正常诊断"）

### 规则3：系统 phase 降级时

- N3 + P1 → 使用 P（N3 即已有文本，P1 世界观阶段的教学策略对 N3 学员太浅，按 P2 处理）
- N2 + P3 → 使用 N（P3 训练阶段要求学员自己练，但 N2 学员还不会自己练——降级到 N2 生成式练习）

### 规则4：默认回退

如果 N 系进度未知（未存储或丢失）——默认为 N3（问题诊断阶段），使用 P 系。
`;
