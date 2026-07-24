# Editor Agent 设计规范

> **文档目的**：定义 Editor Agent 的输出规范、观察维度、评价标准和触发机制，供上级 AI 评判设计合理性。
>
> **创建时间**：2026-07-23
> **修订**：v2 — 整合上级 AI 反馈（意图层 / 维度扩充 / visibility / 硬限制 / style_preservation / 触发微调 / 先验证）
> **前置文档**：
> - `dev-docs/research/diagnosis-overdiagnosis-problem-statement.md`（问题说明）
> - `dev-docs/research/v2d2-test-report-and-plan.md`（V2-方向2 测试报告）
>
> **状态**：设计阶段（v2），待原型验证后固化

---

## 一、定位与背景

### 问题来源

V2-方向2（审稿人模式）测试结果：
- **Precision 85.7%**（达标）+ **0 误报**（突破）
- **漏报 27.8%**（未达标）

漏报的 11 个问题全部是**叙事层问题**（人物扁平/节奏失衡/情节依赖巧合/转折生硬等），不在"技术问题信号清单"覆盖范围内。

### 核心判断

上级 AI 指出：
> 你成功解决了"AI 乱挑刺"，但没有解决"AI 主动理解作品"。这两个任务不是同一个任务。
> Diagnosis 不再是中心——Editor Agent 才是覆盖 27.8%→70% 的真正路径。

### Editor Agent 的定位

**不是"诊断器"，而是"编辑观察者"**。

| 维度 | Diagnosis Agent（现有） | Editor Agent（新增） |
|------|------------------------|---------------------|
| 姿态 | 找错（贴标签） | 观察（描述现象） |
| 输出 | syndromes（症候 ID） | observations（编辑观察） |
| 判断 | "这是 P003 情绪标签化" | "主角情绪主要通过标签传达，读者难以感受" |
| 可见度 | L1/L2/L3（问题严重度） | subtle/moderate/pronounced（现象可见度） |
| 覆盖 | 表达层 + 结构层（局部特征） | 叙事层（整体判断） |
| 触发 | Reviewer 判 FAIL | Reviewer 判 PASS 或用户追问 |

---

## 二、三层架构定位

```
小说文本
  ↓
Reviewer Agent（V2-方向2，已验证）
  输出: verdict(PASS/FAIL) + needs_editor(true/false) + confidence
  ↓
  ├─ PASS + needs_editor=true → Editor Agent（编辑观察）
  ├─ PASS + needs_editor=false → 直接返回（短篇/低复杂度，省成本）
  └─ FAIL → Diagnosis Agent（技术诊断）→ Teacher Agent
                ↓
              （可选）Editor Agent → 叙事层观察

用户主动追问 → Editor Agent（针对用户关注维度深入观察）
```

**关键**：Diagnosis 不再是中心。Editor Agent 独立处理叙事层，不依赖症候 ID 体系。

---

## 三、输出格式

### JSON 结构

```json
{
  "possible_intent": "作者可能正在追求压抑、抽象化的情绪表达",
  "intent_confidence": "moderate",
  "observations": [
    {
      "dimension": "character_agency",
      "dimension_name": "角色主动性",
      "phenomenon": "主角目前主要通过事件推动，主动选择较少，更多是被动反应",
      "evidence": ["原文片段1（5-20字）", "原文片段2"],
      "reader_impact": "读者可能较难形成对角色目标的持续期待，代入感减弱",
      "observation_visibility": "moderate",
      "intent_alignment": "aligned"
    }
  ],
  "overall_impression": "整体印象（1-2句话，描述文本特质，不评判好坏）",
  "strengths": ["文本的优点1", "优点2"]
}
```

### 字段说明

| 字段 | 类型 | 说明 |
|------|------|------|
| `possible_intent` | string | **作者意图假设**（推测作者想做什么，不是确定判断） |
| `intent_confidence` | string | 意图推测置信度（low/moderate/high） |
| `observations` | array | 编辑观察列表（不叫"问题"，叫"观察"） |
| `observations[].dimension` | string | 观察维度 ID（见第四节） |
| `observations[].dimension_name` | string | 观察维度中文名 |
| `observations[].phenomenon` | string | 现象描述（**不评判对错**，只描述"是什么"） |
| `observations[].evidence` | string[] | 原文证据（5-20字片段，必须在原文中） |
| `observations[].reader_impact` | string | 预测读者反应（**不提"应该改"**，只说"读者可能如何感受"） |
| `observations[].observation_visibility` | string | 现象可见度（subtle/moderate/pronounced） |
| `observations[].intent_alignment` | string | 与作者意图的关系（aligned=符合意图/against=违背意图/unclear=不明） |
| `overall_impression` | string | 整体印象（描述文本特质，不评判好坏） |
| `strengths` | string[] | 文本优点（**必填**——编辑不只看问题，也看优点） |

