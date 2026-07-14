# Spec: 展示层完整设计 + 现有组件审计

## 元信息
- 日期：2026-07-14
- Agent：产品官
- 关联 Phase：Phase 2/3
- 状态：设计稿（待架构师评审）
- 基准文档：[展示层现状报告](../research/display-layer-current-state.md)
- 五层架构：[five-layer-architecture.md](../../architecture/five-layer-architecture.md)
- 诊断确认设计：[diagnosis-confirmation-design.md](../research/diagnosis-confirmation-design.md)

---

## 第一部分：灵魂拷问

### Q1：展示层是负责展示数据的，还是负责让学员操作的？

现状：12 个组件中，11 个是"数据展示"，只有 AttitudeIndicator（C3）既有展示又有操作。诊断确认没有一个按钮，全靠 AI 在聊天中通过自然语言"猜"学员是否认同。训练结果的达标/未达标没有 UI——学员提交练习后，界面静默。

**问题在于**：
- 如果展示层只是"数据展示"，那诊断确认的 `confirmDiagnosis()` / `disputeDiagnosis()` 方法存在于 DAO 层有什么意义？这是产品要求还是技术预埋？
- 如果展示层需要承载操作，那当前的设计就是有意把操作推给了 AI 聊天，让 AI 承担了 UI 的职责。这是一种"AI 驱动一切"的哲学选择，还是一种设计缺失？
- **真实定位**：展示层应当是一个**可交互的信息界面**，而非"AI 聊天的配图"。学员需要能操作——确认诊断、选择训练、查看进步——而这些操作如果全部依赖自然语言对话完成，效率和明确性都不如 UI 控件。

### Q2：现有 12 个组件是完成品还是半成品？

现状：
- PracticeTaskCard（C4）有任务描述和文本框，学员提交后 UI 无任何变化——没有"提交成功"的确认，没有"达标/未达标"的反馈，没有状态过渡
- DiagnosisCard（C8）有展开/折叠动画，有"开始练习"按钮，但没有诊断确认入口。诊断完成后直接进入练习，学员的认同状态是"默认同意"
- SyndromeDetailModal（C10）展示统计数据但没有教学状态（teachingState），无法回答"这个症候我掌握了吗？"

**问题在于**：
- 如果这是完成品，那意味着 PM 认为"展示数据就够了，操作是 AI 的事"。但 PracticeTaskCard 的"提交"确实是操作——只是做了但没有反馈。这更像是做到一半停下来等后续需求。
- 如果这是半成品，那每个组件的"完成标准"需要明确。目前没有一个组件有明确的 DoD 标准，无法判断是"改完了"还是"还有下一轮"。
- **判断**：12 个组件中，没有一个可以被认为是"面向用户的完成品"。它们更像是"后端数据的前端映射"——数据能显示了，但用户体验闭环没有闭合。

### Q3：诊断确认如果做成交互 UI，是在聊天流中弹窗，还是在聊天流外的独立入口？

这是两种完全不同的策略：

| 方案 | 位置 | 优势 | 风险 |
|------|------|------|------|
| 聊天流内嵌 | DiagnosisCard 底部增加确认按钮组 | 上下文连续，学员立即看到诊断并确认 | 卡片臃肿，可能打断阅读流 |
| 聊天流外 Modal | 诊断输出后自动弹出确认 Modal | 操作空间大，可以展示更复杂的确认选项 | 弹窗打断感强，学员可能随手点"确认" |

**追问**：
- 如果选择聊天流内嵌，那 DiagnosisCard 的高度会增加 50-80px，且"确认"和"质疑"按钮在折叠状态下应该可见还是仅展开可见？
- 如果选择独立 Modal，那每次诊断都弹窗吗？如果连续两轮诊断同一个症候，第二次还弹窗吗？
- 参考 AttitudeSuggestionBanner（C2）的模式——这是一个在聊天流中出现的横幅操作组件——看起来团队倾向于"内嵌"风格。

### Q4：书架页（ProgressCard 所在页）是主页还是二级页面？

现状：
- Tab 排序：书架（tab 1）→ 对话（tab 2）→ 应用（tab 3）
- ProgressCard（C7）放在书架页顶部，onPress 跳转到 `/progress-detail`
- 但绝大部分用户交互发生在对话页

