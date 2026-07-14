# Spec: 后端系统性审计 — 灵魂拷问与审计边界

## 元信息
- 日期：2026-07-14
- Agent：产品官
- 关联 Phase：五层架构全层覆盖（识别层 · 教学层 · 训练层 · 展示层 · 记忆层）
- 状态：待用户确认

## 需求背景

深耕教学机时，架构的"内聚性"和"连接性"从未被系统性审视。目前各层有独立文件、独立逻辑，但层与层之间的数据契约、异常传播、状态一致性从未经过对抗式验证。

典型的风险场景：
- 识别层产出了一个症候 → 教学层确认了 → 训练层跑了 3 轮 → 效果写回记忆层了 → **下一轮对话 AI 看到的是正确的画像吗？**
- 这条链路上的每一步都有假设，但没有一个端到端的测试来证明它走得通。

---

## 核心问题清单（11 个灵魂拷问）

### Q1 识别层的"正确性"用什么来保证？

syndrome-diagnosis.ts 定义了 11 个症候（P003-P013）的诊断标准、严重度三维标定、重叠优先级规则、诊断锚点示例。但是：

**"正确"的定义是什么？**
- AI 的输出是否严格按照 JSON schema 产出？诊断块解析器 parseDiagnosis 能处理 AI 的格式漂移吗？
- 症候重叠优先级有 8 条规则（P003 vs P008 谁优先等）——AI 真实输出中这些规则可复现吗？还是 AI 实际在凭感觉输出？
- P001 和 P002 已合并，但 progressive-diagnosis.ts 中硬编码了过时的 P001-P010（第 37-40 行）。**这个文件到底在用哪套症候体系？**
- gap-detector.ts 的推断模式（inferred）置信度低时不输出 GAP_DETECT——谁来验证 AI 确实遵守了这条规则？

**证据在哪里？** 不要说"AI 很聪明所以会做对"。给我一个边界测试集，覆盖最少产的诊断场景和最刁钻的症候叠加场景。

---

### Q2 诊断确认这个"锁扣"真的扣上了吗？

diagnosis-confirmation.ts 定义了 7 种确认状态（unconfirmed → awaiting → confirmed/tentative/contested/revised/rejected），并且声明这是"识别层输出 → 教学层执行之间的锁扣"。

但是：
- chat-service.ts 第 100-121 行确实做了确认/质疑的意图检测（基于关键词匹配）。但关键词只有 8 个确认词 + 5 个质疑词——学员说"我觉得不是这个原因"算质疑吗？"好像不太对"算质疑吗？这些模糊表达的处理规则在哪？
- 确认状态的变化目前只影响 active_problem 表，但 training-loop.ts 的训练入口需要检查诊断确认状态（要求 confirmed/tentative）。**training-loop.ts 的代码里，从哪里读取这个状态？** 我在 training-loop.ts 中只看到了它引用了 diagnosis-confirmation，但代码中没有看到显式的状态检查。这是 AI 驱动的行为规范，还是代码层面的强制闸门？
- 如果学员质疑（contested）后启动再评估，diagnosis-confirmation.ts 说 AI 应"追加更精确的证据"或"修正诊断"。这个再评估流程由谁触发？如何保证 AI 在下一轮确实执行了再评估而不是忽略质疑？

**证据在哪里？** 写一个测试：学员说"我不觉得" → 确认状态变成 contested → 系统阻止训练进入。这条链路走通了吗？

---

### Q3 教学层的分层框架有两套，谁能告诉我哪一套是"真"的？

teaching-strategy.ts §5 定义了三层学员分层：
> 新手层 → 进阶层 → 高基础层

beginner-path.ts 定义了 N0-N4 五级路径：
> N0（建立投入）→ N1（基础元件）→ N2（场景构建）→ N3（问题诊断）→ N4（独立创作）

**这两套框架的关系是什么？**
- §5 的三层和 N 系的五级是映射关系还是正交关系？一个"新手层"学员，应该在 N0 还是 N1 还是 N2？
- beginner-path.ts 说 "N2 完成后首次接触诊断概念"（第 34 行），teaching-strategy.ts 说 "P1_WORLD 可以开始隐性诊断"（第 287 行）。如果学员处于 N1 阶段但主动展示了文本——诊断还是不诊断？
- N3 说"全量激活 P 系 + A 系 + T 系"（第 37 行），但 N0-N2 阶段不诊断。chat-service.ts 的 buildSystemPrompt 是按 phase（P0/P1/P2）加载 skills 的，不是按 N 系加载的。**N 系和 P 系之间的 phase 映射在哪里？**

