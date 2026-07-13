# 开发流程 Skill 索引

> 本目录存放项目开发过程使用的 skill，区别于 `src/assets/skills/` 中的运行时 skill。
> 运行时 skill 注入 LLM system prompt，影响教学行为；开发 skill 指导开发过程。

## Skill 分类

### 运行时 Skill（src/assets/skills/）
注入 LLM system prompt，影响教学行为。按 group 分组：

| Group | Skill | 加载时机 | 用途 |
|-------|-------|----------|------|
| core | core-iron-triangle | 全阶段 | 铁三角原则 |
| core | core-product-identity | P2+ | 产品身份与底线 |
| core | teaching-strategy | 全阶段 | 教学策略 |
| core | scenario-rules | 全阶段 | 场景规则 |
| core | validation-rules | 全阶段 | 输出验证 |
| attitude | attitude-doubao | 对应档位 | 豆包态度 |
| attitude | attitude-yuesheng | 对应档位 | 月笙态度 |
| attitude | attitude-sensei | 对应档位 | sensei态度 |
| diagnosis | syndrome-diagnosis | P1+ | 症候诊断 |
| diagnosis | feedback-cognition | P2+ | 反馈认知 |
| reference | reference-drawer | P2-P3 | 参考画师 |
| coaching | coaching-actions | P2-P3 | 教练行动 |
| advanced | advanced-phases | P3-P4 | 进阶阶段 |

### 开发流程 Skill（本目录）
指导开发过程，不注入 LLM。

| Skill | 来源 | 用途 |
|-------|------|------|
| gstack-agent-collaboration | dev-docs/workflows/agent-collaboration.md | 7-agent 协作规范 |
| r30-feedback-workflow | 用户定义 | 反馈处理7步流程 |
| decision-audit-trail | dev-docs/artifacts/decisions/ | 决策分级与审计 |

## 架构原则

1. **运行时 skill** 由 `SKILL_REGISTRY` 注册，`skill-dispatcher.ts` 按 group + phase + attitude 拼接 system prompt
2. **开发 skill** 以 markdown 文档形式存在于 `dev-docs/skills/`，供 AI agent 和开发者参考
3. 两类 skill 物理隔离、用途分离，互不干扰
4. 新增运行时 skill 需在 `src/assets/skills/` 新建 .ts 文件并注册到 index.ts
5. 新增开发 skill 需在 `dev-docs/skills/` 新建 .md 文件并更新本索引