**问题在于**：
- 书架页被设计为"首屏"，但用户进入 App 后的真实行为是直接进入对话。书架页的实际使用频率可能极低。
- ProgressCard 需要 onPress 才能看到进度详情。如果学员从不主动切到书架页，进度展示等于没有。
- 对话页的 header 区域目前只展示了子阶段标签和态度指示器，空间充裕但未利用。
- **核心问题**：学习进度应该是"主动吸引学员看"还是"学员想看时自己去找"？如果是前者，进度概览应该出现在对话页而非独立的书架页。

### Q5：多轮评估结果——学员用什么样的频率关心"我进步了吗"？

现状：
- training-evaluation.ts 有完整的改善/恶化/稳定判断逻辑
- 但多轮评估结果只在 LLM context 中使用，无 UI
- 学员只能通过 AI 自然语言中的只言片语感知自己的进步

**问题在于**：
- 学员什么时候会关心进步？每次对话结束后？每周一次？主动问"我进步了吗"才触发？
- 如果每次诊断后都展示评估结果，信息密度太高，学员可能忽略
- 如果只在学员主动问的时候展示，那 90% 的学员可能永远不问，进步可视化等于不存在
- **真实场景**：学员关心进步的时刻是"当我感觉自己在练习但不确定有没有用"的时候。这种"不确定感"通常出现在完成 3-5 次训练之后，而非每次诊断后。
- **设计方向**：多轮评估不应是"每次展示"的信息，而应是"达到里程碑时自然浮现"的反馈。类似于游戏中的成就弹出——不频繁，但有意义。

### Q6：学员画像（StudentProfile）展示给谁看？

现状：
- `buildStudentContext()` 产出了完整画像数据：proficiency、cognitiveStyle、syndromeProfile、stagnation
- 但这些数据**只注入到 LLM prompt 中**，没有任何 UI 展示
- 学员画像的"被看到"的唯一途径是通过 AI 的话：比如"从我们的对话来看……"

**问题在于**：
- 如果画像只给 AI 看，那为什么要算 cognitiveStyle？AI 知道学员是分析型思维就够了，学员自己知道有什么用？
- 如果画像要给学员看，那展示到什么粒度？"你是中级写手"这种一句话总结就够了，还是需要详细到"你的 P003 情绪标签化症候有改善趋势"？
- **真实需求**：学员画像的真正用户是 AI（教学决策），不是学员。proficiency 和 cognitiveStyle 是 AI 选择教学方式的依据，展示给学员的价值不大。但症候层面的 teachingState 和改进趋势，学员有知情权和成就感需求。
- **设计方向**：画像展示应聚焦"学员能感知进步"的部分（teachingState、trend、达标率），而非学员无法干预的部分（cognitiveStyle、proficiency 数字值）。

---

## 第二部分：交互流程设计

### 流程 1：诊断确认流程

#### 触发条件
识别层输出 YS_DIAGNOSIS，教学层将诊断结果发送到聊天流后。

#### Step-by-Step 交互

1. **诊断结果展示**：AI 消息中包含 DiagnosisCard（C8），展示症候标签 + 证据 + 信心百分比。此时卡片的底部**新增一个确认区域**。

2. **确认区域外观**：
   - 显示文字"你认同这个诊断吗？"
   - 三个按钮：**"认同"**（主要操作，绿色/蓝色）、**"部分认同"**（次要操作）、**"不认同"**（文字链接样式）
   - 按钮仅在诊断展示后可见。如果学员切走再回来，状态保持。

3. **学员点击"认同"**：
   - 按钮变灰，显示 ✓ 已确认
   - 调用 `confirmDiagnosis(sessionId, syndromeIds)` → DAO 层写入 teaching_history，状态为 `confirmed`
   - 数据流：展示层 → chat-store → chat-service → diagnosis-dao.confirmDiagnosis()
   - 效果：当前症候被锁定，AI 可以进入训练环节
   - UI 变化：确认区域消失，DiagnosisCard 右上角出现绿色 ✓ "已确认"标记

4. **学员点击"部分认同"**：
   - 按钮变灰，显示"已记录"
   - 弹出**轻量级输入面板**（非 Modal，原地展开 TextInput）：
     - "你认同诊断方向，但觉得原因有偏差？说说你的想法："
     - 学员输入简短反驳或补充
     - 提交后调用 `disputeDiagnosis(sessionId, syndromeIds, reason)`
   - 数据流：同"认同"，但状态为 `tentative`
   - UI 变化：DiagnosisCard 右上角出现黄色 ⚠ "已反馈"标记
   - 后续影响：下一轮 AI 输出时会收到"学员部分认同"的 context 信息