**证据在哪里？** 列出一个学员从零基础到独立创作的完整路径，标注每一步使用的是哪套框架的哪条规则。如果两者冲突，以谁为准？

---

### Q4 训练循环的"确认前置条件"是纸面上的还是代码里的？

training-loop.ts 反复声明：
> "诊断确认状态为 confirmed 或 tentative 时，AI 必须按照本规范执行训练循环"

但 training-loop.ts 是一个 SKILL 文件（prompt 指令），不是可执行的代码。**谁来强制执行这个前置条件？**

- 如果 AI 在诊断后直接进入了训练（跳过了确认），系统层面有什么阻止机制？
- chat-service.ts 中，sendMessage 的流程是：buildSystemPrompt → 注入画像 → 注入锁定诊断 → streamChat。这里面没有确认状态检查。
- 如果 AI 热情高涨，在一轮对话中同时完成了"诊断+确认+训练+反馈"，系统是允许还是禁止？

**证据在哪里？** 当前的 chat-service.ts 流程中，找到"训练开始前检查确认状态"的代码。如果找不到，说明这个前置条件只是一个建议，不是闸门。

---

### Q5 FSRS 调度器连接了训练层和记忆层，但数据从哪来到哪去？

fsrs-scheduler.ts 实现了 FSRS-5 核心算法，syndrome-scheduler.ts 负责桥接（我还没有读完这个文件）。chat-service.ts 第 164-182 行把 FSRS 调度注入到 system prompt。

但是：
- FSRS 的输入是训练达标记录（training-loop.ts 阶段4），但 training-loop.ts 不在代码执行层面——它是 prompt 指令。AI 在对话中完成训练后，**谁会调用 scheduleReview？** chat-service.ts 只调用了 processNewDiagnosis，不是 scheduleReview。
- severityToRating 映射（L3→1, L2→2, L1→3）只在 fsrs-scheduler.ts 中定义了。但 diagnosis_results 表存储的是 severity（L1/L2/L3），不是 rating（1/2/3/4）。**转换发生在哪里？**
- FSRS 卡片存储在 app_state 表中（key-value），但 card 的更新要看 syndrome-scheduler.ts 的实现。我还没追踪完这个链路的完整代码路径。

**证据在哪里？** 从"AI 完成了训练"→"FSRS 卡片更新"→"下一轮对话看到到期提醒"，完整的数据流路径，标注每个步骤由哪段代码/哪个 prompt 指令执行。

---

### Q6 训练评估的"多轮判断"依赖的数据从哪里来？

training-evaluation.ts 定义了多轮评估体系——严重度趋势、训练达标率、FSRS 稳定性变化。它说需要：
- `≥ 2 次诊断记录` 才能判断改善
- `≥ 3 次训练记录` 才能判断稳定
- `≥ 3 轮 consolidation 观察` 才能判断掌握

**这些数据从哪里来？**
- 严重度趋势：从 diagnosis_results 表来（student-profile.ts 已经在算这个了）。但 training-evaluation.ts 也定义了一套趋势判断逻辑。**同一件事有两个实现？** 它们会打架吗？
- 训练达标率：training-loop.ts 阶段4说"只记录达标结果"。但训练达标记录存在哪个表里？student-profile.ts 的 computeSyndromeProfile 只查 diagnosis_results 表，不查训练记录。**训练达标数据根本没进画像？**
- teaching_state 迁移（identified → in_progress → consolidating → mastered）：student-profile.ts 的 inferTeachingState 和 training-evaluation.ts 的迁移规则是两套逻辑。**谁才是权威来源？**

**证据在哪里？** 跑一次"连续 5 次训练达标后 teaching_state 变成 consolidating"的端到端验证。如果跑了之后 student-profile.ts 输出的画像中没有 consolidating——说明画像和评估是两条平行线。

---