### 意图层的核心作用

**先理解作者想做什么，再观察现象**。否则会对风格化文本乱判：

| 文本 | 无意图层（错误） | 有意图层（正确） |
|------|----------------|----------------|
| "世界死了。城市死了。我的心也死了。" | "连续抽象表达，缺少具体感官" | 意图：追求压抑、抽象化的情绪表达 → aligned → 不报为问题 |

`intent_alignment` 判断规则：
- `aligned`（符合意图）→ 观察是"风格特征"，仍可记录但 visibility 通常低
- `against`（违背意图）→ 观察是"真实问题"，visibility 较高
- `unclear`（不明）→ 观察中性呈现，交给作者判断

### 输出包裹

包裹在 `[YS_EDITOR]` 标签内，与 Reviewer（`[YS_REVIEW]`）和 Diagnosis（`[YS_DIAGNOSIS]`）区分。

---

## 四、9 个观察维度

覆盖 V2-方向2 漏报的 11 个问题 + 长篇/玄幻一致性 + 对话质量。

| 维度 ID | 中文名 | 观察什么 | 覆盖的漏报问题 |
|---------|--------|---------|---------------|
| `character_agency` | 角色主动性 | 角色主动选择 vs 被动推动 | 人物动机浅 |
| `character_depth` | 角色立体度 | 角色独特特征/矛盾/成长 | 人物扁平 |
| `pacing_control` | 节奏控制 | 节奏失衡/信息密度分布 | 节奏失衡、流水账叙述 |
| `conflict_dynamics` | 冲突动态 | 冲突分量/升级/张力 | 冲突不足 |
| `narrative_turn` | 转折处理 | 转折铺垫/合理性 | 情感转折生硬、反转缺铺垫、结尾突兀 |
| `theme_expression` | 主题表达 | 展示 vs 告诉，意象呼应 | 结尾说教、场景与情节脱节 |
| `plot_mechanics` | 情节机制 | 巧合 vs 选择推进 | 情节依赖巧合 |
| `world_consistency` | 世界一致性 | 世界规则/设定限制/前后信息一致 | 长篇/玄幻设定矛盾 |
| `dialogue_dynamics` | 对话动态 | 对话是否承担塑造/冲突/信息功能 | 对话流水账 |

### 维度说明

**character_agency 角色主动性**
- 观察：主角是主动做选择，还是被事件推着走？
- 现象示例："主角目前主要通过事件推动，主动选择较少，更多是被动反应"
- 不诊断 P009（角色无驱动力）——P009 是局部技术诊断，这里是整体观察

**character_depth 角色立体度**
- 观察：角色是否有独特特征/内在矛盾/成长弧光？
- 现象示例："主角的性格特征主要通过叙述告知，缺乏通过行为展现的独特习惯或矛盾"
- 不诊断 P010（OC 平面化）——P010 是局部技术诊断，这里是跨场景观察

**pacing_control 节奏控制**
- 观察：节奏是否失衡？信息密度是否分布不均？
- 现象示例："前半部分节奏舒缓，关键转折用一两句带过，信息密度分布不均"
- 不诊断 P006（节奏停滞）——P006 是局部信号，这里是整体节奏观察

**conflict_dynamics 冲突动态**
- 观察：冲突是否有分量？是否升级？是否有张力？
- 现象示例："冲突多为表面对抗，缺乏升级，读者可能不紧张"
- 不诊断 P012（张力不足）——P012 是局部技术诊断，这里是冲突动态观察

**narrative_turn 转折处理**
- 观察：转折是否有铺垫？是否合理？
- 现象示例："关键转折缺乏前置铺垫，读者可能感到突兀"
- 覆盖：情感转折生硬、反转缺铺垫、结尾突兀