5. **学员点击"不认同"**：
   - 按钮变灰，立即展开**原因说明面板**（同部分认同的面板，但标题变为"你觉得问题出在哪？"）
   - 学员提交后调用 `disputeDiagnosis(sessionId, syndromeIds, reason)`
   - 数据流：同上，状态为 `contested`
   - UI 变化：DiagnosisCard 右上角出现橙色 ✋ "已质疑"标记
   - 后续影响：该症候进入待定状态，AI 将启动再评估流程

6. **学员跳过/不操作**：
   - 如果学员在诊断后直接发了新消息（没有点击任何确认按钮），系统自动记录状态为 `unconfirmed`
   - DiagnosisCard 保持中性状态，右上角无标记
   - AI 在下一轮可以自主决定是否继续追问确认

#### 边界情况
- **多症候诊断**：如果一次诊断出 2 个症候，确认操作**按症候维度进行**——学员可以对症候 A 点"认同"，对症候 B 点"部分认同"。每个症候独立记录确认状态。
- **再次诊断同症候**：如果同一症候被第二次诊断（新轮次），旧的确认标记清空，重新进入确认流程。
- **无操作时的沉默超时**：不设超时。如果学员在诊断后直接说"我们练一下"，视为默认认同（状态记为 `confirmed`）。

---

### 流程 2：训练流程

#### 触发条件
学员已确认诊断（或认定为默认确认），AI 发出练习任务。或学员在 P2 子阶段手动切换到 PRACTICE。

#### Step-by-Step 交互

1. **训练任务出现（PRACTICE 子阶段）**：
   - PracticeTaskCard（C4）在聊天流中渲染
   - 状态：`status = 'pending'`
   - 数据源：`chat-store.activePracticeTask`
   - 展示：症候标签 + 任务描述 + 目标 + 文本框 + 提交/跳过按钮

2. **学员作答**：
   - 在文本框中输入内容
   - 提交按钮在无内容时置灰
   - 学员可随时点击"跳过"→ 调用 `skipPractice()` → 子阶段回到 DIAGNOSIS

3. **学员提交（状态：submitting）**：
   - 提交按钮变为加载中动画
   - 文本框变为只读（防止修改）
   - 调用 `submitPractice(content)` → store 设子阶段为 FEEDBACK → 调用 `sendMessage()` 将答案发到 AI

4. **训练结果反馈（FEEDBACK 子阶段）**：
   - **当前缺失，需要新增**：AI 返回评估结果后，PracticeTaskCard 需要从"输入模式"切换到"结果模式"
   - 结果模式展示内容：
     - 学员作答的缩略预览（可展开）
     - 评估结果标签：**✓ 达标**（绿色）/ **◐ 部分达标**（黄色）/ **✗ 未达标**（红色）
     - AI 的简要反馈文本
     - 如果是"达标"——显示 🎉 完成标记和"继续"按钮
     - 如果是"部分达标"——显示"再试一次"按钮（回到步骤 1，但 task 内容不变）
     - 如果是"未达标"——显示"换个方法练"按钮（AI 会换降级模板）

5. **下一轮**：
   - 学员点击"继续"或"再试一次"后
   - 子阶段切回 DIAGNOSIS（继续循环）
   - 如果同一症候连续 3 轮未达标，展示特殊状态："这个症候有点顽固，我们先放一放，聊聊别的问题？"

6. **所有节点上的 UI 状态**：

| 环节 | 组件状态 | 关键 UI 特征 |
|------|---------|-------------|
| 任务出现 | PracticeTaskCard.status = 'pending' | 文本框可输入，提交按钮/跳过按钮可见 |
| 学员作答中 | PracticeTaskCard.status = 'answering' | 文本框有内容，提交按钮高亮 |
| 提交中 | PracticeTaskCard.status = 'submitting' | 按钮 loading，文本框 readonly |
| 达标 | PracticeTaskCard.status = 'passed' | 绿色标记 + 反馈 + "继续"按钮，文本框变为只读预览 |
| 部分达标 | PracticeTaskCard.status = 'partial' | 黄色标记 + "再试一次"按钮 |
| 未达标 | PracticeTaskCard.status = 'failed' | 红色标记 + "换个方法"按钮 |
| 超过轮次上限 | SystemBanner | 红色文字横幅："当前症候训练已达上限" |
| 跳过 | PracticeTaskCard 消失 | - |