### Q7 展示层尚未开始——现有的后端能力有多少是"永远没人看到"的？

展示层目前为零。没有 UI 组件消费以下数据：
- 学员画像（syndromeProfile、proficiency、trend）
- 训练历史（达标率、FSRS 间隔）
- 多轮评估结果（improving/worsening/stable）
- 症候演化轨迹（severityHistory）

**问题不是"什么时候做展示层"，而是：**
- 如果展示层一直不做，这些后端能力对学员的价值是什么？（AI 能通过对话转述，但转述的质量依赖 prompt 质量）
- 哪些后端数据是 AI 可以自然语言消费的，哪些必须 UI 展示？
- 有没有后端能力是因为"展示层会做"而设计得过于复杂，实际上用对话就能解决？

**证据在哪里？** 列出现有的所有后端数据表/功能，标记"AI 可自然语言消费"和"必须 UI 展示"。如果后者的比例超过 30%，展示层的缺失就是当前最大的产品风险。

---

### Q8 Token 预算——30K+ 的 skill 内容在手机上跑得动吗？

所有 skill 文件的 estimatedTokens 合计：
- core-iron-triangle: ~800
- core-product-identity: ~1500
- teaching-strategy: 4800
- scenario-rules: 未标（估计 ~2000）
- validation-rules: 未标
- attitude-doubao/yuesheng/sensei: 各 ~1500（合计 4500）
- training-templates: 2300
- training-loop: 3200
- training-evaluation: 4800
- beginner-path: 3200
- diagnosis-confirmation: 1800
- reference-drawer: 未标
- syndrome-diagnosis: 5200
- coaching-actions: 2200
- advanced-phases: 未标
- technique-library: 未标
- gap-detector: 3200

**粗略估算已超过 35K tokens。** 加上对话历史、画像上下文、FSRS 调度——一轮对话的 system prompt 可能超过 50K tokens。

**问题：**
- 手机端 LLM 调用的 token 限制是多少？（Expo + 云端 LLM 的 context window）
- 如果 token 超限，降级策略是什么？裁剪哪些 skill？
- 训练层的三个 skill（training-templates + training-loop + training-evaluation = 10300 tokens）只在 P2+ 加载——但 P2 恰好是训练密集阶段。有没有冲突？
- 现有的 estimatedTokens 标注有多准确？谁验证过？

**证据在哪里？** 测量一次 P2_PRACTICE_LOOP 阶段的完整对话的 token 消耗。如果超过模型 context window 的 70%，启动 skill 裁剪优化。

---

### Q9 从诊断到训练的整条链路，哪个环节是"可能断裂"的？

画一条完整链路：
```
学员写了一段文本
  → AI 识别症候（syndrome-diagnosis.ts + gap-detector.ts）
  → 输出 [YS_DIAGNOSIS] 诊断块（teaching-strategy.ts §3.8）
  → parseDiagnosis 解析诊断块（diagnosis-parser.ts）
  → validateDiagnosisOutput 校验（diagnosis-validator.ts）
  → commitDiagnosis 写入 DB（chat-service.ts）
  → appendTeachingHistory 写入教学历史
  → processNewDiagnosis 更新 FSRS 卡片
  → 学员确认/质疑诊断（diagnosis-confirmation.ts）
  → 进入训练循环（training-loop.ts + training-templates.ts）
  → 训练评估（training-evaluation.ts）
  → 效果写回 student-profile.ts
  → 下一轮对话看到更新后的画像
```

**请找出这条链路上每一个"可能断裂"的点。** 提示我几个：
- parseDiagnosis 能否处理 AI 输出格式漂移？（换行格式变化、JSON 内字段缺失等）
- validateDiagnosisOutput 发现 V-03 编号泄漏怎么办？它只打印 warning，不会阻断存储（chat-service.ts 第 239-242 行）
- training-loop.ts 是 prompt 指令，不是代码——AI 不遵守怎么办？
- student-profile.ts 的 buildStudentContext 出错（profileText 为空），整个画像注入静默失败（chat-service.ts 第 138-147 行，profileText 为空时什么都不做，也没有 fallback）

**期望的产出：** 一个表格，每行是一个断裂点 + 断裂后果 + 修复优先级。

---

