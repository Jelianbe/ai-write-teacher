# DESIGN-002-B3c-2 完成报告

## 1. 任务概述

本批次实现 N3→N2 自动降级链路：当 `consecutiveFailedTrainings >= 3` 时触发从 N3_DIAGNOSE 降级到 N2_SCENE。同时将 `consecutiveFailedTrainings` 从占位值 0 改为从 teaching_history TrainingRecord 真实计算。

## 2. 文件修改清单

| 文件路径 | 修改类型 | 说明 |
|---------|---------|------|
| `src/services/diagnosis-service.ts` | 修改 | import TrainingRecord，替换 consecutiveFailedTrainings 占位为真实计算，移除注释 |
| `src/services/phase-mapper-resolver.ts` | 修改 | 扩展 PhaseMapperInput 新增 consecutiveFailedTrainings 字段，Step 1 后新增 N3 降级触发检查 |
| `src/services/phase-mapper-resolver.test.ts` | 修改 | 新增 4 个降级测试用例（E1-E4） |
| `src/services/chat-service.ts` | 修改 | import getTeachingHistory + TrainingRecord，resolver 调用前计算 consecutiveFailedTrainings 并传入 |
| `src/services/diagnosis-service.test.ts` | 修改 | 新增 shouldUnlockSyndrome 导出，新增 4 个测试用例（B1-B4） |
| `src/services/training-input-builder.ts` | 修改 | 清理 JSDoc 头部"待 3c 接入 TrainingRecord"残留注释 |
| `dev-docs/handover/reports/DESIGN-002-B3c-2-completion-report.md` | 新建 | 完成报告 |

## 3. 四闸验证结果

### 3.1 TypeScript 编译（tsc --noEmit）
- ✅ 通过：无编译错误

### 3.2 ESLint 检查
- ✅ 通过：仅显示一个关于 legacy selector syntax 的警告（不影响功能）

### 3.3 Jest 测试
- ✅ 通过：1536 个测试全部通过（1528 + 8 新增）
  - phase-mapper-resolver.test.ts：27 原有 + 4 新增 = 31 个测试通过
  - diagnosis-service.test.ts：原有 + 4 新增测试通过

### 3.4 文档同步
- ✅ 通过：完成报告已生成

## 4. 真源对照（7/7 命中表）

### 4.1 diagnosis-service.ts
- TrainingRecord type import：§3.1 规范
- TrainingRecord 过滤（按 syndromeId）：§3.1 规范
- consecutiveFailedTrainings 倒序连续 failed 计数：§3.1 规范
- 移除"待 training 模块上线后补完"注释：§3.1 规范

### 4.2 phase-mapper-resolver.ts
- PhaseMapperInput consecutiveFailedTrainings 字段定义：§3.2.1 规范
- N3_DOWNGRADE_THRESHOLD = 3 局部常量：§3.2.2 规范
- N3 降级触发检查位置（Step 1 之后、Step 2 之前）：§3.2.2 规范
- AI 显式输出优先判断（suggestedBeginnerLevel !== undefined）：§3.2.2 规范
- appliedRule: 4 复用规则4 编号：§3.2.2 规范

### 4.3 chat-service.ts
- getTeachingHistory + TrainingRecord import：§3.3 规范
- 仅 N3_DIAGNOSE 时计算（性能优化）：§3.3 规范
- try-catch 包裹，失败降级为 0：§3.3 规范
- consecutiveFailedTrainings 传入 resolver：§3.3 规范

### 4.4 training-input-builder.ts
- 移除"待 3c 接入 TrainingRecord"描述：§3.4 规范
- 保留 fsrsStability: null 占位说明：§3.4 规范
- 保留"实现说明（与交接文档 §4.2 的偏差）"段落：§3.4 规范

### 4.5 phase-mapper-resolver.test.ts
- E1: N3 + 3 次失败 → 降级到 N2：§4.2 A1 规范
- E2: N3 + 2 次失败 → 不降级：§4.2 A2 规范
- E3: N3 + AI 输出 N4 → AI 优先：§4.2 A3 规范
- E4: N2 + 3 次失败 → 不降级：§4.2 A4 规范
- 原 27 个测试不破坏：§4.3 规范

### 4.6 diagnosis-service.test.ts
- B1: 0 条 TrainingRecord → shouldUnlock=false：§4.2 B1 规范
- B2: 3 条 failed → shouldUnlock=true：§4.2 B2 规范
- B3: 末尾 passed → consecutiveFailedTrainings=0：§4.2 B3 规范
- B4: 其他症候不计入：§4.2 B4 规范

### 4.7 完成报告
- 本报告：按模板生成

## 5. 禁止事项核查

### 5.1 §2.2 禁止文件（12 个）
- ✅ 未修改任何禁止文件

### 5.2 其他禁止事项
- ✅ 未修改 phase-mapper.ts skill 内容
- ✅ 未实现 N2→N1 或更低降级（仅 N3→N2）
- ✅ 未实现降级冷却期
- ✅ 未实现降级 UI 通知
- ✅ 未修改 training-input-builder.test.ts（3c-1 已就绪）
- ✅ 未引入抽象函数共享 consecutiveFailedTrainings 计算逻辑（两处实现保持独立）

## 6. 与交接文档的偏差

### 6.1 chat-service.ts 字段名调整
- **偏差描述**：交接文档 §3.3 示例代码使用 `diagnosis.suggested_focus_syndrome_id`，实际使用 `diagnosis.current_teaching_focus_id`
- **原因**：DiagnosisResult 类型定义中使用 `current_teaching_focus_id` 字段（v11 新增），不存在 `suggested_focus_syndrome_id` 字段
- **影响**：无功能性影响，字段语义一致（均表示当前教学焦点症候 ID）

## 7. commit hash

待生成（git commit 后补充）

## 8. 总结

本批次已完成所有要求：
- diagnosis-service consecutiveFailedTrainings 真实计算完成
- phase-mapper-resolver N3 降级触发检查完成
- chat-service resolver 调用点传入 consecutiveFailedTrainings 完成
- training-input-builder JSDoc 残留注释清理完成
- 8 个新增测试用例全部通过
- 四闸验证全部通过
- 禁止事项核查通过