---

### 流程 3：多轮评估流程

#### 触发条件
学员在对话中表达进步诉求（如"我进步了吗"）或系统检测到里程碑达成（连续 3 次训练达标）。**不自动触发，不每日弹窗。**

#### Step-by-Step 交互

1. **触发评估**：
   - 学员输入"我进步了吗""我练了这么久有效果吗"或类似语义
   - AI 识别到进步诉求，触发 `training-evaluation.ts` 的多轮评估逻辑
   - 注意：这不是一个"按钮触发"的流程，而是 AI 驱动的——因为评估需要结合 LLM 的语义理解

2. **评估面板弹出**：
   - 新建一个**评估面板组件**（当前不存在，需新增）
   - 位置：聊天流中的 AI 消息气泡内（非独立页面）
   - 面板结构：
     - 标题："📈 进步报告"
     - 总体判断：**改善 ↑**（绿色）/ **稳定 →**（黄色）/ **恶化 ↓**（红色）——大号字体
     - 判断依据的简要文字说明
     - 症候列表：每个症候的改善/恶化状态 + severity 变化摘要
     - 教学状态变化：identified → in_progress → consolidating → mastered 的进展情况

3. **学员可以做的操作**：
   - 点击单个症候项 → 展开该症候的详情（类似 SyndromeDetailModal 的轻量版内嵌）
   - 点击"查看完整进度" → 导航到 `/progress-detail` 页面
   - 关闭面板（折叠）

4. **数据展示维度**：

| 维度 | 展示方式 | 数据来源 |
|------|---------|---------|
| 综合趋势 | ↑/→/↓ 大图标 + 文字描述 | training-evaluation.ts 三合一判断 |
| 严重度趋势 | 各症候的 severity 变化箭头 | student-profile.ts computeTrend |
| 训练达标率 | "最近 5 次训练中 4 次达标" 文字 | training-loop.ts / training-evaluation.ts |
| 教学状态进阶 | identified → in_progress → consolidating → mastered 路线图 | student-profile.ts inferTeachingState |
| 症候列表 | 每个症候 + teachingState 标签 + 趋势箭头 | syndromeProfile |

5. **边界情况**：
   - **数据不足**：诊断次数 < 2 或训练次数 < 3 时，面板显示"数据还不够——再练几次，我来给你做评估"而不是空面板
   - **所有症候 mastered**：面板显示"🎉 恭喜！当前所有症候都已掌握，可以进入下一阶段了"
   - **恶化检测**：如有恶化信号，面板增加红色告警区域，显示"⚠️ 需要注意：P003 有恶化趋势"

---

### 流程 4：画像查看流程

#### 核心原则
画像的"入口"不是独立页面，而是一个**学员在需要时可以查看的侧方面板**。不主动展示给学员，因为画像的主要消费者是 AI 而非学员。

#### Step-by-Step 交互

1. **入口**：
   - 对话页 header 区域新增一个头像/信息图标（放在 AttitudeIndicator 旁边）
   - 或者：在当前书架页的 ProgressCard 下方增加"我的写手档案"入口
   - 不主动弹窗，不打扰学员

2. **进入"写手档案"页面**：
   - 这是一个**底部半屏面板**（与 SyndromeDetailModal 同款），非全屏页面
   - 标题："我的写手档案"

3. **看到的内容**：

   **区块一：写手等级**（卡片形式）
   - 等级标签：初级写手 / 中级写手 / 高级写手
   - 进度条示意（当前等级内的进度，非完成度）
   - 简短描述（来自 `formatProfileText` 的精简版）

   **区块二：症候总览**（聚合视图）
   - 当前活跃症候数量
   - 按 teachingState 分组计数：训练中 N 个 / 趋稳中 N 个 / 已掌握 N 个
   - 可点击展开列表（跳转到 SyndromeTrendList 同款）

   **区块三：认知风格**（可选展示）
   - 如果系统识别到明确的认知风格（confidence > 0.7），展示一行："你的思考风格倾向于【分析型思维】，喜欢逻辑和结构"
   - 如果 confidence <= 0.7，不展示（避免错误信息）

   **区块四：学习状态**
   - 停滞检测结果（如有）："最近 2 次对话无明显改善" + 建议动作
   - 总诊断次数 + 总训练次数（已有数据）