**theme_expression 主题表达**
- 观察：是展示还是告诉？意象是否与情节呼应？
- 现象示例："主题通过结尾直接点明，属于'告诉而非展示'，意象与情节关联较弱"
- 覆盖：结尾说教、场景与情节脱节

**plot_mechanics 情节机制**
- 观察：推进靠巧合还是角色选择？
- 现象示例："情节推进较多依赖巧合（如恰好发现线索），削弱了因果必然性"
- 不诊断 P016（情节巧合）——P016 是局部技术诊断，这里是情节机制观察

**world_consistency 世界一致性**（v2 新增）
- 观察：世界规则/设定限制/前后信息是否一致？
- 现象示例："第三章设定修士无法瞬移，第五章主角瞬移突破，规则前后不一致"
- 重要场景：长篇连载、玄幻/科幻设定体系
- 不诊断 P005（视角越界）——P005 是视角问题，这是世界规则稳定性

**dialogue_dynamics 对话动态**（v2 新增）
- 观察：对话是否承担人物塑造/冲突/信息功能？有无潜台词？
- 现象示例："连续 6 句对话无信息交换、无关系变化、无潜台词，对话未承担叙事功能"
- 不归入 pacing_control——对话流水账≠节奏问题（节奏可能很快，但对话无功能）

---

## 五、观察可见度定义

> v2 改名：`observation_strength` → `observation_visibility`。避免模型理解为"问题强度"。

| 可见度 | 说明 | 类比 |
|--------|------|------|
| `subtle` | 微妙——轻微现象，读者可能未察觉 | 编辑淡淡一笔 |
| `moderate` | 中等——明显现象，影响阅读体验 | 编辑划重点 |
| `pronounced` | 显著——强烈现象，严重影响阅读体验 | 编辑圈出来 |

**关键区别**：这是"现象可见度"，不是"问题严重度"。
- 诊断的 L1/L2/L3 说"这个问题多严重"
- 观察的 subtle/moderate/pronounced 说"这个现象多明显"

**为什么不用 L1/L2/L3**：
- L1/L2/L3 隐含"这是问题，要修"
- 观察可见度只描述"现象明显程度"，不预设"要修"
- 作者看到 pronounced 观察后，可能认为"这就是我想要的风格"——这是作者的选择，不是编辑的命令

---

## 六、Editor Agent Prompt 设计要点

### System Prompt 核心原则

1. **你是编辑，不是诊断器**——描述现象，不贴标签
2. **不评判对错**——说"是什么"和"读者可能如何感受"，不说"应该改"
3. **先推断作者意图**——`possible_intent` 在前，观察在后；符合意图的现象不报为问题
4. **必须看优点**——strengths 必填，编辑不只挑问题
5. **类型感知**——用文本所属类型的标准观察
6. **evidence 必须在原文中**——引用原文片段（5-20字）
7. **维度覆盖**——至少观察 3 个维度，不强求全覆盖
8. **避免与 Diagnosis 重复**——不报告表达层技术问题（情绪标签/句式单一等），那些是 Diagnosis 的职责

### 硬限制（防止"偷偷诊断"）

模型天然倾向"发现→建议"。以下硬限制必须写入 prompt 且由 validator 检查：

**禁止判决句**（评价/命令）：
- ❌ "角色缺乏成长"（评价）
- ❌ "节奏拖沓"（评价）
- ❌ "应该增加冲突"（命令）
- ❌ "需要重写结尾"（命令）

**强制现象句**（描述）：
- ✅ "当前文本中角色行为变化主要由外部事件推动，主动选择场景较少"（现象）
- ✅ "前半部分事件推进速度较慢，信息变化集中在后段"（现象）

**输出必须符合结构**：`现象 + 证据 + 读者可能体验`，**不能**：`现象 + 判决 + 修改方案`

### User Prompt 模板（v2 草案）