### Q10 N0-N4 路径和 P0-P2 阶段迁移——两套生命周期谁说了算？

系统中有两套阶段推进逻辑：
1. **P 系阶段**：P0_ENGAGE → P1_WORLD → P2_PRACTICE_LOOP（单向递进，由 teaching-strategy.ts §3.9 定义，teaching_state 表存储）
2. **N 系路径**：N0 → N1 → N2 → N3 → N4（由 beginner-path.ts 定义，每个单元有完成标志）

**它们的关系从未被显式定义。** 以下场景无法回答：
- 一个学员处于 N2（场景构建）阶段，系统的 phase 是 P0 还是 P1？如果 phase = P0，teaching-strategy.ts 说"不诊断"（P0 禁止诊断），但 beginner-path.ts 说 N2 要写完整场景——写完了 AI 应该给反馈吗？
- N2→N3 过渡时说"首次引入诊断概念"（第 157 行）。但系统如何知道学员"当前处于 N2"？student_model 表没有 N 系进度字段。**N 系进度存在哪里？**
- 如果一个学员在有 N 系进度的同时，phase 被手动设为 P2——听谁的？

**证据在哪里？** 写一个决策矩阵：
```
                     N0    N1    N2    N3    N4
P0_ENGAGE           ✅    ❓    ❓    ❌    ❌
P1_WORLD            ❓    ❓    ✅    ❓    ❓
P2_PRACTICE_LOOP     ❌    ❌    ❓    ✅    ✅
```
把 15 个格子填满，每格注明"当前状态下 AI 应做什么"。

---

### Q11 三条"必须运行但从未运行"的路径——你敢说它们能跑？

1. **渐进式诊断（progressive-diagnosis.ts）**：分片分析长文本 → 合并分片 → 输出综合诊断。这个功能有 AI 调用、有 JSON 解析、有异常处理。**有人实际跑过一次超过 4000 字符的文本诊断吗？** 第 110 行的 extractJson 只取第一个 `{...}` 匹配——如果 AI 返回了 markdown 格式变化或嵌套花括号，它会崩溃吗？

2. **FSRS 复习调度注入**：chat-service.ts 第 164-182 行调用了 buildSchedulingText。**这个函数返回的内容格式是什么？** syndrome-scheduler.ts 我还没完全读完——如果 app_state 表中没有 FSRS 卡片数据，buildSchedulingText 会返回空字符串还是注入一个空的调度提醒？

3. **教学方式效果追踪**：student-profile.ts 的 buildStrategyEffectiveness 从 teaching_history 读取教学方式和效果。但是 **teaching_history 的写入只在 chat-service.ts 第 291-313 行做了**——只有 diagnosis 类型的记录才写入，而且 effectiveness 的计算逻辑（第 273-288 行）是基于同症候跨诊断的 severity 对比。**如果前一次诊断就一个症候，后一次诊断也是同一个症候——teaching_mode 从哪里来？** 如果 diagnosis 对象中 teaching_mode 为 undefined，effectiveness 计算了但 teaching_mode 没存，buildStrategyEffectiveness 的 filter（第 406 行：`!!r.teaching_mode && !!r.effectiveness`）会过滤掉这条记录。

**证据在哪里？** 不用写测试。告诉我：这三个路径中，**哪一个你敢说"我 100% 确定它能跑通"？**

---

## 每一层的审计范围定义

### 识别层（Recognition Layer）
| 审计项 | 范围 | 验收方式 |
|--------|------|---------|
| 症候定义完整性 | P003-P013 的定义、严重度标准、例外情况是否完备 | 边界文本测试（每个症候至少 3 个边界案例） |
| 症候重叠优先级 | 8 条优先级规则是否在 AI 输出中可复现 | 构造跨症候文本，验证 AI 输出格式 |
| GAP_DETECT 输出规范 | 显式/推断模式的 JSON 格式、置信度规则 | 模拟不同置信度的输出验证 |
| 渐进式诊断 | 分片逻辑、合并逻辑、异常处理 | 用 >4000 字符文本运行一次 |
| 诊断块解析健壮性 | parseDiagnosis 对格式漂移的容错 | 注入 5 种异常格式文本 |
| schema 版本一致性 | progressive-diagnosis.ts 中硬编码的症候列表是否过时 | 与 syndrome-diagnosis.ts 对比 |