4. **学员能做什么**：
   - 点击症候分组 → 跳转到症候详情列表（复用 SyndromeTrendList）
   - 查看——不修改（学员不应能修改自己的画像，这是 AI 的决策依据）
   - 关闭面板

5. **明确不展示的数据**：
   - proficiency 的数字置信度（0.8、0.9 等对学员无意义）
   - 教学策略效果历史（`buildStrategyEffectiveness`，这是 AI 的教学决策数据，展示给学员会造成信息污染）
   - FSRS stability / difficulty 数值

---

## 第三部分：组件增减决策

### 保留组件（7 个）

#### C1. SyndromeTag → ✅ 保留，增加 teachingState 视觉提示
- **理由**：6 个组件复用，基础原子组件，保留
- **修改**：增加一个 `teachingState?: TeachingState` 可选 prop
  - 当传入时，标签右下角增加一个小色点指示教学状态：identified=灰色、in_progress=蓝色、consolidating=绿色（渐变动画）、mastered=金色（星形图标）
  - 不传时保持现有行为（向后兼容）
- **不修改**：size、color、severity 映射保持不变

#### C6. MiniTrendChart → ✅ 保留，不变
- **理由**：纯展示柱状图组件，职责单一，复用性好
- **修改**：无

#### C7. ProgressCard → ✅ 保留，增加"写手档案"入口
- **理由**：书架页核心组件，展示进度概览
- **修改**：
  - 在 footer 区域增加"📋 写手档案"入口（轻量文字链接），点击触发学员画像面板
  - 进度条增加趋势箭头（↑/→/↓），表示近期变化方向（如果可计算）
  - 如果 stagnation 检测为 true，卡片顶部出现黄色告警条

#### C9. TaskPanel → ✅ 保留，增加症候教学状态展示
- **理由**：P2 阶段的任务面板，功能完整
- **修改**：每项增加 teachingState 色点（同 C1 修改）
- 增加"已完成"状态的折叠（已解决的症候默认隐藏，可展开查看历史）

#### C10. SyndromeDetailModal → ✅ 保留，增加教学状态和子维度
- **理由**：症候详情底部面板，已有完整数据展示框架
- **修改**：
  - 增加 teachingState 展示（大号标签 + 色点）
  - 增加子维度训练历史（如果该症候有训练记录）：展示最近训练的子维度和结果
  - 增加"达标率"展示（最近 5 次训练的达标次数比例）

#### C11. SubphaseIndicator → ✅ 保留，增加训练循环阶段指示
- **理由**：header 子阶段展示，简单有效
- **修改**：增加"step N/M"显示，表示当前在训练循环的第几步（如 "练习中（2/4）"），帮助学员感知流程进度
- 训练循环的 4 步对应：1=任务展示、2=学员作答、3=反馈评估、4=结果记录——但 UI 只需显示到步 3 即可

#### C12. SessionDrawer → ✅ 保留，不变
- **理由**：会话管理功能完整，交互流畅
- **修改**：无

### 修改组件（4 个）

#### C2. AttitudeSuggestionBanner → ✏️ 修改，作为通用 Banner 模板
- **理由**：当前只用于态度切换建议，但其交互模式（横幅 + 操作按钮）适合复用给"停滞检测告警"
- **修改**：
  - 重构为通用 Banner 容器，支持不同 type（attitude_suggestion / stagnation_warning / evaluation_milestone）
  - **不改名**（向后兼容），但内部支持扩展
  - 增加停滞告警类型：黄色背景 + "📊 学习提醒"标题 + 停滞原因 + "查看建议"按钮

#### C3. AttitudeIndicator → ✏️ 修改，header 布局调整
- **理由**：当前 header 信息密度低，需要为新的互动元素腾空间
- **修改**：
  - 调整为紧凑模式（移除冗余 padding）
  - 新增旁边的"写手档案"图标入口

#### C4. PracticeTaskCard → ✏️ 大幅度修改，增加结果反馈
- **理由**：当前最大的交互缺口——提交后无反馈
- **修改**：
  - 新增状态机：`pending → answering → submitting → passed / partial / failed`
  - 新增结果模式 UI（见流程 2）
  - 新增"继续"/"再试一次"/"换个方法"按钮（基于评估结果切换）
  - 新增提交后文本框只读预览模式
  - 新增轮次计数（"第 X/3 次尝试"）
  - 超过 3 轮时显示"已达到本训练轮次上限"提示