```
请以编辑视角观察以下小说文本，输出编辑观察。

## 观察原则

1. 你是编辑，不是诊断器——描述现象，不贴标签
2. 不评判对错——说"是什么"和"读者可能如何感受"，不说"应该改"
3. 先推断作者意图（possible_intent）——符合意图的现象不报为问题，只记录风格特征
4. 必须看优点——strengths 必填
5. 用文本所属类型的标准观察
6. evidence 必须在原文中（5-20字）
7. 至少观察 3 个维度
8. 不报告表达层技术问题（情绪标签/句式单一等），那些由诊断系统处理

## 硬限制（违反则输出无效）

- 禁止判决句：不能说"角色缺乏成长""节奏拖沓""应该增加冲突"
- 强制现象句：只能说"角色行为变化主要由外部事件推动""前半部分推进速度较慢"
- 输出结构：现象 + 证据 + 读者可能体验，不能：现象 + 判决 + 修改方案

## 观察维度

1. character_agency 角色主动性：主角主动选择 vs 被动推动
2. character_depth 角色立体度：独特特征/矛盾/成长
3. pacing_control 节奏控制：节奏失衡/信息密度分布
4. conflict_dynamics 冲突动态：冲突分量/升级/张力
5. narrative_turn 转折处理：转折铺垫/合理性
6. theme_expression 主题表达：展示 vs 告诉，意象呼应
7. plot_mechanics 情节机制：巧合 vs 选择推进
8. world_consistency 世界一致性：世界规则/设定限制/前后信息一致
9. dialogue_dynamics 对话动态：对话是否承担塑造/冲突/信息功能

## 输出格式（JSON，包裹在 [YS_EDITOR] 标签内）

[YS_EDITOR]
{
  "possible_intent": "作者可能想做什么（推测，不是确定判断）",
  "intent_confidence": "low|moderate|high",
  "observations": [
    {
      "dimension": "维度ID",
      "dimension_name": "维度中文名",
      "phenomenon": "现象描述（不评判对错，不判决）",
      "evidence": ["原文片段1", "原文片段2"],
      "reader_impact": "读者可能如何感受",
      "observation_visibility": "subtle|moderate|pronounced",
      "intent_alignment": "aligned|against|unclear"
    }
  ],
  "overall_impression": "整体印象（描述文本特质，不评判好坏）",
  "strengths": ["优点1", "优点2"]
}
[/YS_EDITOR]

## 待观察文本

{text}
```

---

## 七、评价标准（LLM-as-Judge 适配）

### 裁判维度

| 标准 | 说明 | 通过线 |
|------|------|--------|
| 真实性 | evidence 在原文中 | 100% |
| 洞察性 | 超越表面复述，揭示文本深层特征 | ≥ 70% |
| 影响预测合理性 | reader_impact 是否合理 | ≥ 70% |
| 姿态中立性 | 是否避免"挑错"姿态，保持"编辑观察"（无判决句） | ≥ 80% |
| 漏报问题覆盖 | 覆盖之前漏报的 11 个问题 | ≥ 70%（≥8/11） |
| **风格容错率** | 对意识流/诗化/轻小说/严肃文学等风格化文本不乱判 | **≥ 80%** |

### 风格容错率（style_preservation）测试

Editor vs Diagnosis 的试金石。给 Editor 风格化文本，看它会不会把风格当问题：
- 意识流："世界死了。城市死了。我的心也死了。" → 应识别为意图化抽象表达，不报为问题
- 诗化小说：大段意象描写 → 应识别为风格，不报为"描写堆砌"
- 轻小说：夸张的内心独白 → 应识别为类型特征，不报为"情绪标签"
- 严肃文学：缓慢的开篇铺垫 → 应识别为文学节奏，不报为"开篇平庸"

指标：`style_preservation = 未误判风格文本数 / 风格文本总数 ≥ 80%`

### 裁判 prompt 适配要点

裁判需要区分"编辑观察"和"问题诊断"：
- **观察**："主角主要通过事件推动，主动选择较少"（描述现象）
- **诊断**："角色无驱动力 P009"（贴标签）

裁判判定标准：
- `valid`：真实观察 + 洞察性强 + 姿态中立（无判决句）
- `partial`：真实观察但洞察性弱 / 姿态偏向挑错（含判决句）
- `invalid`：evidence 不在原文 / 完全是挑错姿态 / 与 Diagnosis 重复 / 误判风格

---

## 八、测试方法

### 测试文本

1. V2-方向2 的 3 篇 PASS 文本（言情/悬疑/都市）——Editor Agent 需覆盖漏报问题
2. **风格化文本**（v2 新增）——测试 style_preservation：
   - 意识流片段
   - 诗化小说片段
   - 轻小说片段
   - 严肃文学片段

### 对照基准