### 教学层（Teaching Layer）
| 审计项 | 范围 | 验收方式 |
|--------|------|---------|
| teaching-strategy 内聚性 | 教学三阶段、教学方式选择、学员分层是否自洽 | 逐条验证约束无矛盾 |
| beginner-path vs §5 对齐 | N0-N4 与三层分层的映射关系 | 决策矩阵填满（Q10） |
| coaching-actions 完整性 | A001-A011 是否完整覆盖所有症候 | 映射表交叉检查 |
| diagnosis-confirmation 执行 | 确认状态迁移是否被 chat-service 强制执行 | 端到端确认-质疑-再评估链路测试 |
| V-03 合规 | 自然语言中不暴露编号 | 自动扫描所有 displayContent |
| 诊断块注入时机 | 是否严格按照 P0/P1/P2 规则 | phase 迁移测试 |

### 训练层（Training Layer）
| 审计项 | 范围 | 验收方式 |
|--------|------|---------|
| training-templates 覆盖 | 每个症候的标准版/降级版/评估标准是否完整 | 交叉检查 vs 症候列表 |
| 训练前置条件 | training-loop.ts 要求的 confirmed 状态是否被强制执行 | 代码审查 + 状态注入测试 |
| 单轮评估流程 | 学员自评 → AI 评估 → 反馈，三个步骤是否完整 | 模拟不同评估结果的反馈输出 |
| 达标记录链路 | 训练达标 → 数据持久化 → FSRS 更新 | 端到端数据追踪 |
| 训练轮次控制 | 单症候 ≤ 3 轮循环的限制是否被遵守 | 模拟第 4 轮训练请求 |

### 展示层（Presentation Layer）
| 审计项 | 范围 | 验收方式 |
|--------|------|---------|
| 现状摸底 | 所有已有组件消费了哪些后端数据 | 组件清单 vs 后端数据字段清单 |
| 后端数据分类 | 区分"AI 可自然语言消费"和"必须 UI 展示" | 打标签（Q7） |
| 展示层依赖识别 | 哪些后端功能假设展示层存在 | 代码审查 search "TODO" 或注释 |

### 记忆层（Memory Layer）
| 审计项 | 范围 | 验收方式 |
|--------|------|---------|
| 画像计算正确性 | computeSyndromeProfile、inferProficiency、computeTrend | 注入已知数据集验证输出 |
| 趋势算法 | 倒数 2 段 vs 倒数 3-4 段的均值对比 | 边界情况（正好 4 条数据、正好 2 条数据） |
| teaching_state 一致性 | student-profile.ts vs training-evaluation.ts 的迁移规则 | 两套逻辑的决策结果对比 |
| FSRS 调度注入 | buildSchedulingText 的输入输出格式 | 空卡片集、单卡片、多卡片测试 |
| 教学效果追踪 | buildStrategyEffectiveness 的数据源和过滤逻辑 | 不同 teaching_history 数据集测试 |
| 写回链路 | 训练 → 画像更新 → 下一轮注入，完整闭环 | 跨两轮对话的端到端测试 |

---

## DoD（完成标准）

> 以下标准全部满足时，审计才算完成。

1. **11 个灵魂拷问全部有书面回答**：每个问题至少 200 字分析，有代码路径引用，有数据/测试佐证。回答不是"我觉得可以"，而是"我在 X 文件第 Y 行找到了 Z 逻辑，它做了 A，但 B 场景下会失效"。

2. **断裂点清单已产出**：格式为表格，每行一个断裂点 + 断裂后果 + 修复建议 + 优先级（P0/P1/P2）。P0 断裂点数量不超过 3 个（说明整体架构健康），超过 3 个则需要架构调整。

3. **层间数据契约已文档化**：每个层的输出格式、输出时机、消费者、容错策略已文档化。契约冲突（如训练层要求的数据记忆层不提供）已全部识别。

4. **Tokenizer 实测报告**：最少 3 次完整对话的 token 消耗记录（P0 阶段、P1→P2 阶段、纯训练阶段），超过 context window 70% 的情况有裁剪方案。