#### C8. DiagnosisCard → ✏️ 大幅度修改，增加诊断确认区域
- **理由**：当前最大的交互缺口——诊断无确认闭环
- **修改**：
  - 在展开区的按钮行上方，新增**诊断确认区域**（见流程 1）
  - 确认区域包含"认同"/"部分认同"/"不认同"三个操作
  - 确认后卡片右上角出现确认状态标记
  - "开始练习"按钮的显隐逻辑：仅在学员确认（confirmed/tentative）后才 showStartPractice=true

### 删除组件（0 个）
- **理由**：现有 12 个组件都有明确的职责和复用场景，不需要删除

### 新增组件（4 个）

#### N1. EvaluationReportPanel → 🆕 多轮评估面板
- **职责**：在聊天流中展示多轮评估结果
- **数据来源**：`training-evaluation.ts` 的综合判断 + `student-profile.ts` 的趋势数据
- **交互**：
  - AI 触发（学员问进步或里程碑达成），非按钮触发
  - 展示综合趋势 + 症候分项
  - 每项可点击展开详情
  - "查看完整进度" → 导航到 `/progress-detail`
- **注意**：这不是一个独立的 Modal，而是嵌在 AI 消息气泡中的富文本面板。复用部分 SyndromeDetailModal 的样式但更轻量。

#### N2. ConfirmationBar → 🆕 诊断确认按钮组
- **职责**：嵌入在 DiagnosisCard 底部的确认交互区域
- **数据来源**：`chat-store` 最新诊断结果
- **交互**：
  - 三个确认按钮
  - "不认同"和"部分认同"触发 inline TextInput
  - 调用 `confirmDiagnosis()` / `disputeDiagnosis()`
- **注意**：这是一个内嵌组件，不是 Modal。设计参考 AttitudeSuggestionBanner 的横幅风格。

#### N3. StudentProfilePanel → 🆕 学员画像半屏面板
- **职责**：展示学员画像概览（写手等级、症候总览、认知风格、学习状态）
- **数据来源**：`buildStudentContext()` 输出
- **交互**：底部 Modal（与 SyndromeDetailModal 同款）
- **入口**：书架页 ProgressCard 底部 + 对话页 header 图标
- **注意**：不展示 AI 的内部数据（confidence 数值、教学策略效果、FSRS 参数）

#### N4. TrainingResultBadge → 🆕 训练结果标签（复用组件）
- **职责**：在 PracticeTaskCard 提交后展示训练结果
- **变体**：达标（绿色 ✓）/ 部分达标（黄色 ◐）/ 未达标（红色 ✗）
- **数据来源**：`training-loop.ts` 阶段 3 的评估结果
- **注意**：同时可在 SyndromeDetailModal 中展示"最近一次训练结果"的徽章

### 组件决策汇总表

| 组件 | 决策 | 核心改动 | 优先级 |
|------|------|---------|--------|
| C1 SyndromeTag | 保留+修改 | 新增 `teachingState` prop + 色点 | P0 |
| C2 AttitudeSuggestionBanner | 修改 | 增加停滞告警类型 | P1 |
| C3 AttitudeIndicator | 修改 | 增加"写手档案"入口 | P1 |
| C4 PracticeTaskCard | 大幅修改 | 状态机 + 结果反馈 + 轮次控制 | **P0** |
| C5 SyndromeTrendList | 保留 | 无 | - |
| C6 MiniTrendChart | 保留 | 无 | - |
| C7 ProgressCard | 保留+修改 | 写手档案入口 + 趋势箭头 | P1 |
| C8 DiagnosisCard | 大幅修改 | 诊断确认区域 + 确认状态标记 | **P0** |
| C9 TaskPanel | 保留+修改 | teachingState 色点 | P1 |
| C10 SyndromeDetailModal | 保留+修改 | teachingState + 子维度 + 达标率 | P1 |
| C11 SubphaseIndicator | 保留+修改 | "step N/M" 训练步骤指示 | P2 |
| C12 SessionDrawer | 保留 | 无 | - |
| N1 EvaluationReportPanel | **新增** | 多轮评估展示 | **P0** |
| N2 ConfirmationBar | **新增** | 诊断确认按钮组 | **P0** |
| N3 StudentProfilePanel | **新增** | 学员画像 | P1 |
| N4 TrainingResultBadge | **新增** | 训练结果标签 | P1 |

