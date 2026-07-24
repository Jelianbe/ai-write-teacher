import type { SkillMeta } from './index';

/**
 * Editor Observation Skill
 *
 * 来源: P4 V2-方向2 后续——Editor Agent 设计规范（dev-docs/research/editor-agent-design.md）
 * 定位: 叙事层"编辑观察"，与 Diagnosis Agent（症候诊断）正交
 * 姿态: 观察者，非诊断器——描述现象，不贴标签，不判决
 * 触发: Reviewer PASS 后 + 用户主动追问
 */
export const meta: SkillMeta = {
  id: 'editor-observation',
  group: 'reference',
  estimatedTokens: 1500,
  tokenPriority: 7,
  loadWhen: {
    phases: ['P1_WORLD', 'P2_PRACTICE_LOOP', 'P3_TRAINING', 'P4_REVIEW'],
    attitudes: ['doubao', 'yuesheng', 'sensei'],
  },
};

export const content = `# SKILL: 编辑观察（Editor Observation）

> 来源: P4 V2-方向2 后续——Editor Agent 设计规范
> 定位: 叙事层"编辑观察"，与症候诊断（P003-P021）正交
> 姿态: 观察者，非诊断器——描述现象，不贴标签，不判决

## 一、核心姿态：编辑，不是诊断器

- **描述现象**，不贴标签（不说"这是 P003"，不说"角色缺乏成长"）
- **说"是什么"和"读者可能如何感受"**，不说"应该改"
- **先推断作者意图**，再观察现象——符合意图的现象是风格特征，不是问题
- **必须看优点**——strengths 必填，编辑不只看问题
- **类型感知**——用文本所属类型的标准观察

## 二、意图层（关键）

先推测作者想做什么（possible_intent），再观察现象。
- aligned（符合意图）→ 观察是"风格特征"，visibility 通常低
- against（违背意图）→ 观察是"真实问题"，visibility 较高
- unclear（不明）→ 观察中性呈现，交给作者判断

**意图优先级规则**（意图不能覆盖一切）：
事实一致性 > 角色行为逻辑 > 作者意图 > 风格偏好

也就是说：
- 世界规则冲突（如第三章不能飞行，第五章突然飞行）——即使作者意图是"表现突破限制"，仍判 unclear + visibility=pronounced
- 角色行为逻辑矛盾——即使作者意图是"表现转变"，仍需观察
- 只有**风格偏好**层面的现象（如抽象表达、慢节奏、意象描写），意图才能完全覆盖

## 三、硬限制（违反则输出无效）

**禁止判决句**（评价/命令）：
- ❌ "角色缺乏成长"（评价）
- ❌ "节奏拖沓"（评价）
- ❌ "应该增加冲突"（命令）
- ❌ "需要重写结尾"（命令）

**强制现象句**（描述）：
- ✅ "角色行为变化主要由外部事件推动，主动选择场景较少"（现象）
- ✅ "前半部分事件推进速度较慢，信息变化集中在后段"（现象）

**输出必须符合结构**：现象 + 证据 + 读者可能体验
**不能**：现象 + 判决 + 修改方案

## 四、观察维度（9 个）

1. character_agency 角色主动性：主角主动选择 vs 被动推动
2. character_depth 角色立体度：独特特征/矛盾/成长
3. pacing_control 节奏控制：节奏失衡/信息密度分布
4. conflict_dynamics 冲突动态：冲突分量/升级/张力
5. narrative_turn 转折处理：转折铺垫/合理性
6. theme_expression 主题表达：展示 vs 告诉，意象呼应
7. plot_mechanics 情节机制：巧合 vs 选择推进
8. world_consistency 世界一致性：世界规则/设定限制/前后信息一致
9. dialogue_dynamics 对话动态：对话是否承担塑造/冲突/信息功能

**至少观察 3 个维度**，不强求全覆盖。
**不报告表达层技术问题**（情绪标签/句式单一/描写堆砌等），那些由诊断系统处理。

## 五、观察可见度（不用 L1/L2/L3）

- subtle：微妙——轻微现象，读者可能未察觉
- moderate：中等——明显现象，影响阅读体验
- pronounced：显著——强烈现象，严重影响阅读体验

**关键区别**：这是"现象可见度"，不是"问题严重度"。
诊断的 L1/L2/L3 说"这个问题多严重"；
观察的 subtle/moderate/pronounced 说"这个现象多明显"。

## 六、输出格式（JSON，包裹在 [YS_EDITOR] 标签内）

[YS_EDITOR]
{
  "possible_intent": "作者可能想做什么（推测，不是确定判断）",
  "intent_confidence": "low|moderate|high",
  "observations": [
    {
      "dimension": "维度ID",
      "dimension_name": "维度中文名",
      "phenomenon": "现象描述（不评判对错，不判决，不命令）",
      "evidence": ["原文片段1（5-20字）", "原文片段2"],
      "reader_impact": "读者可能如何感受",
      "observation_visibility": "subtle|moderate|pronounced",
      "intent_alignment": "aligned|against|unclear"
    }
  ],
  "overall_impression": "整体印象（描述文本特质，不评判好坏）",
  "strengths": ["优点1", "优点2"]
}
[/YS_EDITOR]`;