5. **三条高危路径已跑通**：渐进式诊断、FSRS 调度注入、教学效果追踪——每条路径至少运行一次并记录结果。

6. **展示层依赖清单**：区分"必须 UI"和"可选 UI"的后端数据清单，作为展示层 sprint 的输入。

7. **N/P 决策矩阵已填满**：15 个格子的决策矩阵（Q10），精确到每种组合下 AI 应该做什么、不应该做什么。

8. **测试建议已输出**：针对每个断裂点，给出具体的测试用例描述（输入、预期输出、边界条件），不要求写代码，但要求测试人员能直接照着写。

---

## 明确不做（Out of Scope）

| 事项 | 理由 |
|------|------|
| **修复代码缺陷** | 审计的目标是发现问题，不是解决问题。修复工作由架构师+工程师在后续 sprint 执行。产品官只问"这里断了"，不修 |
| **重写架构** | 即使发现结构性缺陷，审计报告只指出问题 + 建议方向，不输出架构方案 |
| **实现展示层** | 展示层审计范围仅限于"摸底"和"依赖识别"。UI 设计、组件开发、页面搭建不在本次审计范围内 |
| **调整 prompt 内容** | 不修改任何 skill 文件的 prompt 文本。如果发现 teaching-strategy.ts 的某条指令模糊，只记录不修改 |
| **性能优化** | token 预算问题只做测量和分析，不做裁剪。裁剪方案是架构师的工作 |
| **补充边界测试集** | 审计指出"需要边界测试"但不自己构造。构造工作由 QA 师 + 架构师完成 |
| **DB schema 修改** | 如果发现需要新字段或新表，在断裂点清单中标注即可，不在此阶段修改任何 schema |
| **FSRS 参数调优** | FSRS-5 的 14 个默认参数不在此次审计范围内。只验证数据链路是否通，不验证算法精度 |

---

## 关联文件

- 五层架构：[architecture/five-layer-architecture.md](file:///d:/teacher/yuesheng-android/dev-docs/architecture/five-layer-architecture.md)
- 识别层症候诊断：[assets/skills/syndrome-diagnosis.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/syndrome-diagnosis.ts)
- 识别层差距检测：[assets/skills/gap-detector.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/gap-detector.ts)
- 教学层策略：[assets/skills/teaching-strategy.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/teaching-strategy.ts)
- 教学层动作库：[assets/skills/coaching-actions.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/coaching-actions.ts)
- 教学层诊断确认：[assets/skills/diagnosis-confirmation.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/diagnosis-confirmation.ts)
- 教学层零基础路径：[assets/skills/beginner-path.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/beginner-path.ts)
- 训练层模板库：[assets/skills/training-templates.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/training-templates.ts)
- 训练层循环运行时：[assets/skills/training-loop.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/training-loop.ts)
- 训练层评估体系：[assets/skills/training-evaluation.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/training-evaluation.ts)
- 训练层 FSRS 调度：[services/fsrs-scheduler.ts](file:///d:/teacher/yuesheng-android/src/services/fsrs-scheduler.ts)
- 记忆层学员画像：[services/student-profile.ts](file:///d:/teacher/yuesheng-android/src/services/student-profile.ts)
- 记忆层聊天服务编排：[services/chat-service.ts](file:///d:/teacher/yuesheng-android/src/services/chat-service.ts)
- 记忆层 DB Schema：[db/schema.ts](file:///d:/teacher/yuesheng-android/src/db/schema.ts)
- 记忆层学员画像 DAO：[db/dao/student-model-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/student-model-dao.ts)
- 识别层渐进式诊断：[services/progressive-diagnosis.ts](file:///d:/teacher/yuesheng-android/src/services/progressive-diagnosis.ts)
- 记忆层 Phase 1 Spec：[specs/memory-layer-phase1-spec.md](file:///d:/teacher/yuesheng-android/dev-docs/artifacts/specs/memory-layer-phase1-spec.md)
- 多 Agent 协作工作流：[workflows/agent-collaboration.md](file:///d:/teacher/yuesheng-android/dev-docs/workflows/agent-collaboration.md)
- 产品官定义：[agents/01-product.md](file:///d:/teacher/yuesheng-android/dev-docs/agents/01-product.md)