---

## 第四部分：数据流整合

### 确认→训练 链路（当前断裂的环节）

```
[展示层] DiagnosisCard 展示诊断结果
    ↓
[展示层] ConfirmationBar (N2) 展示确认按钮
    ↓ 学员点击"认同"
[展示层] → chat-store.confirmDiagnosis() → diagnosis-dao.confirmDiagnosis()
    ↓ 更新 diagnosis_results.confirmed = true
[展示层] DiagnosisCard 右上角显示 ✓ 已确认
    ↓ showStartPractice 变为 true
[展示层] 学员点击"开始练习"
    ↓
[教学层] → chat-store.startPractice() → setSubphase('PRACTICE')
[展示层] PracticeTaskCard (C4) 渲染
```

### 训练→反馈→展示 链路（当前无结果的环节）

```
[展示层] PracticeTaskCard 提交学员作答
    ↓
[展示层] → chat-store.submitPractice() → sendMessage() + setSubphase('FEEDBACK')
    ↓
[教学层] AI 评估（training-loop.ts 阶段3）
    ↓ AI 返回评估结果
[展示层] PracticeTaskCard.status → 'passed' | 'partial' | 'failed'
    ↓
[展示层] TrainingResultBadge (N4) 展示结果标签
    ↓
[展示层] 学员点击"继续"/"再试一次"/"换个方法"
```

### 评估→展示 链路（当前完全缺失的环节）

```
[教学层] training-evaluation.ts 多轮评估触发
    ↓
[教学层] AI 生成评估结论 → 响应中包含评估数据
    ↓
[展示层] EvaluationReportPanel (N1) 在 AI 消息中渲染
    ↓ 展示综合趋势 + 症候分项
[展示层] 学员点击症候项 → SyndromeDetailModal (C10) 打开详情
    ↓
[展示层] 学员点击"查看完整进度" → /progress-detail 页面
```

### 画像→展示 链路（当前完全缺失的环节）

```
[学员入口] 书架页 ProgressCard 底部 or 对话页 header 图标
    ↓
[展示层] StudentProfilePanel (N3) 底部 Modal 弹出
    ↓
[记忆层] buildStudentContext() 数据 → 前端渲染
  ├── 写手等级（proficiency）
  ├── 症候总览（syndromeProfile 聚合）
  ├── 认知风格（cognitiveStyle，confidence > 0.7 时）
  └── 学习状态（stagnation 等）
    ↓
[展示层] 点击症候分组 → SyndromeTrendList (C5) → SyndromeDetailModal (C10)
```

---

## 第五部分：Spec DoD

### 完成标准（Definition of Done）

1. **诊断确认交互**
   - [ ] 所有学员可点击"认同"/"部分认同"/"不认同"三个按钮对诊断结果做出回应
   - [ ] 确认后 DiagnosisCard 显示对应的状态标记（✓/⚠/✋）
   - [ ] "部分认同"和"不认同"触发 inline TextInput 收集学员反驳理由
   - [ ] 确认/质疑数据通过 chat-store 写入 `teaching_history` 表
   - [ ] "开始练习"按钮仅在确认后可见

2. **训练结果反馈**
   - [ ] PracticeTaskCard 在提交后显示达标/部分达标/未达标的结果标签
   - [ ] 结果标签视觉风格：绿色 ✓ / 黄色 ◐ / 红色 ✗
   - [ ] 达标后显示"继续"按钮，部分达标显示"再试一次"，未达标显示"换个方法"
   - [ ] 同一症候连续 3 轮未达标时显示上限提示
   - [ ] 提交后文本框进入只读预览模式

3. **多轮评估面板**
   - [ ] 学员表达进步诉求时，AI 消息中包含 EvaluationReportPanel
   - [ ] 面板展示综合趋势判断（↑/→/↓）+ 症候分项列表
   - [ ] 数据不足时展示"数据还不够"而不是空面板
   - [ ] 所有症候已掌握时展示庆祝状态
   - [ ] 有恶化信号时展示告警区域

