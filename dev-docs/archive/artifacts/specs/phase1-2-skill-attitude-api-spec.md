# Spec: Phase 1.2 Skill 系统 + 态度机 + API 配置 UI

## 元信息
- 日期：2026-07-12
- Agent：产品官
- 关联 Phase：Phase 1.2
- 关联 Task：Task 1.2（Skill 系统 P0 简化版）/ Task 1.6（态度机 P0 简化版）/ 技术债务 D-008（API 配置 UI）

## 需求背景

Phase 1.1（Task 1.3 聊天核心）已通过 QA 验收（健康分 94/100，commit 155d569），跑通了"发消息 → 收流式回复 → 消息持久化"的核心链路。但当前存在三个阻塞产品价值显现的问题：

1. **AI 没有灵魂**：`chat-service.ts` 中的 SYSTEM_PROMPT 是一行硬编码字符串 `'你是月笙写作教练，帮助用户提升写作能力。'`。源项目 `D:\ai-teacher\yuesheng-writing-coach\resources\prompts\skills\` 下蒸馏了 11 个 skill 文件（共约 9700 tokens 的教学方法论），但 Android 端完全没接入。用户和 AI 对话时，得到的只是通用写作建议，看不出"月笙"和任何一个普通 AI 助手的区别。

2. **态度档位缺失**：源项目有 `attitude-rhythm.json` 配置了 3 个态度档位（豆包/月笙/sensei），对应不同的教学节奏和语气。当前 Android 端没有态度切换入口，用户无法选择"被温和鼓励"还是"被一针见血刺痛"。

3. **API Key 硬编码（D-008，High 级技术债）**：`llm-client.ts` 中 `DEV_FALLBACK_CONFIG` 硬编码了真实 DeepSeek API key `sk-f7a8...`（QA 阶段为跑通链路临时添加）。该 key 已进入 git 历史，存在泄露风险；且用户无法配置自己的 API key/base URL/model，应用不可分发。

本 Phase 通过三个紧密耦合的 Task 一次性解决：让 AI 真正变成"月笙"、让用户能选态度、让用户能自带 key。

## 用户故事

### 主故事
作为写作者，我希望打开 App 和 AI 对话时，AI 能按照月笙写作教练的教学方法论回复（而不是通用建议），并且我能根据当下心情选择"温和鼓励 / 直接精准 / 一针见血"三种态度，以便我得到真正有教学价值的、贴合我状态的对谈体验。

### 子故事 1（Skill 系统）
作为写作者，我希望 AI 的回复受铁三角核心、产品身份底线、教学策略、场景规则、输出验证这五块教学骨架约束，以便 AI 不会跑偏成"无脑夸奖"或"偏离月笙方法论"。

### 子故事 2（态度机）
作为写作者，我希望在对话页能一眼看到当前是哪种态度档位，并能随时切换，以便我在不自信时切到豆包、想听真话时切到月笙、陷入自我辩解时切到 sensei。

### 子故事 3（API 配置）
作为用户，我希望能在「应用」Tab 自己填入 API key / base URL / model 并保存，以便我用自带的 key 跑应用、不依赖开发者硬编码的 key。

## 核心问题（灵魂拷问记录）

### Q1 真实需求在哪里？

真实需求不是"实现一个 SkillDispatcher 组件"或"做一个态度切换 UI"——这些是手段。真实需求是：**当用户打开 App 发第一条消息时，AI 的回复能让用户感觉到"这不是通用 AI，这是月笙"**。

行为证据：
- 当前用一行硬编码 system prompt，AI 回复和 ChatGPT/豆包普通对话无差异。源项目蒸馏了 9700 tokens 的方法论（铁三角、产品身份、教学策略、场景规则、验证、态度），这些是月笙区别于通用 AI 的"人格基因"，但 Android 端一行都没接。
- 态度档位是月笙的标志性差异化能力：同一个写作问题，豆包档会先肯定再引导，sensei 档会一针见血刺痛。没有态度切换，月笙的"教学节奏可调"这个核心卖点完全消失。
- API key 硬编码意味着应用不可分发：用户拿不到 APK 自用，开发者自己的 key 暴露在代码里被刷。

### Q3 谁迫切需要？

1. **开发者自己（作为第一个真实用户和测试者）**：Phase 1.1 跑通后，每发一条消息都是在"和一个通用 AI 聊天"，无法验证教学链路是否成立。不接入 Skill 系统，后续 Phase 1.3（诊断解析）、Phase 1.4（教学状态机）都没有"月笙味"的输入可测。这是阻塞后续所有教学功能验证的基座。

2. **任何想自带 key 使用 App 的用户**：当前 key 硬编码在源码里——开发者一旦轮换 key 或限流，所有用户一起断服；用户也无法用自己充值的高配额 key。这是分发前的硬阻塞。

不做的后果：
- 不接 Skill 系统 → Phase 1.3+ 全部基于"通用 AI 回复"做诊断，等于在沙地上盖楼。
- 不做态度切换 → 月笙的差异化卖点归零，产品退化为"又一个 AI 写作助手"。
- 不清掉 D-008 → 代码仓库不可公开、APK 不可分发、key 持续被滥用风险。

### Q4 最小可付费版本？

能想象的最小切入点：

- **Skill 层**：只加载 5 个 core skill（铁三角 + 产品身份 + 教学策略 + 场景规则 + 验证）+ 1 个 attitude skill（三选一）。砍掉 feedback-cognition / reference-drawer（推 P2_PRACTICE_LOOP 阶段）、砍掉 SkillGraph / 版本管理 / 运行时条件 / token 截断。这 6 个 skill 拼接进 system prompt，AI 立刻从"通用"变"月笙"。
- **态度层**：右上角一个小指示器 + 底部浮层三选一切换。切换后重拼 system prompt + 写两张表（teaching_state.attitude_level + student_model.attitude_preference）。砍掉自动升降档（推 P1）。
- **API 配置层**：三个 TextInput（key / base URL / model）+ 保存按钮，存 expo-secure-store，删 DEV_FALLBACK_CONFIG。砍掉连通性测试按钮、多 profile 管理。

这三件事做完，应用第一次具备了"可分发的、有月笙人格的、态度可调的"最小完整形态——这是一个用户愿意为之付费的最低门槛。

## 验收标准（DoD）

### 任务 1：Skill 系统（P0 简化版）

1. **移除硬编码 system prompt**：`src/services/chat-service.ts` 中不再存在字符串常量 `'你是月笙写作教练，帮助用户提升写作能力。'`（代码检查：grep 该字符串应为空），改为调用 SkillDispatcher 拼接的结果。

2. **system prompt 包含 5 个 core skill 内容**：发送任意一条消息时，传给 LLM 的 system message 文本中可检索到 `core-iron-triangle` / `core-product-identity` / `teaching-strategy` / `scenario-rules` / `validation-rules` 五个 skill 的实际内容片段（通过代码插桩打印 system message 或 logcat 可验证）。

3. **拼接分隔符正确**：所有 skill 之间用 `\n\n---\n\n` 拼接（代码检查 dispatcher 实现可验证）。

4. **token 数实测记录**：全量拼接（5 core + 默认 attitude）后的 system prompt token 数有实测数值记录，写入本 spec 的"附录"或 dev-docs 下任一文档（验收时出示该记录）。

5. **feedback-cognition / reference-drawer 在 P0 不加载**：dispatcher 接口预留了这两个 skill 的加载入口（按阶段条件），但当前阶段（P0_ENGAGE / P1_WORLD）调用路径不包含它们（代码检查：dispatcher 的加载列表在 P0 阶段不含这两个 id）。

### 任务 2：态度机（P0 简化版）

6. **态度指示器可见**：对话页（`src/app/(tabs)/index.tsx`）右上角存在态度指示器元素，显示当前档位的 label 文本和对应颜色圆点（adb shell uiautomator dump 后能找到包含 "豆包" 或 "月笙如歌" 或 "sensei" 文本的元素）。

7. **底部浮层三档切换**：点击态度指示器后展开底部浮层，包含 3 个可选档位（豆包/月笙如歌/sensei），每个档位展示 label 和 toneDescription（adb UI dump 能找到 3 个可点击档位元素及对应文案）。

8. **切换后 system prompt 重拼**：切换态度档位后，下一条发送的消息所用的 system prompt 中包含新档位对应的 attitude skill 内容（`attitude-doubao.md` / `attitude-yuesheng.md` / `attitude-sensei.md` 三选一），且不再包含旧档位的内容（代码插桩或 logcat 可验证）。

9. **teaching_state.attitude_level 持久化**：切换态度后，当前会话的 `teaching_state` 表 `attitude_level` 字段更新为所选值（`'doubao'` / `'yuesheng'` / `'sensei'`），杀 App 重开后仍为该值（DB 查询可验证）。

10. **student_model.attitude_preference 持久化**：切换态度后，当前会话的 `student_model` 表 `attitude_preference` 字段更新为所选值（DB 查询可验证；若 student_model 行不存在则按需创建）。

### 任务 3：API 配置 UI（偿还 D-008）

11. **API 配置入口存在**：`src/app/(tabs)/apps.tsx` 中存在 API 配置入口，包含 API key、base URL、model 三个文本输入框（adb UI dump 能找到 3 个可编辑文本字段）。

12. **保存到 SecureStore**：输入配置并点击保存后，`expo-secure-store` 中存在对应的 apiKey / baseUrl / model 值（通过 `getLlmConfig()` 读取返回的值与输入一致可验证）。

13. **移除 DEV_FALLBACK_CONFIG**：`src/services/llm-client.ts` 中不再存在 `DEV_FALLBACK_CONFIG` 常量及其硬编码的 API key 字符串 `REDACTED_API_KEY`（代码检查：grep `DEV_FALLBACK_CONFIG` 和该 key 字符串均应为空）。

14. **未配置时的引导提示**：首次使用且 SecureStore 中无 API 配置时，UI 显示明确的配置引导提示（adb UI dump 能找到提示文案，如"请配置 API"或等价引导文字），且 `getLlmConfig()` 不再返回任何 fallback 值（返回 null）。

## 明确不做（Out of Scope）

1. **自动升降档检测**：不实现 `switchRules.downgradeTrigger`（user_frustration）、`upgradeSignal`（100+ 字自我批评）等自动触发逻辑，态度切换完全由用户手动点击（推 P1）。
2. **SkillGraph 依赖图**：不建模 skill 之间的引用/依赖关系，skill 列表是扁平的固定清单。
3. **coreSubsetOnly / maxTokens 截断**：不做按 token 预算动态裁剪 skill 内容的逻辑，P0 全量加载 5 core + 1 attitude。
4. **runtime conditions（运行时动态条件）**：skill 的 `loadWhen.phases` / `loadWhen.attitudes` 字段在 P0 不作为运行时动态求值条件，加载策略在代码中静态写死（attitude skill 除外，按当前档位三选一）。
5. **Skill 版本管理与热更新**：不做 skill 文件的版本号、diff、远程下发、热替换。
6. **feedback-cognition / reference-drawer 在 P0 加载**：这两个 skill 推迟到 P2_PRACTICE_LOOP 阶段才加载，P0 只在 dispatcher 预留接口。
7. **core-identity.md 兼容加载**：该 skill 已 DEPRECATED（拆分为 core-iron-triangle + core-product-identity），不加载、不兼容旧 id。
8. **态度指示器过渡动画/微交互**：不做档位切换的精致动效，用最简样式（颜色圆点 + label 文本即可）。
9. **用户自定义态度档位**：只支持预置的 3 档（豆包/月笙/sensei），用户不能自建档位或修改 toneDescription。
10. **API 连通性测试按钮**：P0 只做"输入 + 保存"，不做"测试连通性"按钮（保存后下次发消息自然验证）。
11. **API 多 profile 管理**：只支持单一 profile（一组 key/baseUrl/model），不支持多个 API key 间切换。
12. **态度指示器拖拽/手势快捷切换**：只支持点击展开浮层选择，不支持长按、滑动等手势。
13. **rhythm 字段的运行时应用**：`attitude-rhythm.json` 中 `rhythm`（teachingPace / guidanceIntensity / maxQuestionsPerRound 等）在 P0 不作为运行时参数注入 prompt 或限制 AI 行为，仅 `label` / `color` / `toneDescription` 用于 UI 展示、attitude skill 内容用于 prompt 注入。

## 关联文件

- 产品官 Agent 定义：[01-product.md](file:///d:/teacher/yuesheng-android/dev-docs/agents/01-product.md)
- Phase 1.1 spec（参考格式）：[phase1-1-chat-core-spec.md](file:///d:/teacher/yuesheng-android/dev-docs/artifacts/specs/phase1-1-chat-core-spec.md)
- 当前 chat-service.ts（SYSTEM_PROMPT 硬编码待替换）：[chat-service.ts](file:///d:/teacher/yuesheng-android/src/services/chat-service.ts)
- 当前 llm-client.ts（DEV_FALLBACK_CONFIG 待移除）：[llm-client.ts](file:///d:/teacher/yuesheng-android/src/services/llm-client.ts)
- 当前对话页（待加态度指示器）：[index.tsx](file:///d:/teacher/yuesheng-android/src/app/(tabs)/index.tsx)
- 当前应用页（待加 API 配置入口）：[apps.tsx](file:///d:/teacher/yuesheng-android/src/app/(tabs)/apps.tsx)
- chat store（待扩展态度状态）：[chat-store.ts](file:///d:/teacher/yuesheng-android/src/store/chat-store.ts)
- teaching_state DAO（已有 updateAttitude）：[teaching-state-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/teaching-state-dao.ts)
- student_model DAO（已有 updateAttitudePreference）：[student-model-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/student-model-dao.ts)
- 类型定义（AttitudeLevel / TeachingPhase / TeachingState / StudentModelRow）：[db.ts](file:///d:/teacher/yuesheng-android/src/types/db.ts)
- 数据库 schema：[schema.ts](file:///d:/teacher/yuesheng-android/src/db/schema.ts)
- 源项目 skill 文件目录（11 个 .md）：`D:\ai-teacher\yuesheng-writing-coach\resources\prompts\skills\`
- 源项目态度配置（待拷贝到 src/config/）：[attitude-rhythm.json](file:///D:/ai-teacher/yuesheng-writing-coach/resources/config/attitude-rhythm.json)

---

## EXIT GATE 自检

- [x] 有明确的用户故事（1 主故事 + 3 子故事）
- [x] 至少 3 条可验证的验收标准（共 14 条，覆盖三个任务）
- [x] 明确了 Out of Scope（共 13 项）
- [x] 灵魂拷问至少记录了 2 个问答（Q1 + Q3 + Q4）
- [ ] **用户已确认 spec**（FINAL GATE — 待用户确认）
