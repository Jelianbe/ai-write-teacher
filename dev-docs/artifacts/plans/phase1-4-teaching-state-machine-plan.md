# Plan: Phase 1.4 教学状态机

## 元信息
- 日期：2026-07-12
- Agent：架构师
- 关联 spec：[phase1-4-teaching-state-machine-spec.md](../specs/phase1-4-teaching-state-machine-spec.md)

## 实现策略

Phase 1.4 分 5 步实现，1 新建 + 4 修改，净增约 180 行。

核心思路：
1. 纯函数 `validatePhaseTransition` 放在 `src/services/phase-validator.ts`（与 diagnosis-parser 同层，纯函数无副作用）
2. `commitDiagnosis` 接入校验：在事务第 4 步前判断合法性，合法才写 phase
3. teaching-strategy.ts 新增 3.9 节 + 更新 3.8 节 suggested_phase 说明
4. 对话页 header 加阶段标签（PhaseLabel 组件，简洁文字）
5. chat-store onComplete 刷新 currentPhase

---

## 步骤详情

### 步骤 1：新建 phase-validator.ts（DoD-1）

**文件**：`src/services/phase-validator.ts`（新建）

```typescript
import type { TeachingPhase } from '../types/db';

/**
 * 教学阶段迁移合法性校验（纯函数）。
 * 规则：P0→P1→P2 单向递进，拒绝跳级和回退。
 * - 同阶段（P0→P0 等）：合法（无迁移）
 * - P0→P1、P1→P2：合法（正常递进）
 * - P0→P2：不合法（跳级）
 * - P2→P1、P2→P0、P1→P0：不合法（回退）
 */
export function validatePhaseTransition(
  current: TeachingPhase,
  suggested: TeachingPhase,
): boolean {
  if (current === suggested) return true; // 同阶段，无迁移
  const order: TeachingPhase[] = ['P0_ENGAGE', 'P1_WORLD', 'P2_PRACTICE_LOOP'];
  const currentIdx = order.indexOf(current);
  const suggestedIdx = order.indexOf(suggested);
  // 只允许向后迁移 1 步
  return suggestedIdx === currentIdx + 1;
}
```

**验证**：8 种迁移组合（3×3 矩阵去掉同阶段 3 个 = 6 个，加同阶段 3 个 = 9 个，但同阶段都是 true，实际只需验证 6 个跨阶段）。

---

### 步骤 2：修改 diagnosis-dao.ts 接入校验（DoD-2, DoD-3, DoD-10）

**文件**：`src/db/dao/diagnosis-dao.ts`（修改）

**改动点 1**：import 加 `validatePhaseTransition`

```typescript
import { validatePhaseTransition } from '../../services/phase-validator';
```

**改动点 2**：commitDiagnosis 第 3 步 phase 计算逻辑（line 88 附近）

原代码：
```typescript
const phase: TeachingPhase = result.suggested_phase ?? (await getPhase(result.session_id));
```

改为：
```typescript
const currentPhase = await getPhase(result.session_id);
let phase: TeachingPhase = currentPhase;
if (result.suggested_phase) {
  if (validatePhaseTransition(currentPhase, result.suggested_phase)) {
    phase = result.suggested_phase;
  } else {
    if (__DEV__) {
      console.warn(
        `[commitDiagnosis] 拒绝不合法阶段迁移: ${currentPhase} → ${result.suggested_phase}`,
      );
    }
    // phase 保持 currentPhase，不合法迁移不写入
  }
}
```

**改动点 3**：第 4 步 teaching_state UPDATE（line 112-117）

原代码：
```typescript
if (result.suggested_phase) {
  await db.runAsync(
    `UPDATE teaching_state SET current_phase = ?, updated_at = ? WHERE session_id = ?`,
    [result.suggested_phase, now, result.session_id],
  );
}
```

改为：
```typescript
if (result.suggested_phase && phase !== currentPhase) {
  // 仅合法迁移才写入（phase 已在步骤 3 计算为 suggested_phase）
  await db.runAsync(
    `UPDATE teaching_state SET current_phase = ?, updated_at = ? WHERE session_id = ?`,
    [phase, now, result.session_id],
  );
}
```

**关键**：`phase` 变量在步骤 3 和步骤 4 一致使用，保证 `sessions.diagnosis_summary.current_phase` 与 `teaching_state.current_phase` 同步（DoD-3）。不合法迁移时 `phase === currentPhase`，诊断数据仍写入（DoD-10），只是 phase 不变。

---

### 步骤 3：修改 teaching-strategy.ts（DoD-4, DoD-5）

**文件**：`src/assets/skills/teaching-strategy.ts`（修改）

**改动点 1**：3.8 节 suggested_phase 说明更新（line 226 附近）

原：
```
- suggested_phase (string): 仅需阶段迁移时填，取值 P0_ENGAGE / P1_WORLD / P2_PRACTICE_LOOP
```

改为：
```
- suggested_phase (string): 仅在阶段迁移信号出现时填（P0→P1 用户确认"对"/展示文本；P1→P2 首次诊断出症候）。日常对话不填。取值 P0_ENGAGE / P1_WORLD / P2_PRACTICE_LOOP。系统会校验迁移合法性（P0→P1→P2 单向递进），不合法的迁移建议会被拒绝。
```

**改动点 2**：3.8 节末尾（红线之后）追加 3.9 节