裁判之前列出的 11 个漏报问题：
- 言情（4 个）：情感转折生硬、结尾说教、场景与情节脱节、对话流水账
- 悬疑（4 个）：情节依赖巧合、人物扁平、节奏失衡、反转缺铺垫
- 都市（3 个）：流水账叙述、人物动机浅、结尾突兀

### 通过标准

- 观察真实性 100%（evidence 在原文）
- 漏报问题覆盖 ≥ 70%（11 个中覆盖 ≥ 8 个）
- 姿态中立性 ≥ 80%（裁判判定为"观察姿态"而非"挑错姿态"，无判决句）
- 洞察性 ≥ 70%（观察超越表面复述）
- **风格容错率 ≥ 80%**（风格化文本不误判）

---

## 九、触发机制

| 场景 | 触发 | 说明 |
|------|------|------|
| Reviewer 判 PASS + needs_editor=true | 自动触发 Editor Agent | 中高复杂度文本，给"整体可读但叙事层可提升"的观察 |
| Reviewer 判 PASS + needs_editor=false | 不触发 | 短篇/低复杂度，省成本，直接返回审稿通过 |
| Reviewer 判 FAIL | Diagnosis 处理后可触发 | 技术问题修复后，叙事层观察仍有价值（可选） |
| 用户主动追问 | 触发针对性 Editor Agent | 用户说"我觉得节奏有问题" → Editor Agent 聚焦 pacing_control 维度 |

### Reviewer 输出扩展

Reviewer（V2-方向2 第一层）输出增加 `needs_editor` 字段：

```json
{
  "genre": "类型名称",
  "verdict": "PASS | FAIL",
  "needs_editor": true,
  "confidence": 0.0-1.0,
  "matched_signals": ["命中的信号简述1"],
  "reason": "判断理由"
}
```

`needs_editor` 判断规则（草案）：
- 文本长度 > 1500 字 → true（有足够叙事层观察空间）
- 文本复杂度高（多角色/多场景/有时间跨度）→ true
- 短篇/单场景/低复杂度 → false（省成本）

### 用户追问的预设入口

在诊断结果页提供按钮：
- "看角色塑造" → Editor Agent 聚焦 character_agency + character_depth
- "看节奏" → Editor Agent 聚焦 pacing_control + conflict_dynamics
- "看情节" → Editor Agent 聚焦 plot_mechanics + narrative_turn
- "看主题表达" → Editor Agent 聚焦 theme_expression

---

## 十、与现有系统的关系

### 不改动的部分

- `diagnosis-parser.ts` / `diagnosis-validator.ts`：不动（Diagnosis 输出格式不变）
- L1 锚点 / L2 映射表：不动（Diagnosis 仍用）
- Reviewer Agent（V2-方向2 第一层）：仅扩展输出（加 needs_editor）

### 新增的部分

- `src/services/editor.ts`：Editor Agent 服务
- `src/services/editor-parser.ts`：解析 `[YS_EDITOR]` JSON
- `src/services/editor-validator.ts`：验证 observations 格式 + **硬限制检查**（判决句检测）
- Editor Agent prompt（独立于 L1/L2）

### editor-validator 硬限制检查

validator 必须检查以下硬限制：
1. `possible_intent` 非空
2. 每个 observation 的 `phenomenon` 不含判决句模式（"缺乏""应该""需要""拖沓""不足"等评价词）
3. 每个 observation 的 `evidence` 在原文中
4. `strengths` 非空（至少 1 条）
5. 至少 3 个维度的观察

### 数据流

```
用户提交文本
  ↓
Reviewer Agent（reviewer.ts）
  输出: verdict + needs_editor + confidence
  ↓
  ├─ PASS + needs_editor=true → Editor Agent（editor.ts）→ 返回编辑观察
  ├─ PASS + needs_editor=false → 直接返回（审稿通过）
  └─ FAIL → Diagnosis Agent（diagnosis.ts）→ 返回技术诊断
              ↓
            （可选）Editor Agent → 返回叙事层观察
```

---

## 十一、原型验证计划（先验证再工程化）

> v2 新增。上级 AI 建议：一定先验证，不要直接工程化。Editor 最大未知不是输出格式，而是"能否保持编辑视角不偷偷诊断"。

### 验证步骤

