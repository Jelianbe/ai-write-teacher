# 教学机组件审计状态清单

## 审计完成

| 组件 | 审计方式 | 文件 |
|------|---------|------|
| 识别层诊断系统 | GStack 根源审查 ✅ | syndrome-diagnosis.ts, progressive-diagnosis.ts |
| 诊断确认机制 | 新建+审查 ✅ | diagnosis-confirmation.ts |
| 训练层运行时 | 新建+审查 ✅ | training-loop.ts, training-evaluation.ts |
| 训练模板 | 重构+审查 ✅ | training-templates.ts |
| 后端全链路审计 | GStack 全局 ✅ | chat-service.ts, diagnosis-validator.ts, diagnosis-parser.ts, student-profile.ts 等 |

## 未审计（本次扫描目标）

### 教学层核心（最大风险）

| 文件 | tokens | 风险判断 | 原因 |
|------|--------|---------|------|
| teaching-strategy.ts | **4800** | 🔴 高 | 从 feedback-cognition.ts 粗暴合并，可能有重复/矛盾/过时的内容 |
| coaching-actions.ts | **2000** | 🔴 高 | A012 被删除，A001-A011 的假设是否仍然成立？ |
| technique-library.ts | **5400** | 🟡 中 | T001-T025 是否有冗余或过时的技法？ |
| beginner-path.ts | **3200** | 🟡 中 | N0-N4 是否与 teaching-strategy 彻底对齐？ |
| advanced-phases.ts | **1800** | 🟢 低 | P2-P4 迁移规则是否与 training-evaluation 兼容？ |
| phase-mapper.ts | **800** | 🟢 低 | 刚新建，尚待验证 |

### 记忆层（数据回流相关）

| 文件 | tokens | 风险判断 | 原因 |
|------|--------|---------|------|
| student-profile.ts | **未知** | 🔴 高 | F8 审计注释标注有两套状态逻辑并存 |
| fsrs-scheduler.ts | **未知** | 🟡 中 | F9 标注"训练达标不触发 FSRS" |
| syndrome-tracker.service.ts | **未知** | 🟡 中 | 症候追踪服务的假设是否合理 |
| student-model-dao.ts | **未知** | 🟢 低 | DAO 层一般不出设计问题 |
| teaching-state-dao.ts | **未知** | 🟢 低 | DAO 层 |

### 服务层

| 文件 | 风险判断 | 原因 |
|------|---------|------|
| phase-validator.ts | 🟡 中 | Phase 迁移的验证逻辑是否被有效消费？ |
| attitude-advisor.service.ts | 🟢 低 | 态度选择逻辑 |
| progress-service.ts | 🟢 低 | 进度追踪 |