```markdown
### 3.9 教学阶段行为指引

> 教学分三个阶段递进，每个阶段有明确的教学重点和迁移信号。

#### P0_ENGAGE（建立投入）
- **教学重点**：倾听、总结确认、建立信任。让用户说完。
- **禁止行为**：不诊断（用户还没说完）、不训练、不给建议
- **典型话术**："我理一下，你的意思是……对吗？"
- **迁移信号**：用户确认"对""是的" / 用户主动展示写作文本 / 用户明确请求评价
- **迁移动作**：在诊断块中填 `"suggested_phase": "P1_WORLD"`

#### P1_WORLD（暴露问题）
- **教学重点**：提问引导用户自己发现问题。可开始隐性诊断（诊断块中附 syndromes），但暂不训练。
- **禁止行为**：不直接给答案、不替用户写、不堆叠多个问题
- **典型话术**："你有没有想过，这段文字的视角是谁？主角知道这件事吗？"
- **迁移信号**：首次诊断出症候（诊断块 syndromes 数组非空）
- **迁移动作**：在诊断块中填 `"suggested_phase": "P2_PRACTICE_LOOP"`

#### P2_PRACTICE_LOOP（训练循环）
- **教学重点**：诊断→训练→反馈→新问题。可主动给练习任务（学员自己写，AI 反馈）。
- **禁止行为**：不替用户写句子、不堆叠建议（一次聚焦 1-2 个症候）
- **典型话术**："试试把这段改成第一人称限制视角，写完我给你反馈。"
- **迁移信号**：无（终态阶段，持续训练循环）
- **迁移动作**：不填 suggested_phase

#### 迁移规则（系统强制）
- P0→P1→P2 单向递进
- 不允许跳级（P0→P2 会被系统拒绝）
- 不允许回退（P2→P0 会被系统拒绝）
- 不合法的 suggested_phase 会被忽略，保持当前阶段
```

---

### 步骤 4：修改对话页 header 加阶段标签（DoD-6, DoD-8, DoD-11）

**文件**：`src/app/(tabs)/index.tsx`（修改）

**改动点 1**：import 加 `currentPhase`

```typescript
const {
  messages,
  isStreaming,
  streamingContent,
  error,
  currentAttitude,
  currentPhase,  // 新增
  initSession,
  sendMessage,
  setAttitude,
  clearError,
} = useChatStore();
```

**改动点 2**：headerBar 左侧加阶段标签

```tsx
<View style={styles.headerBar}>
  <Text style={styles.phaseLabel}>
    {currentPhase === 'P0_ENGAGE' ? '建立投入' :
     currentPhase === 'P1_WORLD' ? '暴露问题' : '训练循环'}
  </Text>
  <View style={{ flex: 1 }} />
  <AttitudeIndicator
    currentAttitude={currentAttitude}
    onSelect={setAttitude}
  />
</View>
```

**改动点 3**：styles 加 phaseLabel

```typescript
phaseLabel: {
  fontSize: 13,
  color: '#6b7280',
  fontWeight: '500',
},
```

**布局**：阶段标签在 header 左侧，态度指示器在右侧（`flex: 1` 占位推开）。不冲突（R3 缓解）。

---

### 步骤 5：修改 chat-store onComplete 刷新 currentPhase（DoD-7, DoD-9）

**文件**：`src/store/chat-store.ts`（修改）

**改动点**：onComplete 回调中增加 currentPhase 刷新

原：
```typescript
onComplete: async () => {
  await get().loadMessages();
  set({ isStreaming: false, streamingContent: '' });
},
```

改为：
```typescript
onComplete: async () => {
  await get().loadMessages();
  // 刷新 currentPhase（commitDiagnosis 可能写入新阶段）
  const sessionId = get().currentSessionId;
  if (sessionId) {
    const { phase } = await serviceLoadAttitudeState(sessionId);
    set({ currentPhase: phase });
  }
  set({ isStreaming: false, streamingContent: '' });
},
```

**注意**：`serviceLoadAttitudeState` 已在 chat-service.ts 导出（line 45-53），内部调用 `getTeachingState` 读取 `current_phase`。复用此函数避免新增 DAO 调用。

---

## 文件改动汇总

| 文件 | 操作 | 改动行数 |
|------|------|---------|
| `src/services/phase-validator.ts` | 新建 | ~20 行 |
| `src/db/dao/diagnosis-dao.ts` | 修改（import + 第3步 + 第4步） | ~15 行净增 |
| `src/assets/skills/teaching-strategy.ts` | 修改（3.8 更新 + 3.9 新增） | ~50 行净增 |
| `src/app/(tabs)/index.tsx` | 修改（import + header + styles） | ~15 行净增 |
| `src/store/chat-store.ts` | 修改（onComplete） | ~5 行净增 |

**总计**：1 新建 + 4 修改，~105 行净增

---

## 验证清单

- [ ] DoD-1：phase-validator.ts 8 种迁移组合验证
- [ ] DoD-2：commitDiagnosis 接入 validatePhaseTransition
- [ ] DoD-3：sessions.diagnosis_summary 与 teaching_state phase 一致
- [ ] DoD-4：teaching-strategy.ts 3.9 节存在
- [ ] DoD-5：3.8 节 suggested_phase 说明更新
- [ ] DoD-6：对话页 header 阶段标签可见
- [ ] DoD-7：阶段变化后 UI 自动更新
- [ ] DoD-8：UI 不暴露枚举值
- [ ] DoD-9：onComplete 刷新 currentPhase
- [ ] DoD-10：不合法迁移不阻断诊断写入
- [ ] DoD-11：UI 不暴露内部编号
- [ ] DoD-12：tsc 0 错误

---

**签名**：架构师 / 2026-07-12