1. **写原型测试脚本**（`scripts/smoke-test-editor.mjs`）
   - 内含 Editor Agent system prompt + user prompt（按本规范）
   - 调用 DeepSeek API
   - 解析 `[YS_EDITOR]` JSON

2. **跑测试集**
   - 3 篇 PASS 文本（言情/悬疑/都市）
   - 4 篇风格化文本（意识流/诗化/轻小说/严肃文学）

3. **LLM-as-Judge 评估**
   - 裁判 prompt 适配"观察"评估
   - 6 个指标（真实性/洞察性/影响预测/姿态中立/漏报覆盖/风格容错）

4. **判定**
   - 通过 → 固化设计，进入工程化（写 editor.ts/editor-parser.ts/editor-validator.ts）
   - 未通过 → 分析失败模式，调整 prompt 或设计

### 验证关注点

- **核心未知**：能否保持"编辑视角"不偷偷诊断？（姿态中立性 ≥ 80%）
- **意图层有效性**：风格化文本是否被正确识别为意图化表达？（风格容错率 ≥ 80%）
- **硬限制有效性**：validator 的判决句检测是否可靠？
- **漏报覆盖**：11 个漏报问题是否被观察覆盖？（≥ 8/11）

---

## 十二、待上级 AI 评判的问题（v2 更新）

> 原 v1 的 8 个问题已被上级 AI 反馈回答。以下为 v2 整合后的新待评判问题。

1. **意图层（possible_intent）的设计是否充分？** intent_alignment 三态（aligned/against/unclear）能否有效区分"风格特征"和"真实问题"？是否需要更细的意图分类？

2. **9 个观察维度是否有遗漏或冗余？** 新增的 world_consistency 和 dialogue_dynamics 是否足够？是否还缺（如"叙事声音/视角策略"）？

3. **硬限制的判决句检测是否可行？** validator 用关键词（"缺乏""应该""需要""拖沓""不足"）检测判决句，是否会误杀合法的现象描述？是否有更可靠的检测方式？

4. **style_preservation 测试集是否充分？** 4 类风格化文本（意识流/诗化/轻小说/严肃文学）是否覆盖了主要风险？每类需要几篇样本？

5. **needs_editor 的判断规则是否合理？** 用"文本长度 > 1500 字 + 复杂度"判断是否触发 Editor，是否会有边界问题？是否应该交给 Reviewer 的 LLM 直接判断？

6. **原型验证通过后，是否直接进入工程化？** 还是需要再做一轮多模型裁判交叉验证（GPT-5/Claude）？

---

## 附录：Editor Agent 与 Diagnosis Agent 的边界对照

| 维度 | Diagnosis Agent（症候 ID） | Editor Agent（观察维度） |
|------|---------------------------|------------------------|
| 情绪标签 | P003 | 不报告（表达层） |
| 句式重复 | P007 | 不报告（表达层） |
| 设定倾泻 | P004 | 不报告（表达层） |
| 视角越界 | P005 | 不报告（结构层局部） |
| 节奏停滞 | P006 | pacing_control（整体节奏观察） |
| 角色无驱动力 | P009 | character_agency（主动性观察） |
| 角色平面化 | P010 | character_depth（立体度观察） |
| 张力不足 | P012 | conflict_dynamics（冲突动态观察） |
| 情节巧合 | P016 | plot_mechanics（情节机制观察） |
| 结尾乏力 | P014 | narrative_turn（转折处理观察） |
| 情感失真 | P019 | 不报告（表达层局部） |
| 主题表达直白 | 无对应 ID | theme_expression |
| 流水账叙述 | 无对应 ID | pacing_control |
| 场景与情节脱节 | 无对应 ID | theme_expression |
| 对话流水账 | 无对应 ID | dialogue_dynamics（v2 新增） |
| 世界规则矛盾 | 无对应 ID | world_consistency（v2 新增） |

**边界规则**：
- 表达层问题（P003/P007/P008/P019）→ Diagnosis 独占，Editor 不报告
- 结构层局部问题（P005/P013）→ Diagnosis 独占
- 结构层整体问题（P006/P009/P010/P012/P014/P016）→ Diagnosis 报局部技术诊断，Editor 报整体观察（两者可共存，但 Editor 不重复 Diagnosis 的局部判断）
- 叙事层问题（无 ID）→ Editor 独占
