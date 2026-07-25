# 月笙五层架构体系

## 架构总览

```
┌─────────────────────────────────────────────┐
│               训练层                          │  练习、反馈、进步
│     Training Layer                           │
├─────────────────────────────────────────────┤
│               展示层                          │  UI/UX、交互、可视化
│   Presentation Layer                         │
├─────────────────────────────────────────────┤
│               教学层                          │  原则、策略、态度、话术
│    Teaching Layer                            │
├─────────────────────────────────────────────┤
│               识别层                          │  症候诊断、问题识别
│  Recognition Layer                           │
├─────────────────────────────────────────────┤
│               记忆层                          │  画像、历史、跨会话聚合
│     Memory Layer                             │
└─────────────────────────────────────────────┘
```

**基本原则**：下层为上层提供输入，上层不可直接调用下层内部逻辑。
例如：教学层从识别层拿"诊断结论"，但不可参与诊断过程。

---

## 第一层：记忆层（Memory Layer）

### 定位
学生数据的持久化与聚合。所有跨会话、跨用户的数据最终落在这里。

### 当前已有
| 组件 | 状态 | 路径 |
|------|------|------|
| `student_model` 表 | ✅ 骨架 | [dao/student-model-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/student-model-dao.ts) |
| `diagnosis_results` 表 | ✅ 完整 | [db/schema.ts](file:///d:/teacher/yuesheng-android/src/db/schema.ts) |
| `attitude_preference` 写入 | ✅ 已实现 | chat-store.ts（persistAttitudeTx） |
| 诊断结果持久化 | ✅ 已实现 | commitDiagnosis |
| 跨会话症候聚合 → syndromeProfile | ✅ **已完成** | [student-profile.ts](file:///d:/teacher/yuesheng-android/src/services/student-profile.ts) computeSyndromeProfile |
| 能力等级推断 proficiency | ✅ **已完成** | student-profile.ts inferProficiency |
| 认知风格推断 cognitiveStyle | ✅ **已完成** | student-profile.ts inferCognitiveStyle |
| 学习停滞检测 stagnation | ✅ **已完成** | student-profile.ts detectStagnation |
| 优先聚焦症候排序 prioritizeSyndromes | ✅ **已完成** | student-profile.ts prioritizeSyndromes |
| 教学状态 teachingState | ✅ **已完成** | student-profile.ts inferTeachingState |
| 三步推理注入 formatProfileText | ✅ **已完成** | student-profile.ts formatProfileText（三步推理结构） |
| Prompt 注入 buildStudentContext | ✅ **已完成** | student-profile.ts buildStudentContext → chat-service.ts 4.1 |
| 记忆合并策略（ADD/UPDATE/NO_OP） | ✅ **已完成** | [diagnosis-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/diagnosis-dao.ts) commitDiagnosis step 0 |
| 教学历史读写 teachingHistory | ✅ **已完成** | [student-model-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/student-model-dao.ts) append/getTeachingHistory |
| FSRS 卡片持久化（app_state 表） | ✅ **已完成** | [schema.ts](file:///d:/teacher/yuesheng-android/src/db/schema.ts) app_state + [syndrome-scheduler.ts](file:///d:/teacher/yuesheng-android/src/services/syndrome-scheduler.ts) |
| `teacher_suggestion` 表 | ✅ **已完成** | [migrations.ts](file:///d:/teacher/yuesheng-android/src/db/migrations.ts) v8 + [teacher-suggestion-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/teacher-suggestion-dao.ts)（任务级教学建议，与 `active_problem` 症候级正交——active_problem 记"学员有什么问题"，teacher_suggestion 记"教练布置了什么训练任务"；只存 guide/train 档位，encourage/defer 不入库；二态 active/resolved；同 session active 数 ≥ 3 时 FIFO 淘汰最旧；R2 修正：从 SCHEMA_V1 移除，只放 migration v8，与 attached_files 模式一致） |
| `editor_observation` 表 | ✅ **已完成** | [migrations.ts](file:///d:/teacher/yuesheng-android/src/db/migrations.ts) v9 + [editor-observation-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/editor-observation-dao.ts)（Editor 叙事层观察持久化，与 diagnosis_results 技术层诊断正交——diagnosis_results 记"文本有什么症候"，editor_observation 记"叙事层观察到什么"；Editor 返回 observation 后总是写入，即使 Teacher 未触发也写；记录 pronounced_count/against_count/teacher_triggered 中间状态供阈值审计；UNIQUE(session_id, message_id) 同消息覆盖；R2 修正：从 SCHEMA_V1 移除，只放 migration v9，与 attached_files 模式一致） |

### 待补全
| 事项 | 优先级 | 对应开源参考 |
|------|--------|-------------|
| BKT 能力图谱冷启动 | P1 | OATutor（当前 proficiency+teachingState 不够用时再上） |
| 证据链体系（四级证据） | P2 | 参考项目 evidence 表设计 |
| 训练成熟度评估（maturity） | P2 | DeepTutor learning/policy.py |

---

## 第二层：识别层（Recognition Layer）

### 定位
核心诊断引擎。识别用户文本中的写作问题，输出结构化诊断结果。包含**两个子检测模块**——症候诊断（文本质量检测）和差距检测（意图-执行一致性检测），同层并行运行，共享输出规范。

### 当前已有
| 组件 | 状态 | 路径 |
|------|------|------|
| P003-P013 症候定义 | ✅ **已改造（校准型）** | [syndrome-diagnosis.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/syndrome-diagnosis.ts) |
| 症候类型速查 | ✅ 保留 | syndrome-diagnosis.ts 症候类型速查表 |
| 严重度三维标定 | ✅ **已完成** | syndrome-diagnosis.ts 统一标定表（覆盖范围/读者影响/修复成本）|
| 诊断输出规范（写作技巧） | ✅ **已完成** | syndrome-diagnosis.ts 末尾 |
| 意图-执行差距检测 | ✅ **已完成** | [gap-detector.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/gap-detector.ts)（G001-G004，双模式运行）|
| 诊断解析器 | ✅ 完整 | [diagnosis-parser.ts](file:///d:/teacher/yuesheng-android/src/services/diagnosis-parser.ts) |
| 长文本渐进式诊断（MapReduce） | ✅ **已完成** | [progressive-diagnosis.ts](file:///d:/teacher/yuesheng-android/src/services/progressive-diagnosis.ts) |
| 第二层后置校验 | ✅ **已完成** | [diagnosis-validator.ts](file:///d:/teacher/yuesheng-android/src/services/diagnosis-validator.ts)（JSON schema + V-03/V-01）|
| P008 测试用例 | ✅ 已出 | [p008-test-cases.md](file:///d:/teacher/yuesheng-android/dev-docs/artifacts/testing/p008-test-cases.md) |
| 边界案例验证集 | ✅ **已完成** | [boundary-cases.md](file:///d:/teacher/yuesheng-android/dev-docs/artifacts/testing/boundary-cases.md)（10 个用例）|

### 待补全
| 事项 | 优先级 | 说明 |
|------|--------|------|
| 差距检测边界验证用例 | P1 | 为 G001-G004 补充 6-8 个边界测试文本 |
| 诊断锁定边界系统化（置信度门槛/质疑计数） | P1 | 锁定的前提条件系统化 |
| FABRIC feedback_summary 字段 | P1 | 诊断输出加方向性反馈字段 |
| few-shot 锚点嵌入症候 skill | P1 | 每个症候配 3 个锚点（L2/边界/L1），+~1500 tokens |
| 经典原则溯源层 | P2 | 当前只有症候定义，缺原则来源 |
| evidence 四级证据链 | P2 | text/pattern/statistical/comparison |

**改造说明**：已从"检测型"（硬指标+示例）改造为"校准型"（核心问题+判断原则+例外情况）。

### 识别层子模块结构

```
识别层
  ├─ 症候诊断模块 (P 系)
  │    分析对象：文本质量
  │    判断基准：写作技法规范
  │    激活条件：始终可用
  │    输出格式：[YS_DIAGNOSIS]
  │    skill: syndrome-diagnosis.ts
  │
  └─ 差距检测模块 (G 系)
       分析对象：意图 vs 文本的一致性
       判断基准：作者声明 / 体裁+文本推断
       激活条件：显式（有意图声明）/ 推断（置信度≥medium）
       输出格式：[GAP_DETECT]
       skill: gap-detector.ts

两个模块同层并行，共享同一输出规则约束（每次不超过 2 条）。
同一问题同时适配两模块时，P 系优先。
```

### 三层 Agent 架构（P4-007，已工程化）

> 来源：V2-方向2 验证最佳配置（Precision 85.7% + 0 误报）+ Editor Agent 设计规范
> 文档：[editor-agent-design.md](file:///d:/teacher/yuesheng-android/dev-docs/research/editor-agent-design.md)
> 交接：[P4-007 批 1](file:///d:/teacher/yuesheng-android/dev-docs/handover/P4-007-reviewer-gate-integration.md) / [批 2](file:///d:/teacher/yuesheng-android/dev-docs/handover/P4-007-batch2-editor-routing.md)

识别层引入"审稿门控"机制，从"单次 LLM 调用自主诊断"演进为"三层 Agent 路由"：

```
用户提交文本
  ↓
Reviewer Agent（reviewer.ts）—— 审稿门控
  输出: [YS_REVIEW]{verdict, matched_signals, needs_editor}
  ↓
  ├─ PASS + needs_editor=true → Editor Agent（editor-observation.ts）→ 叙事层观察
  │                              输出: [YS_EDITOR]
  ├─ PASS + needs_editor=false → 直接返回（审稿通过）
  └─ FAIL → Diagnosis Agent（syndrome-diagnosis.ts）→ 症候诊断
              输出: [YS_DIAGNOSIS]（matched_signals 注入增强）
```

| 组件 | 状态 | 路径 |
|------|------|------|
| Reviewer skill | ✅ **已工程化** | [reviewer.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/reviewer.ts) |
| Reviewer service | ✅ **已工程化** | [reviewer-service.ts](file:///d:/teacher/yuesheng-android/src/services/reviewer-service.ts) |
| Reviewer parser/validator | ✅ **已工程化** | [reviewer-parser.ts](file:///d:/teacher/yuesheng-android/src/services/reviewer-parser.ts) / [reviewer-validator.ts](file:///d:/teacher/yuesheng-android/src/services/reviewer-validator.ts) |
| Editor skill | ✅ **已工程化** | [editor-observation.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/editor-observation.ts) |
| Editor service | ✅ **已工程化** | [editor-service.ts](file:///d:/teacher/yuesheng-android/src/services/editor-service.ts) |
| Editor parser/validator | ✅ **已工程化** | [editor-parser.ts](file:///d:/teacher/yuesheng-android/src/services/editor-parser.ts) / [editor-validator.ts](file:///d:/teacher/yuesheng-android/src/services/editor-validator.ts) |
| chat-service 接入 | ✅ **批 1+批 2 完成** | [chat-service.ts](file:///d:/teacher/yuesheng-android/src/services/chat-service.ts) sendMessage Reviewer 门控阶段 |
| feature flag | ✅ `REVIEWER_GATE.ENABLED`（默认 false） | [shared-constants.ts](file:///d:/teacher/yuesheng-android/src/config/shared-constants.ts) |

**设计要点**：
- **诊断不是默认动作**：Reviewer 先判 PASS/FAIL，PASS 走 Editor 观察（不贴标签），FAIL 才走 Diagnosis
- **两阶段调用**：先调 Reviewer LLM（非流式），再调 Editor 或 Diagnosis LLM（流式）
- **严格降级**：Reviewer 失败/超时/解析失败 → 走现有单次调用流程（零回归）
- **成本控制**：needs_editor flag 控制 PASS 时是否触发 Editor

---

## 第三层：教学层（Teaching Layer）

### 定位
教学策略与执行。根据诊断结果和学生画像，决定"怎么教"。

### 当前已有
| 组件 | 状态 | 路径 |
|------|------|------|
| 态度档位（doubao/yuesheng/sensei） | ✅ 完整 | [assets/skills/attitude-*.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/) |
| 五阶段状态机（P0-P4） | ✅ 完整 | [assets/skills/teaching-strategy.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/teaching-strategy.ts)（`suggested_phase` 决策）+ [services/training-evaluator.ts](file:///d:/teacher/yuesheng-android/src/services/training-evaluator.ts)（教学状态迁移）|
| Skill 装载系统（shouldLoadSkill） | ✅ 完整 | [services/skill-dispatcher.ts](file:///d:/teacher/yuesheng-android/src/services/skill-dispatcher.ts) |
| 核心铁三角 | ✅ 已精简 | [assets/skills/core-iron-triangle.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/core-iron-triangle.ts)（仅教练定位+找根因）|
| 教练行动（A001-A011） | ✅ 已精简 | [assets/skills/coaching-actions.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/coaching-actions.ts)（A012 已移至教学策略§8 认知冲突模板）|
| 教学策略（含轨道B四种方式） | ✅ **已完成增强** | [assets/skills/teaching-strategy.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/teaching-strategy.ts)（§八 苏格拉底追问/镜像反馈/认知冲突/直接告知，含 A012 模板 + 反馈规范）|
| 学员状态→教学方式映射 | ✅ **已完成** | teaching-strategy.ts §8.3.1（8种学员状态映射）|
| 能力状态四阶段映射 | ✅ **已完成** | teaching-strategy.ts §8.3.2（identified/in_progress/consolidating/mastered）|
| 快速判断路径 | ✅ **已完成** | teaching-strategy.ts §8.3.3（4步决策树）|
| 学员自主控制入口 | ✅ **已完成** | teaching-strategy.ts §九（8种学员意图回应规范 + 可调参数）|
| student_context Prompt 注入 | ✅ **已完成** | chat-service.ts 4.1（buildStudentContext + 三步推理注入）|
| 闭环教学循环效果追踪 | ✅ **已完成** | student-profile.ts buildStrategyEffectiveness + chat-service.ts 4.3 注入 |
| 训练模板库（含评估标准） | ✅ **已增强** | [assets/skills/training-templates.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/training-templates.ts)（三段式构建块组合——问题说明/核心阐述/改进方法，11症候×3级难度+进阶变体，旁路旧模板已备份）|
| 零基础教学路径（N0-N4） | ✅ **已完成** | [assets/skills/beginner-path.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/beginner-path.ts)（五阶段链路+10个单元练习+降级规则+N系与P系切换逻辑）|
| 诊断确认机制 | ✅ **已完成** | [assets/skills/diagnosis-confirmation.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/diagnosis-confirmation.ts)（7种确认状态+5种回应处理+再评估流程+话术模板+训练模板前置依赖）|
| N/P 阶段映射矩阵 | ✅ **已完成** | [assets/skills/phase-mapper.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/phase-mapper.ts)（15格决策矩阵+4条规则+N系优先）|
| 训练循环运行时 | ✅ **已完成** | [assets/skills/training-loop.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/training-loop.ts)（4阶段流程+反馈评估+结果记录+轮次控制+中断处理+升级检测）|
| 训练评估体系 | ✅ **已完成** | [assets/skills/training-evaluation.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/training-evaluation.ts)（练习选择四层决策+三级难度体系+多轮改善/恶化判断+教学状态迁移+恶化信号检测）|
| 验证规则 | ✅ 完整 | [assets/skills/validation-rules.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/validation-rules.ts) |
| 场景规则 | ✅ 完整 | [assets/skills/scenario-rules.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/scenario-rules.ts) |
| 高级阶段 | ✅ **已增强** | [assets/skills/advanced-phases.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/advanced-phases.ts)（新增 P3 FSRS 复习调度指引）|
| 参考抽屉 | ❌ 已删除 | P4-001 批 1 已合并进 coaching-actions.ts，reference-drawer.ts 移除 |

### 待补全
| 事项 | 优先级 | 说明 |
|------|--------|------|
| 三阶段行为规则细化 | **P2** | 场景->动作->模板的精细映射 |
| 症候诊断画像同步 | **P2** | inferTeachingState 和 training-evaluation.ts 的 teaching_state 判断合并为统一逻辑 |
| F9 FSRS 链路开通 | **P3** | 训练达标触发 FSRS 复习调度（当前训练达标数据不入 FSRS） |
| 展示层建设 | **P3** | 按 backend-audit-plan.md 展示层摸底清单推进 |

---

## 第四层：展示层（Presentation Layer）

### 定位
前端 UI/UX。诊断结果展示、对话交互、设置页面等。

### 当前已有
| 组件 | 状态 | 路径 |
|------|------|------|
| 对话页（Tab 首页） | ✅ 已优化 | [tabs/index.tsx](file:///d:/teacher/yuesheng-android/src/app/%28tabs%29/index.tsx) |
| 书架页（Tab 2） | ✅ | [tabs/bookshelf.tsx](file:///d:/teacher/yuesheng-android/src/app/%28tabs%29/bookshelf.tsx) |
| 应用页（Tab 3） | ✅ | [tabs/apps.tsx](file:///d:/teacher/yuesheng-android/src/app/%28tabs%29/apps.tsx) |
| Tab 排序（书架 对话 应用） | ✅ 已调整 | 前期完成 |
| 诊断结果显示 | ✅ 已实现 | 聊天消息中的诊断块展示 |
| ErrorBoundary | ✅ 已实现 | 全局错误捕获 |

### 待补全
| 事项 | 优先级 | 说明 |
|------|--------|------|
| 诊断确认交互 UI | **P1** | 学员可以点"同意"/"不同意" → 触发确认机制 |
| 学生画像可视化 | **P1** | 显示当前症候分布、进步趋势、能力等级 |
| 训练成熟度展示 | **P2** | "学习仪表盘"视图 |

---

## 第五层：训练层（Training Layer）

### 定位
刻意练习与反馈闭环。学员在诊断后进入的练习环节。

### 当前已有
| 组件 | 状态 | 路径 |
|------|------|------|
| 训练阶段（P3_TRAINING） | ✅ 部分实现 | [services/training-evaluator.ts](file:///d:/teacher/yuesheng-android/src/services/training-evaluator.ts)（教学状态迁移 + 练习选择四层决策）|
| FSRS 间隔复习调度 | ❌ 已移除 | T-011 + T-051 已移除（死代码清理，见整改清单 §5.2.5）|
| P3 复习调度指引 | ✅ **已完成** | [advanced-phases.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/advanced-phases.ts) FSRS 指引段落 |

### 待补全
| 事项 | 优先级 | 说明 |
|------|--------|------|
| 训练任务生成 | **P1** | 根据诊断症候生成针对性的改写/填空/扩写等练习 |
| 练习反馈评分 | **P1** | 对学员的练习结果做评估，回写记忆层 |
| 症候毕业机制 | **P2** | 当 teachingState=mastered 持续 N 轮确认后，自动毕业；症候从 L3→L1→已毕业的完整生命周期 |

---

## 各层依赖关系

```
记忆层  →  识别层  →  教学层  →  展示层
  ↑                        ↓
  └──────── 训练层 ←───────┘
```

- **记忆层**为所有上层提供学生画像数据
- **识别层**读取记忆层的诊断历史辅助当前判断
- **教学层**使用识别层输出的诊断结论 + 记忆层的画像决定教学方式
- **训练层**从教学层触发，结果回写记忆层
- **展示层**展示所有层的输出结果

---

## P0 优先级路线

| 层级 | P0 任务 | 依赖 |
|------|---------|------|
| 记忆层 | 跨会话症候聚合 → diagnostic_profile | 依赖 diagnosis_results 表数据（已有） |
| 记忆层 | 能力等级推断 proficiency | 依赖上一步的症候聚合 |
| 记忆层 | `toPromptText()` → Prompt 注入 | 依赖以上两个计算 |
| 识别层 | 长文本渐进式诊断 | 独立，无外部依赖 |
| 教学层 | 教学方式选择（轨道B） | 依赖识别层输出的症候属性 |
| 教学层 | student_context 注入 | 依赖记忆层的 `toPromptText()` |
| 训练层 | 训练任务生成 | 依赖识别层的诊断输出 |

---

## 当前状态摘要

| 层级 | 完成度 | 备注 |
|------|--------|------|
| 🟡 记忆层 | 20% | 表结构存在，画像计算全缺 |
| 🟢 识别层 | 70% | 症候改造完成，渐进式诊断未做 |
| 🟡 教学层 | 50% | Skill 内容完备，但缺少注入逻辑和方式选择 |
| 🟢 展示层 | 80% | UI 基本完备，缺画像可视化 |
| 🔴 训练层 | 10% | 只有状态机定义，无实际训练内容 |
