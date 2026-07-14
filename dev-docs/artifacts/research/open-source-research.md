# 开源项目研究报告

## 研究目标

为月笙写作教练 P0 任务（学生画像注入 Prompt、跨会话症候聚合）寻找成熟的设计参考。重点考察"用户画像 + 学习记录"方向的开源项目。

---

## 项目一：Mem0 — AI Agent 长期记忆层

| 维度 | 内容 |
|------|------|
| **GitHub** | mem0ai/mem0（34.5k ⭐） |
| **核心卖点** | 生产级的 AI Agent 记忆层，非 demo 项目 |
| **最新版本** | v3.0.13（2026.7） |
| **许可** | Apache-2.0 |

### 核心架构

#### 1. 三层记忆作用域

| 层级 | 作用域 | 对应月笙场景 |
|------|--------|-------------|
| **User-level** | 跨所有会话持久 | 用户画像（能力等级、认知风格） |
| **Session-level** | 单次会话内 | 当前诊断的活跃症候列表 |
| **Temporary** | 单次请求 | 当前轮的 Prompt 上下文 |

#### 2. 记忆提取链路（最值得参考的部分）

```
用户输入 → LLM 提取事实（USER_MEMORY_EXTRACTION_PROMPT）
                ↓
          embedding 化（text-embedding-3-small）
                ↓
          向量存储（Qdrant/Pinecone 等）
                ↓
          检索（semantic + BM25 + entity 三重融合）
                ↓
          rerank → 返回 top-k 记忆
                ↓
          注入到下一次对话的 system prompt
```

**关键设计**：
- 用 Prompt 让 LLM 从对话中提取"事实"（非原始对话内容存储）
- 提取的 Prompt 包含 few-shot 示例，约束输出为 `{"facts": [...]}` 的 JSON 格式
- 存储的是结构化事实而非原始对话，体积更小、检索更快
- 检索时用语义相似度 + 关键词 + 实体链接三重信号融合

#### 3. 记忆合并策略

```
新事实 → LLM 判断：
├─ ADD（全新信息，新建记忆条目）
├─ UPDATE（已有但更具体，合并更新）
├─ DELETE（矛盾信息，删除旧条目）
└─ NONE（冗余信息，忽略）
```

每个记忆条目有独立 ID，支持变更历史追溯（`history` 表记录每次变化的 old/new）。

### 可迁移到月笙的设计

| Mem0 设计 | 月笙对应 |
|-----------|---------|
| 三层记忆作用域 | session → user 两级（月笙不需要 temporary） |
| LLM 提取事实 → embedding 存储 | 症候诊断结果提取 → 存入 student_model 表 |
| 检索三重信号融合 | semantic（向量）+ keyword（症候ID精确匹配） |
| 记忆合并策略 | 症候严重度更新（L1→L2→L3 的升级/降级） |

---

## 项目二：DeepTutor — 个性化教学助手

| 维度 | 内容 |
|------|------|
| **GitHub** | HKUDS/DeepTutor（20k ⭐） |
| **核心卖点** | Agent-Native 架构的 AI 个性化导师，港大数据智能实验室出品 |
| **最新版本** | v1.4.0（2026.5） |
| **许可** | Apache-2.0 |

### 核心架构

```
deeptutor/
├── core/           # 核心引擎（agentic pipeline, capability protocol）
├── learning/       # 学习进度管理（核心）
│   ├── models.py   # 数据模型（LearningProgress, ErrorRecord 等）
│   ├── service.py  # 学习服务（掌握度计算、错误记录）
│   ├── mastery.py  # 掌握度算法
│   ├── grading.py  # 答案评分
│   ├── policy.py   # 教学策略决策
│   ├── scheduler.py# 间隔复习调度
│   └── storage.py  # 持久化
├── capabilities/   # 可插拔能力模块
├── skills/         # 用户创作的技能（SKILL.md）
├── agents/         # Agent 系统
└── knowledge/      # 知识库管理
```