4. **学员画像可视化**
   - [ ] 书架页 ProgressCard 底部有"写手档案"入口
   - [ ] 对话页 header 有画像入口图标
   - [ ] 画像面板以底部 Modal 形式展示
   - [ ] 展示写手等级、症候总览、认知风格（高置信度时）、学习状态
   - [ ] 不展示 AI 内部数据（confidence 数值、策略效果、FSRS 参数）

5. **教学状态展示**
   - [ ] SyndromeTag 支持 `teachingState` prop 并显示对应色点
   - [ ] SyndromeDetailModal 展示症候的 teachingState
   - [ ] TaskPanel 每项展示 teachingState 色点
   - [ ] 色点映射：identified=灰、in_progress=蓝、consolidating=绿、mastered=金

### 明确不做（Out of Scope）

- **不重写现有组件**：所有改动基于现有组件进行增量修改，不从头重写
- **不引入新的后端服务**：所有数据来自已有 DAO/Service（confirmDiagnosis、disputeDiagnosis、buildStudentContext、training-evaluation.ts）
- **不做全屏进步仪表盘**：多轮评估使用聊天流内嵌面板，不建新页面（"/progress-detail"已存在）
- **不做学员画像编辑**：学员只能查看，不能手动修改自己的画像数据
- **不做 FSRS 参数可视化**：stability、difficulty、interval 等数值不对学员展示
- **不做症候毕业动画**：mastered 状态用金色星形标记，不做过度动效
- **不实现自动弹窗**：评估面板不主动弹窗（学员触发或 AI 触发），画像面板不主动弹出
- **不做多轮评估的定时推送**：不设每日/每周自动推送，只在学员问或里程碑达成时触发
- **不做社交化功能**：不对比其他学员的进步，不共享画像

---

## 第六部分：实施建议

### 实施顺序

| 优先级 | 任务 | 工作量估计 | 依赖 |
|--------|------|-----------|------|
| **P0-1** | DiagnosisCard + ConfirmationBar（诊断确认） | 中（3-4 天） | 无 |
| **P0-2** | PracticeTaskCard + TrainingResultBadge（训练反馈） | 中（3-4 天） | P0-1（确认后训练） |
| **P0-3** | SyndromeTag teachingState 色点 | 小（1 天） | 无 |
| **P1-1** | EvaluationReportPanel（多轮评估） | 中（3 天） | P0-2（训练数据积累） |
| **P1-2** | StudentProfilePanel + ProgressCard 入口 | 中（2-3 天） | 无 |
| **P1-3** | SyndromeDetailModal 增加 teachingState + 子维度 | 小（1-2 天） | P0-3（teachingState） |
| **P1-4** | TaskPanel teachingState 色点 | 小（0.5 天） | P0-3 |
| **P2-1** | SubphaseIndicator 训练步骤指示 | 小（0.5 天） | 无 |
| **P2-2** | AttitudeSuggestionBanner 泛化 | 小（1 天） | 无 |

### 风险与缓解

| 风险 | 概率 | 缓解措施 |
|------|------|---------|
| DiagnosisCard 交互复杂度增加，UI 拥挤 | 高 | 确认区域在折叠状态下隐藏，展开后可见 |
| PracticeTaskCard 状态机改动影响现有聊天流 | 中 | 保持 `pending` 为默认状态，新状态只在提交后激活 |
| 多轮评估面板数据不足时用户体验差 | 中 | 明确"数据不足"状态的设计，不展示空面板 |
| 学员画像面板数据过少（新学员） | 中 | 新学员场景：展示"刚开始学习，坚持几轮训练后画像会更清晰" |
| ConfirmationBar 与"开始练习"按钮的时序冲突 | 低 | 确认后再显示"开始练习"，不在确认前让学员开始练习 |

---

## 关联文件

- 现状报告：[display-layer-current-state.md](../research/display-layer-current-state.md)
- 诊断确认设计：[diagnosis-confirmation-design.md](../research/diagnosis-confirmation-design.md)
- 五层架构：[five-layer-architecture.md](../../architecture/five-layer-architecture.md)
- 现有组件列表：`src/components/`
- 训练评估逻辑：`src/assets/skills/training-evaluation.ts`
- 学员画像逻辑：`src/services/student-profile.ts`
- 诊断 DAO：`src/db/dao/diagnosis-dao.ts`
- 聊天 Store：`src/store/chat-store.ts`
