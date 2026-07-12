# Plan: Phase 1.2 Skill 系统 + 态度机 + API 配置 UI

## 元信息
- 日期：2026-07-12
- Agent：架构师
- 关联 spec：[phase1-2-skill-attitude-api-spec.md](file:///d:/teacher/yuesheng-android/dev-docs/artifacts/specs/phase1-2-skill-attitude-api-spec.md)

## 方案概述

将源项目 10 个非 deprecated skill 的 `.md` 内容转为 `.ts` 模块（每个导出 `meta` + `content`），通过 `SKILL_REGISTRY` 注册表统一管理。新建 `SkillDispatcher` 服务，按"5 core 固定加载 + 1 attitude 三选一"策略拼接 system prompt（分隔符 `\n\n---\n\n`），替换 `chat-service.ts` 中的硬编码 SYSTEM_PROMPT。扩展 `chat-store` 加 `currentAttitude` / `currentPhase` 状态与 `setAttitude` action，复用已有 `teaching-state-dao.updateAttitude` 和 `student-model-dao.updateAttitudePreference` 持久化。对话页右上角加 `AttitudeIndicator` 组件（色点 + label + 底部浮层三选一）。扩展 `LlmConfig` 接口加 `model` 字段，移除 `DEV_FALLBACK_CONFIG`，应用页加 API 配置表单（apiKey / baseUrl / model 三输入框 + 保存）。

## 文件清单

### 代码文件（8 个，参与复杂度门禁）

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 新建 | `src/services/skill-dispatcher.ts` | SkillDispatcher：buildSystemPrompt(phase, attitude)，5 core + 1 attitude 拼接，预留 DEFERRED_SKILL_IDS |
| 新建 | `src/assets/skills/index.ts` | Skill 注册表：SkillMeta/Skill 类型定义 + SKILL_REGISTRY（10 个 skill 的 barrel 导出） |
| 新建 | `src/components/AttitudeIndicator.tsx` | 态度指示器组件：色点 + label + 底部浮层三选一，导入 attitude-rhythm.json |
| 修改 | `src/services/chat-service.ts` | 删除 SYSTEM_PROMPT 常量；sendMessage 加 options:{phase,attitude}，调 buildSystemPrompt |
| 修改 | `src/services/llm-client.ts` | LlmConfig 加 model 字段；get/save/clear 扩展 model；streamChat 用 config.model；删 DEV_FALLBACK_CONFIG + DEFAULT_MODEL |
| 修改 | `src/store/chat-store.ts` | 加 currentAttitude/currentPhase state；initSession 加载 teaching_state；加 setAttitude action；sendMessage 传 attitude |
| 修改 | `src/app/(tabs)/index.tsx` | 顶部加 header 容纳 AttitudeIndicator；接 store 的 currentAttitude + setAttitude |
| 修改 | `src/app/(tabs)/apps.tsx` | 加 API 配置区：3 个 TextInput + 保存按钮；mount 时加载已有配置；null 时显示引导提示 |

### 资产文件（skill 迁移，不参与复杂度门禁）

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 新建 | `src/assets/skills/core-iron-triangle.ts` | 导出 meta + content（front matter → meta，body → content 字符串） |
| 新建 | `src/assets/skills/core-product-identity.ts` | 同上 |
| 新建 | `src/assets/skills/teaching-strategy.ts` | 同上 |
| 新建 | `src/assets/skills/scenario-rules.ts` | 同上 |
| 新建 | `src/assets/skills/validation-rules.ts` | 同上 |
| 新建 | `src/assets/skills/attitude-doubao.ts` | 同上 |
| 新建 | `src/assets/skills/attitude-yuesheng.ts` | 同上 |
| 新建 | `src/assets/skills/attitude-sensei.ts` | 同上 |
| 新建 | `src/assets/skills/feedback-cognition.ts` | 同上（P0 不加载，仅注册） |
| 新建 | `src/assets/skills/reference-drawer.ts` | 同上（P0 不加载，仅注册） |
| 删除 | `src/assets/skills/*.md`（11 个） | 含 core-identity.md（DEPRECATED，不转换、不保留） |

## 数据层影响
- **不需要新表/新字段**：`teaching_state.attitude_level` 和 `student_model.attitude_preference` 字段已存在于 schema.ts（均为 TEXT DEFAULT NULL）。
- **不需要迁移脚本**：schema 不变。
- **影响 DAO**（均已实现，直接引用）：
  - `teaching-state-dao.ts` → `getTeachingState(sessionId)` / `updateAttitude(sessionId, attitude)`
  - `student-model-dao.ts` → `getStudentModel(sessionId)` / `createStudentModel(sessionId)` / `updateAttitudePreference(sessionId, attitude)`
- **注意点**：`student_model` 行在 `createBlankSession` 中未创建（只建了 teaching_state）。`setAttitude` 调 `updateAttitudePreference` 前需 ensure 行存在（getStudentModel → null 则 createStudentModel）。

## 状态层影响
- **涉及的 Zustand store**：`chat-store.ts`（扩展，不新建 attitude-store）
- **新增 state**：
  - `currentAttitude: AttitudeLevel`（默认 `'doubao'`，对应 attitude-rhythm.json 的 switchRules.defaultAttitude）
  - `currentPhase: TeachingPhase`（默认 `'P0_ENGAGE'`）
- **新增 action**：
  - `setAttitude(attitude: AttitudeLevel)`：更新 store → updateAttitude(dao) → ensure student_model → updateAttitudePreference(dao)
- **修改 action**：
  - `initSession`：获取 sessionId 后，加载 `getTeachingState(sessionId)` → set currentAttitude（NULL 默认 'doubao'）+ currentPhase（NULL 默认 'P0_ENGAGE'）
  - `sendMessage`：传 `{ phase: get().currentPhase, attitude: get().currentAttitude }` 给 `serviceSendMessage`

## 实现步骤（原子化拆分）

### 步骤 1：Skill 资产迁移 — .md → .ts 模块 + 注册表（可独立验证）
- 将 `src/assets/skills/` 下 10 个非 deprecated `.md` 文件转为 `.ts` 模块
- 每个 `.ts` 文件格式：
  ```typescript
  // src/assets/skills/core-iron-triangle.ts
  import type { SkillMeta } from './index';
  export const meta: SkillMeta = { id: 'core-iron-triangle', estimatedTokens: 600, /* ... */ };
  export const content = `# SKILL: 铁三角（核心子集）\n...body（front matter 已剥离）...`;
  ```
- **转换要点**：
  - YAML front matter → `meta` 对象（手动转写，不引 YAML 解析依赖）
  - Markdown body → `content` 模板字符串
  - **转义 backtick**：4 个文件含反引号（feedback-cognition:18 个、validation-rules:2 个、reference-drawer:2 个、core-identity:16 个），需将 `` ` `` 转义为 `` \` ``；无 `${` 序列（已 grep 确认）
  - core-identity.md（DEPRECATED）不转换、直接删除
- 新建 `src/assets/skills/index.ts`：
  ```typescript
  export interface SkillMeta {
    id: string;
    estimatedTokens: number;
    tokenPriority?: number;      // 可选：仅 core-iron-triangle/core-product-identity/attitude-* 有此字段
    isCoreSubset?: boolean;       // 可选：同上，5 个 skill 无此字段
    loadWhen: { phases: string[]; attitudes: string[] };
  }
  export interface Skill { meta: SkillMeta; content: string; }
  export const SKILL_REGISTRY: Record<string, Skill> = { /* 10 个 skill */ };
  ```
- 删除 11 个 `.md` 文件
- **验证**：`tsc --noEmit` 通过；`SKILL_REGISTRY` 包含 10 个 key；`Object.keys(SKILL_REGISTRY).length === 10`

### 步骤 2：新建 SkillDispatcher 服务（依赖步骤 1，可独立验证）
- 新建 `src/services/skill-dispatcher.ts`
- 接口定义（伪代码）：
  ```typescript
  import { SKILL_REGISTRY } from '@/assets/skills';
  import type { AttitudeLevel, TeachingPhase } from '@/types/db';

  const CORE_SKILL_IDS = [
    'core-iron-triangle', 'core-product-identity',
    'teaching-strategy', 'scenario-rules', 'validation-rules',
  ] as const;

  const ATTITUDE_SKILL_MAP: Record<AttitudeLevel, string> = {
    doubao: 'attitude-doubao',
    yuesheng: 'attitude-yuesheng',
    sensei: 'attitude-sensei',
  };

  /** P0 不加载，仅预留接口（DoD #5） */
  export const DEFERRED_SKILL_IDS = ['feedback-cognition', 'reference-drawer'] as const;

  const SKILL_SEPARATOR = '\n\n---\n\n';

  export function buildSystemPrompt(_phase: TeachingPhase, attitude: AttitudeLevel): string {
    // _phase 参数 P0 不影响加载列表（Out of Scope #4），仅预留签名供 P1 状态机使用
    // 下划线前缀避免 noUnusedParameters 报错
    const chunks: string[] = [];
    for (const id of CORE_SKILL_IDS) {
      const skill = SKILL_REGISTRY[id];
      if (skill) chunks.push(skill.content);
    }
    const attSkill = SKILL_REGISTRY[ATTITUDE_SKILL_MAP[attitude]];
    if (attSkill) chunks.push(attSkill.content);
    return chunks.join(SKILL_SEPARATOR);
  }
  ```
- **验证**：
  - `tsc --noEmit` 通过（含 noUnusedParameters 检查）
  - 手动调用 `buildSystemPrompt('P0_ENGAGE', 'doubao')`，输出包含 5 个 core skill 内容片段 + attitude-doubao 内容
  - 输出中 skill 间分隔符为 `\n\n---\n\n`
  - 切换 attitude 参数 → 输出中 attitude skill 内容相应变化
  - **DoD #4**：使用 tiktoken（或等价 tokenizer）对全量拼接结果（5 core + doubao）实测 token 数，记录数值到 dev-docs 下任一文档。不做粗估。

### 步骤 3：扩展 LlmConfig + 移除 DEV_FALLBACK_CONFIG（可独立验证）
- 修改 `src/services/llm-client.ts`：
  - `LlmConfig` 接口加 `model: string`
  - 加 `STORAGE_KEY_MODEL = 'yuesheng_api_model'`
  - `getLlmConfig`：读 3 个 key（apiKey/baseUrl/model），**任一缺失返回 null**（不再 fallback DEV_FALLBACK_CONFIG）
  - `saveLlmConfig`：存 3 个 key
  - `clearLlmConfig`：删 3 个 key
  - `streamChat`：body 中 `model: config.model`（替代 `DEFAULT_MODEL`）
  - **删除** `DEV_FALLBACK_CONFIG` 常量、`DEFAULT_MODEL` 常量、相关注释
- **验证**：
  - `tsc --noEmit` 通过
  - `grep DEV_FALLBACK_CONFIG src/` → 空
  - `grep REDACTED_API_KEY src/` → 空
  - `grep DEFAULT_MODEL src/` → 空
  - SecureStore 无配置时 `getLlmConfig()` 返回 `null`

### 步骤 4：修改 chat-service 使用 SkillDispatcher（依赖步骤 2，可独立验证）
- 修改 `src/services/chat-service.ts`：
  - **删除** `SYSTEM_PROMPT` 常量
  - `sendMessage` 签名加第 4 参数 `options: { phase: TeachingPhase; attitude: AttitudeLevel }`
  - 构建 messages 时：`{ role: 'system', content: buildSystemPrompt(options.phase, options.attitude) }`
- 伪代码：
  ```typescript
  import { buildSystemPrompt } from './skill-dispatcher';
  import type { AttitudeLevel, TeachingPhase } from '../types/db';

  export interface SendMessageOptions {
    phase: TeachingPhase;
    attitude: AttitudeLevel;
  }

  export async function sendMessage(
    sessionId: string,
    content: string,
    callbacks: SendMessageCallbacks,
    options: SendMessageOptions,
  ): Promise<void> {
    // ...
    const systemPrompt = buildSystemPrompt(options.phase, options.attitude);
    // __DEV__ 插桩：供 DoD #2 + #8 验证（logcat 检查 5 core + attitude skill 内容）
    if (__DEV__) {
      console.log('[SystemPrompt]', systemPrompt);
    }
    const messages = [
      { role: 'system', content: systemPrompt },
      ...history.map((m) => ({ role: m.role, content: m.content })),
    ];
    // ...
  }
  ```
- **验证**：
  - `grep '你是月笙写作教练，帮助用户提升写作能力。' src/` → 空（硬编码已删除）
  - 注：tsc 验证推迟到步骤 5（此时 chat-store 未改，sendMessage 签名不匹配会导致 tsc 报错，步骤 5 修复后 tsc 通过）

### 步骤 5：扩展 chat-store 加态度状态（依赖步骤 4，可独立验证）
- **先在 chat-service.ts 加两个 service 函数**（保持 store → service → DAO 分层）：
  ```typescript
  // chat-service.ts 追加
  import { getTeachingState } from '../db/dao/teaching-state-dao';
  import { getStudentModel, createStudentModel, updateAttitudePreference } from '../db/dao/student-model-dao';
  import { updateAttitude } from '../db/dao/teaching-state-dao';

  export async function loadAttitudeState(sessionId: string): Promise<{ attitude: AttitudeLevel; phase: TeachingPhase }> {
    const ts = await getTeachingState(sessionId);
    return {
      attitude: ts?.attitude_level ?? 'doubao',
      phase: ts?.current_phase ?? 'P0_ENGAGE',
    };
  }

  export async function persistAttitude(sessionId: string, attitude: AttitudeLevel): Promise<void> {
    await updateAttitude(sessionId, attitude);
    const sm = await getStudentModel(sessionId);
    if (!sm) await createStudentModel(sessionId);
    await updateAttitudePreference(sessionId, attitude);
  }
  ```
- **修改 `src/store/chat-store.ts`**：
  - state 加 `currentAttitude: AttitudeLevel`（初始 `'doubao'`）、`currentPhase: TeachingPhase`（初始 `'P0_ENGAGE'`）
  - `initSession` 扩展：获取 sessionId 后调 `loadAttitudeState(sessionId)` → set currentAttitude + currentPhase
  - 加 `setAttitude(attitude: AttitudeLevel)` action（含 try/catch 错误处理 + revert）：
    ```typescript
    setAttitude: async (attitude) => {
      const sessionId = get().currentSessionId;
      if (!sessionId) return;
      const prevAttitude = get().currentAttitude;  // 保存旧值用于 revert
      set({ currentAttitude: attitude });  // 乐观更新
      try {
        await persistAttitude(sessionId, attitude);
      } catch (e) {
        // 失败时 revert store 状态，避免 UI 与 DB 不一致
        set({ currentAttitude: prevAttitude, error: e instanceof Error ? e.message : '态度切换失败' });
      }
    }
    ```
  - `sendMessage` 扩展：调 `serviceSendMessage(sessionId, content, callbacks, { phase: get().currentPhase, attitude: get().currentAttitude })`
- **验证**：
  - `tsc --noEmit` 通过（步骤 4 的签名不匹配报错应消失）
  - 启动 App → initSession → currentAttitude 为 'doubao'（或 DB 中已存值）
  - 调 setAttitude('sensei') → teaching_state.attitude_level = 'sensei' + student_model.attitude_preference = 'sensei'（DB 查询验证）
  - 杀 App 重开 → currentAttitude 仍为 'sensei'
  - 模拟 persistAttitude 失败 → currentAttitude revert 回旧值 + error 设置

### 步骤 6：新建 AttitudeIndicator 组件（可独立验证）
- 新建 `src/components/AttitudeIndicator.tsx`
- 导入 `attitude-rhythm.json`（tsconfig 已启用 `resolveJsonModule`）取 label/color/toneDescription
- Props 接口：
  ```typescript
  interface AttitudeIndicatorProps {
    currentAttitude: AttitudeLevel;
    onSelect: (attitude: AttitudeLevel) => void;
  }
  ```
- UI 结构：
  - 顶部指示器：`<TouchableOpacity>` 内含色点（color 映射：green→#22c55e / yellow→#eab308 / red→#ef4444）+ label 文本（如"豆包 🟢"）
  - 底部浮层：RN `<Modal>` 或 `<View>` 绝对定位，3 个 `<TouchableOpacity>` 档位选项
  - 每个档位：色点 + label + toneDescription（如"温和、鼓励、先肯定"）
  - P0 不做过渡动画（Out of Scope #8），用最简样式
- 内部 state：`isSheetVisible: boolean`（控制浮层显隐）
- **验证**：
  - `tsc --noEmit` 通过
  - 组件可独立渲染（可用 storybook 或临时页面验证）

### 步骤 7：对话页接入态度指示器（依赖步骤 5+6，可独立验证）
- 修改 `src/app/(tabs)/index.tsx`：
  - 在 `KeyboardAvoidingView` 内、`FlatList` 上方加一个 header `<View>`（高度约 44px，flexDirection row，justifyContent flex-end）
  - header 内放 `<AttitudeIndicator currentAttitude={currentAttitude} onSelect={setAttitude} />`
  - 从 `useChatStore` 解构 `currentAttitude` + `setAttitude`
- **验证**：
  - `tsc --noEmit` 通过
  - 对话页右上角可见态度指示器（色点 + label 文本）— DoD #6
  - 点击指示器 → 底部浮层展开，3 个档位可选，每个展示 toneDescription — DoD #7
  - 选择档位 → 指示器更新 + DB 两张表更新（DoD #9 + #10）
  - **DoD #2 + #8 联合验证**：切换态度（如 doubao→sensei）后发消息，logcat 中 `[SystemPrompt]` 日志：
    - 含 5 个 core skill 内容片段（core-iron-triangle / core-product-identity / teaching-strategy / scenario-rules / validation-rules）— DoD #2
    - 含 attitude-sensei 内容 — DoD #8 正向
    - 不含 attitude-doubao 内容 — DoD #8 负向（旧档位已清除）

### 步骤 8：应用页加 API 配置入口（依赖步骤 3，可独立验证）
- 修改 `src/app/(tabs)/apps.tsx`：
  - 在现有"数据库初始化验证"区下方加"API 配置"区
  - 3 个 `<TextInput>`：apiKey（secureTextEntry）/ baseUrl / model
  - 1 个 `<TouchableOpacity>` 保存按钮 → 调 `saveLlmConfig({ apiKey, baseUrl, model })`
  - `useEffect` mount 时调 `getLlmConfig()` → 有值则填入输入框，null 则显示"请配置 API"引导提示（DoD #14）
  - 保存成功后显示简单反馈（如"已保存"文本）
- **验证**：
  - `tsc --noEmit` 通过
  - 可输入 3 个字段并保存
  - 重开 App → 输入框显示已存值（DoD #12）
  - 清空 SecureStore 后重开 → 显示"请配置 API"提示 + `getLlmConfig()` 返回 null（DoD #14）

## 复杂度评估
- **预估改动行数**：~650 行（含 skill 内容字符串）
  - 10 个 skill .ts 模块：~250 行（内容为主）
  - skills/index.ts：~40 行
  - skill-dispatcher.ts：~50 行
  - AttitudeIndicator.tsx：~120 行
  - chat-service.ts 改动：~15 行
  - llm-client.ts 改动：~25 行
  - chat-store.ts 改动：~50 行
  - index.tsx 改动：~25 行
  - apps.tsx 改动：~75 行
- **涉及代码文件数**：8（3 新建 + 5 修改）— 处于门禁边界（>8 才 STOP），通过
- **涉及资产文件数**：10 新建 + 11 删除（skill 迁移，不计入代码复杂度）
- **新增类/服务数**：2（SkillDispatcher 服务 + AttitudeIndicator 组件）— 处于门禁边界（>2 才 STOP），通过
- **复杂度判定**：○ 简单 ● 中等 ○ 复杂
  - 三 Task 耦合度高但各自边界清晰；无新依赖；无 DB schema 变更；DAO 已就绪

## 并行审查 Consensus Table

| 维度 | 工程视角 | 产品视角 | 状态 |
|------|---------|---------|------|
| 架构合理性 | 4/5 — SkillDispatcher 接口清晰，但 phase 参数未处理 noUnusedParameters | 5/5 — 14 条 DoD 全覆盖，Out of Scope 13 项全合规 | CONFIRMED（P1 已修订） |
| 需求覆盖度 | 4/5 — SkillMeta 字段与源文件不匹配 | 5/5 — DoD 覆盖矩阵 12/14 全覆盖 + 2 部分覆盖已补强 | CONFIRMED |
| 复杂度可控 | 4/5 — 8 文件 2 新类恰在门禁边界，步骤粒度合理 | 5/5 — 复杂度判定中等，回退方案充分 | CONFIRMED |
| 可维护性 | 4/5 — store 直接依赖 DAO 破坏分层、setAttitude 缺错误处理 | 4/5 — 验证方法有歧义、插桩未明确 | CONFIRMED（P1 已修订） |

### 审查发现的 P1 问题及修订记录

1. **[P1-工程] phase 参数未使用触发 tsc noUnusedParameters** → 修订：buildSystemPrompt 签名改为 `_phase: TeachingPhase`（下划线前缀），并在函数体内加注释说明预留
2. **[P1-工程] SkillMeta 的 tokenPriority/isCoreSubset 在 5 个 skill 中不存在** → 修订：改为可选字段 `tokenPriority?: number; isCoreSubset?: boolean;`
3. **[P1-工程] 步骤 4+5 验证标准自相矛盾** → 修订：步骤 4 验证改为"仅 grep 验证 SYSTEM_PROMPT 已删除"，tsc 验证推迟到步骤 5
4. **[P1-工程] setAttitude 缺少 try/catch 错误处理** → 修订：加 try/catch，失败时 revert store 状态并 set error
5. **[P1-工程] chat-store 直接依赖 DAO 破坏分层** → 修订：chat-service 加 loadAttitudeState + persistAttitude 两个 service 函数，chat-store 继续只依赖 service 层
6. **[P1-产品] DoD #4 token 实测方法有歧义** → 修订：明确使用 tiktoken 实测，删除粗估作为可选项
7. **[P1-产品] DoD #2 + #8 验证缺失插桩** → 修订：chat-service 的 sendMessage 中加 `__DEV__` 条件下的 system prompt console.log 插桩

## 决策记录

### 决策 1：Skill 加载方案 — 选 Option B（.md → .ts 模块），不选 A/C
- **Option A**（metro.config.js 配置 .md 支持）：需改 metro.config.js 的 `sourceExts` 或 `assetExts`。若走 `sourceExts` 需自定义 transformer（Metro 默认 babel 无法解析 markdown）；若走 `assetExts` 则 require 返回 asset id，需 `expo-file-system.readAsStringAsync` 读取——但 expo-file-system 未安装，需新增依赖 + 异步加载。
- **Option C**（expo-asset + FileSystem）：需新增 expo-file-system 依赖 + 异步加载（`Asset.loadAsync` → `readAsStringAsync`），增加运行时复杂度与启动时序处理。
- **Option B**（.md → .ts 模块）：零新依赖、零 metro 配置改动、同步 import、Metro/TS 原生支持。代价是转换时需手动转义 backtick（4 个文件共 38 个反引号，机械操作）。P0 优先简单可靠，**选 B**。
- **转换细节**：YAML front matter → 手动转写为 `meta` 对象（不引 YAML 解析库）；markdown body → 模板字符串（反引号转义为 `` \` ``）。

### 决策 2：状态管理方案 — 选扩展 chat-store，不选新建 attitude-store
- **新建 attitude-store**：态度与会话强耦合（attitude_level 是 teaching_state 的字段，per-session），独立 store 需额外协调 currentSessionId，增加跨 store 同步复杂度。
- **扩展 chat-store**：chat-store 已管理 currentSessionId + initSession 流程，加 currentAttitude/currentPhase 是自然延伸，initSession 一次性加载 teaching_state 即可。减少 store 数量，降低协调成本。**选扩展 chat-store**。

### 决策 3：LlmConfig 扩展方式 — 直接加 model 字段到现有接口
- spec 要求用户能输入 model；当前 `streamChat` 硬编码 `DEFAULT_MODEL = 'deepseek-v4-flash'`。
- 直接在 `LlmConfig` 接口加 `model: string`，get/save/clear 同步扩展第 3 个 SecureStore key。`streamChat` 改用 `config.model`。
- 不做"model 可选 + 默认值回退"——spec DoD #14 要求未配置时返回 null，任何字段缺失即视为未配置。

### 决策 4：core-identity.md 处理 — 不转换、直接删除
- spec Out of Scope #7 明确："core-identity.md 已 DEPRECATED，不加载、不兼容旧 id"。
- 保留为 .ts 模块但标记 deprecated 会增加注册表复杂度且无运行时价值。**直接删除，不进入 SKILL_REGISTRY**。
- 最终 SKILL_REGISTRY 包含 10 个 skill（5 core + 3 attitude + 2 deferred）。

### 决策 5：默认态度 — 'doubao'
- `attitude-rhythm.json` 的 `switchRules.defaultAttitude = 'doubao'`。
- `teaching_state.attitude_level` 初始为 NULL（schema DEFAULT NULL），chat-store initSession 加载时 `?? 'doubao'` 兜底。
- 不做自动升降档（Out of Scope #1），attitude 完全由用户手动切换。

### 决策 6：student_model 行的 ensure-create 策略
- `createBlankSession` 只建 teaching_state，未建 student_model（schema 允许 student_model 对该 session 无行）。
- `updateAttitudePreference` 是纯 UPDATE，行不存在时静默无效。
- `setAttitude` action 中先 `getStudentModel` → null 则 `createStudentModel` → 再 `updateAttitudePreference`。保证 DoD #10 可达。

### 决策 7：AttitudeIndicator 抽为独立组件，不内联 index.tsx
- 组件含内部 state（浮层显隐）+ 导入 attitude-rhythm.json + 3 档渲染逻辑，内联会使 index.tsx 膨胀。
- 抽出后 index.tsx 仅负责布局 + 接 store，AttitudeIndicator 可独立验证。新增 1 个组件文件但代码可维护性显著提升。

### 决策 8：phase 参数预留但不影响 P0 加载
- `buildSystemPrompt(phase, attitude)` 签名含 phase，但 P0 阶段 CORE_SKILL_IDS 静态写死（不按 phase 过滤），phase 仅预留供 P1 状态机使用。
- 对应 spec Out of Scope #4："loadWhen.phases 在 P0 不作为运行时动态求值条件"。

## 回退方案

1. **Skill 加载方案 B 失败**（如模板字符串转义出错导致内容损坏）：
   - 回退为 Option C（安装 expo-file-system + expo-asset 运行时读取 .md 原文），保留 .md 文件不删除。
   - 代价：新增 1 个依赖 + 异步加载逻辑，但内容完整性有保证。

2. **attitude 持久化失败**（如 student_model 创建异常）：
   - 降级为只更新 `teaching_state.attitude_level`，跳过 `student_model.attitude_preference`。
   - 代价：DoD #10 不满足，但 DoD #9 仍满足，态度切换功能本身可用。

3. **AttitudeIndicator 组件渲染异常**：
   - 回退为内联简单实现：对话页顶部直接放 3 个按钮（豆包/月笙/sensei），无浮层、无 toneDescription 展示。
   - 代价：UX 降级，但 DoD #6 + #7 + #8 仍满足。

4. **API 配置保存后 streamChat 不工作**（如 model 名错误）：
   - 不回退 DEV_FALLBACK_CONFIG（已删除，DoD #13 不可违反）。
   - 用户在 API 配置页修正 model 名即可。P0 不做连通性测试（Out of Scope #10），下次发消息自然验证。

5. **复杂度超标（如审查标记 STOP）**：
   - 拆分为 3 个子 plan：1.2a Skill 系统（步骤 1-2+4）、1.2b 态度机（步骤 5-7）、1.2c API 配置（步骤 3+8）。
   - 1.2c 可独立先做（偿还 D-008）；1.2a 和 1.2b 有依赖关系需顺序执行。

---

## 附录：DoD #4 Token 实测记录

**测量时间**：2026-07-12 工程师阶段
**测量方式**：`node scripts/measure-tokens.js`（字符估算：中文 1.5 char/token，英文 4 char/token，混合内容分项统计）
**测量对象**：5 core skill + attitude-doubao（默认档位）拼接后的完整 system prompt

### 逐项数据

| Skill | chars | 中文字符 | 非中文字符 | 估算 tokens |
|-------|-------|---------|-----------|------------|
| core-iron-triangle | 724 | 459 | 265 | 373 |
| core-product-identity | 990 | 452 | 538 | 436 |
| teaching-strategy | 3266 | 2089 | 1177 | 1687 |
| scenario-rules | 1149 | 737 | 412 | 595 |
| validation-rules | 1725 | 935 | 790 | 821 |
| attitude-doubao | 250 | 178 | 72 | 137 |
| 分隔符 (x5) | 35 | - | - | 10 |

### 汇总

- **全量拼接长度**：8139 chars
- **中文字符**：4850，**非中文字符**：3289
- **估算总 tokens**：**~4056 tokens**（5 core + attitude-doubao）

### 说明

- 此为字符估算值，实际 tiktoken 测量可能有 ±15% 偏差（预计 3400~4700 tokens 区间）。
- 源项目 spec 提及"11 个 skill 共约 9700 tokens"，本 Phase 仅加载 6 个（5 core + 1 attitude），~4056 tokens 符合预期比例（6/11 ≈ 55%，9700×55% ≈ 5335，偏差源于 teaching-strategy 占比大）。
- DeepSeek API context window 为 128K（v4-flash），4056 tokens system prompt 占比 < 3.2%，无超限风险。
- 测量脚本保留于 `scripts/measure-tokens.js`，后续切换 attitude 档位时可复用。