### 「用户画像」模型设计（最值得参考的部分）

核心模型 [`LearningProgress`](https://github.com/HKUDS/DeepTutor/blob/main/deeptutor/learning/models.py) 包含了完整的"学生画像"数据：

| 字段 | 类型 | 说明 | 月笙对应 |
|------|------|------|---------|
| `mastery_levels` | `dict[str, float]` | 知识点掌握度 0~1 | 症候严重度（逆向，L1/L2/L3） |
| `knowledge_types` | `dict[str, KnowledgeType]` | 知识点类型分类 | 症候分类 |
| `quiz_attempts` | `list[QuizAttempt]` | 所有问答记录 | 诊断历史 |
| `error_records` | `list[ErrorRecord]` | 错误记录（含错误分类、重试历史、毕业状态） | 诊断记录 |
| `repetition_states` | `dict[str, RepetitionState]` | 间隔复习状态 | 症候追踪状态 |
| `review_queue` | `list[ReviewTask]` | 待复习队列 | 待追踪的症候 |
| `feynman_explanations` | `dict[str, str]` | 费曼解释记录 | 用户的自我诊断 |
| `stage_failure_counts` | `dict[str, int]` | 阶段失败计数（防止卡死） | 教学阶段异常处理 |

### 「掌握度追踪」链路

```
grade_answer() → record_quiz_attempt() → compute_mastery() 
    → update_mastery() → scheduler.schedule_next() → build_review_queue()
```

每个回答都经过这个完整链路：
1. `grade_answer()` — 用 deterministic 规则评分（不依赖 LLM）
2. `record_quiz_attempt()` — 记录到 `error_records`，跟踪重试历史和毕业状态
3. `compute_mastery()` — 基于正确率计算掌握度
4. `scheduler.schedule_next()` — 间隔复习调度
5. `build_review_queue()` — 构建复习队列

### 可直接参考的设计

| DeepTutor 设计 | 月笙应用 |
|---------------|---------|
| ErrorRecord 的错误分类体系（structural / deviation / application / metacognitive） | 症候分类（P001-P010）的严重度演化追踪 |
| mastery_levels 掌握度模型（0~1 连续值） | 症候改善程度量化（当前 L2→目标 L1） |
| stage_failure_counts 防卡死机制 | 教学阶段切换时的退路逻辑 |
| LearningProgress 的序列化/反序列化 | student_model 表的 JSON 字段设计 |

---

## 项目三：Mr. Ranedeer AI Tutor — 参数化 Prompt

| 维度 | 内容 |
|------|------|
| **GitHub** | JushBJJ/Mr.-Ranedeer-AI-Tutor（31k ⭐） |
| **核心卖点** | 纯 Prompt 驱动的 AI 导师，零代码个性化 |
| **技术栈** | 纯 Markdown Prompt + JSON 配置 |

### 核心设计

#### 1. 可调参数系统

| 参数 | 选项 | 说明 |
|------|------|------|
| Depth | 1-10 | 学习深度/难度 |
| Learning Style | Visual / Verbal / Active / Intuitive / Reflective / Global | 学习风格 |
| Communication Style | Formal / Socratic / Debate / Story / Encouraging | 沟通风格 |
| Tone | Encouraging / Neutral / Informative / Humorous | 语气 |
| Reasoning | Deductive / Inductive / Abductive / Analogical / Causal | 推理框架 |

#### 2. Command 格式

```
/config                      查看/修改配置
/plan                        制定学习计划
/test                        测试
/self-eval                   自评
/example                     示例
/search                      搜索
/teacher                     切换导师语气
```

### 可参考的设计

| Mr. Ranedeer 设计 | 月笙对应 |
|------------------|---------|
| Depth 学习深度参数 | 症候严重度 L1/L2/L3 |
| Learning Style 学习风格 | 认知风格推断（analytical / emotional / mixed） |
| Communication Style | 态度档位（doubao / yuesheng / sensei） |
| Command 格式触发行为 | 诊断确认机制（允许学员质疑诊断） |

---

## 三个项目的交叉对比

| 维度 | Mem0 | DeepTutor | Mr. Ranedeer |
|------|------|-----------|-------------|
| **核心定位** | 通用记忆层 | 教学专用助教 | Prompt 参数化模板 |
| **用户画像模型** | 无独立建模（纯事实存储） | ✅ 完整 LearningProgress | 运行时参数配置 |
| **跨会话聚合** | ✅ 三层记忆作用域 | ✅ mastery_levels + error_records | ❌ 每次会话重新配置 |
| **掌握度计算** | ❌ 无 | ✅ compute_mastery() | ❌ 无 |
| **错误分类** | ❌ 无 | ✅ ErrorType 四级分类 | ❌ 无 |
| **调度系统** | ❌ 无 | ✅ SpacedRepetitionScheduler | ❌ 无 |
| **持久化** | ✅ SQLite / 向量库 | ✅ 自定义 LearningStore | ❌ 无 |
| **生产成熟度** | ✅ 极高（34k ⭐，企业级） | ✅ 高（20k ⭐，v1.4.0） | ⚠️ 低（纯 Prompt 无服务） |
| **PMF（月笙匹配度）** | 中等（通用记忆，需定制教学语义） | **极高**（教学专属） | 中（Prompt 设计思路） |

---

## 对月笙 P0 落地的建议

### 推荐借鉴路径

```
第一步（架构模式）：DeepTutor 的 LearningProgress 模型
  在 student_model 表基础上，补充 mastery_levels、error_records、review_queue
  
第二步（实现方式）：Mem0 的三层记忆 + 事实提取链路
  用 Prompt 从诊断结果中提取"症候事实"，向量化存储和检索
  
第三步（用户接口）：Mr. Ranedeer 的参数化配置
  /config 命令允许学员查看和调整自己的画像（"我从哪来？现在学得怎么样？"）
```

### 不推荐直接用 Mem0

Mem0 是通用记忆系统，它的"事实"是原子化的（"用户喜欢披萨"），月笙需要的是**教学语义化**的画像（"用户当前 P002 严重度 L2，呈改善趋势"）。直接套用 Mem0 会丢失症候体系的结构化信息。

**更好的方式**：参考 Mem0 的「LLM 提取事实 → embedding 存储 → 多信号检索」链路设计，但存储的是我们的症候诊断数据而不是通用对话事实。

---

## 项目四：DeepTutor 深度扩展研究（补充）

*本次深化研究的核心发现，2026-07-13*

### 关键发现 1：Trace Forest 三层次记忆

DeepTutor 的论文揭示了超过我们之前认知的更深层设计。其核心记忆架构 Trace Forest 不仅是我们之前看到的 `LearningProgress` 模型，而是一个**三层树状记忆结构**：

| 层级 | 内容 | 月笙对应 |
|------|------|---------|
| L1（会话级） | 会话输入 + 全局摘要 | 诊断会话的 summary |
| L2（计划级） | 任务分解的中间推理单元 | 每轮诊断的策略选择推理链 |
| L3（执行级） | 工具输出、证据、验证结果 + 向量嵌入 | 每条症候的诊断证据 + 评分 |

**关键设计**：每个节点携带稠密向量嵌入 → 整棵 Trace Forest 可做语义检索。通过 `SearchTrace`/`ListTraces`/`ReadNodes` 三个 API 暴露给所有 agent。

> **对我们的启发**：如果我们把渐进式诊断的"分片笔记"以类似方式结构化（分片级 L1 → 证据级 L2），就可以做语义级别的跨会话检索。

### 关键发现 2：三个专用记忆 Agent（Profile Construction）

```
新诊断结果到来
       ↓
Agent 1: 症状识别 Agent  → 查询历史中同症候的诊断，提取演化模式
Agent 2: 能力评估 Agent  → 综合所有症候评估能力等级和趋势
Agent 3: 策略建议 Agent  → 基于画像推荐教学策略
       ↓
合并为一个 Learner Profile D = (D_s, D_w, D_r)
           ↓              ↓              ↓
     strengths(优势)   weaknesses(弱点)  remediation(修复建议)
```

**当前我们用一个 `buildStudentContext()` 函数做了所有事。DeepTutor 用三个独立 agent 做——这种分离让每个 agent 的 Prompt 更聚焦，诊断质量更高。**

> **对我们的启发**：可以不做三个 agent（太重量级），但可以把 `buildStudentContext()` 拆成三步推理注入 system prompt——"学员的症候演化"→"能力等级"→"教学策略建议"——每一步有一两句推理过程。

### 关键发现 3：闭环教学循环（最值得参考）

```
Problem Tutoring（问题辅导）
       ↓ 暴露的弱点
Question Generation（针对性出题）
       ↓ 练习结果
Profile Update（画像更新）
       ↓ 更新后的画像
下一轮 Problem Tutoring（更精准的辅导）
```

DeepTutor 的一个核心洞见：**教学不是一个单向流程**（诊断→教学→结束），而是一个闭环。诊断结果应该影响教学策略选择，教学效果应该反馈回画像。

> **对我们的启发**：我们当前的教学层缺少"教学效果反馈"这一步。我们设有 `appendTeachingHistory` 但数据没有被用于调整 teaching strategy。下一阶段的深化方向可以是："教学策略效果追踪"——如果 A 策略对某个症候两次无效，主动切换到 B 策略。

### 关键发现 4：Weakness State Transitions（弱点状态机）

论文附录 D.6.1 描述了一套**弱点状态转换**机制：

```
未发现 → 已识别 → 教学中 → 掌握中 → 已掌握
                        ↕
                     练习中
```

这个状态机控制着教学策略的切换时机：
- "已识别"状态 → 需要 investigation 阶段了解根源
- "教学中"状态 → 需要 guided solving + 针对性练习
- "掌握中"状态 → 需要 spaced repetition 巩固
- 长时间停留在"教学中"→ 切换教学方式（从苏格拉底追问切换到镜像反馈）

> **对我们的启发**：我们的 P001-P010 目前只有严重度（L1/L2/L3）和趋势（improving/worsening），缺少"教学状态"维度。增加一个教学状态（teachingState: identified / in_progress / consolidating / mastered）可以更精确地控制教学策略选择。

---

## 扩展研究总结

| 发现 | 来源 | 当前状态 | 可借鉴度 | 建议 |
|------|------|---------|---------|------|
| Trace Forest 三层次记忆 | DeepTutor | 渐进式诊断已实现 L1（分片） | ⭐⭐⭐ | L2 语义检索暂不急需 |
| 三个专用记忆 Agent | DeepTutor | 一个 buildStudentContext() | ⭐⭐⭐⭐ | 可拆成三步推理注入 |
| 闭环教学循环 | DeepTutor | ❌ 无 | ⭐⭐⭐⭐⭐ | **教学层 P1 方向** |
| Weakness State Transitions | DeepTutor | ❌ 无 | ⭐⭐⭐⭐ | 症候增加教学状态维度 |
| Stage①（Personalized Investigation） | DeepTutor | ✅ 轨道B已覆盖 | ⭐⭐⭐ | 当前设计已验证 |

---

## 项目五：EduChat（华东师范大学）— 教育垂直大模型

- GitHub：https://github.com/icalk-nlp/EduChat
- 最新版本：EduChat-R1（2025.07），基于 Qwen3.0 32B
- 核心定位：教育领域垂直大模型，覆盖作文批改、引导式教学、情感支持、教案生成等

### 核心发现

#### 1. 五种核心能力（与我们的需求高度重叠）

| 能力 | 月笙对应 | 可借鉴度 |
|------|---------|---------|
| **作文批改** — 整体评价→亮点分析→具体建议→技巧提示→效果总结 | 识别层的诊断输出格式 | ⭐⭐⭐⭐⭐ |
| **引导式教学** — 苏格拉底提问法，绝不直接给答案 | 教学层的轨道B | ⭐⭐⭐⭐ |
| **情感支持** — 融合 EFT/CBT/情绪ABC 三种心理疗法 | 态度档位（豆包档的情感支持场景） | ⭐⭐⭐ |
| **教案生成** — 五步教案模板 | 训练层的训练流模板 | ⭐⭐ |
| **开放式问答** — 通用教育知识 | 基础聊天 | ⭐ |

#### 2. 思维链教育范式（EduChat-R1 最大亮点）

```
"Thinking before teaching" — 先思考再育人
教什么？ → 如何教？ → 这个学生有烦恼吗？
```

EduChat-R1 的系统提示词设计了结构化的思维链框架：
- 绝不直接给出答案：用问题拆解复杂概念
- 针对性追问：根据学生当前回答的认知漏洞设计下一层问题
- 知识脚手架：问题难度呈阶梯式上升
- 辩证批判：提出反例或逻辑悖论引发反思
- 鼓励元认知：在关键节点提问"你如何验证这个观点？"

> **启发**：与症候 skill 的校准型改造方向一致——不给 AI 硬规则，而是给 AI**思考框架**。

#### 3. 作文批改的六步框架（最直接相关）

```
① 整体评价 → ② 亮点分析 → ③ 具体修改建议（语言/细节/情感/结构）
→ ④ 写作技巧提示 → ⑤ 修改效果总结
```

> **启发**："写作技巧提示"这一步，是我们诊断输出中缺少的——诊断后直接给出可操作的技巧，而不是只列问题。

#### 4. 多心理疗法融合

EduChat 在情感支持场景中根据状态动态切换疗法：

| 场景 | 疗法 | 教学层对应 |
|------|------|---------|
| 情绪阻塞/创伤 | EFT（情绪聚焦疗法） | 信心极低时的镜像反馈 |
| 负面思维/行为困扰 | CBT（认知行为疗法） | 分析型学员的认知冲突 |
| 自我批判/逻辑矛盾 | 苏格拉底提问 | 轨道B的苏格拉底追问 |
| 信念扭曲 | 情绪ABC模型解析 | 直接告知中的认知纠偏 |

> **启发**：验证了我们轨道B四种教学方式的方向正确性。

---

## 项目六：FSRS（Free Spaced Repetition Scheduler）

- GitHub：https://github.com/open-spaced-repetition/py-fsrs
- 核心定位：开源间隔重复算法，Anki 官方调度

### 核心发现

FSRS 是一套数学严谨的间隔重复调度算法（21 个可优化参数）：

| 概念 | 说明 | 月笙对应 |
|------|------|---------|
| Card 状态机 | Learning → Review → Relearning | 症候教学状态 |
| Rating 四级 | Again/Hard/Good/Easy | 训练反馈评分 |
| Retrievability | 当前正确回忆的概率 | 能力等级 confidence |
| Desired Retention | 目标保持率（默认 0.9） | 掌握度标准 |
| Parameters | 21 个可优化权重 | 训练层调度参数 |

> **启发**：训练层可直接用 FSRS 算法调度"什么时候给学员做哪个症候的练习"。

---

## 综合交叉对比

| 项目 | 月笙最值得借鉴的部分 | 优先级 |
|------|-------------------|--------|
| **DeepTutor** | Weakness State Transitions + 闭环教学循环 | ⭐⭐⭐⭐⭐ |
| **EduChat** | 诊断输出加入"写作技巧提示"环节 | ⭐⭐⭐⭐ |
| **FSRS** | 训练层的间隔重复调度算法 | ⭐⭐⭐⭐ |
| Mem0 | 三层记忆作用域 | ✅ 已完成 |
| PersonaTree | tree-structured profile | ✅ 已参考 |
| agentmemory | 置信度评分 | ✅ 已参考 |

---

*研究时间：2026-07-13（扩展更新）*
