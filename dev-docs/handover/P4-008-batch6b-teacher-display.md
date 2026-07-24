# P4-008 批 6b：Teacher Suggestion 展示层接入

> 类型：中等任务（新建 2 文件 + 修改 2 文件，纯前端展示层）
> 机制：双对话执行
> 前置：P4-008 批 6a 已完成（teacher_suggestion 表 + DAO + 写入）

## 一、任务背景

批 6a 已实现 teacher_suggestion 持久化层（表 + DAO + 写入）。批 6b 做**最小接入展示层**：读取 active teacher_suggestions 并在 TaskPanel 展示，用户可手动"跳过"（resolve）。

**不做**：不驱动训练执行（用户看到建议后手动决定是否练习，不自动启动 practice 流程）、不改 subphase 状态机、不改 practice-store。

## 二、批 6b 文件清单

### 新建（2 文件）
1. `src/store/teacher-suggestion-store.ts` — zustand store（active suggestions 列表 + load/resolve）
2. `src/store/__tests__/teacher-suggestion-store.test.ts` — store 测试

### 修改（2 文件）
3. `src/components/chat/TaskPanel.tsx` — 新增"教学建议"区域（展示 active suggestions + 跳过按钮）
4. `src/app/chat.tsx` — useEffect 加载 active suggestions + onComplete 后刷新

**不修改**：teacher-suggestion-dao.ts / chat-service.ts / schema.ts / migrations.ts / teacher-* / reviewer-* / editor-* / diagnosis-* / practice-store.ts

## 三、执行步骤

### 步骤 1：只读审计
- `src/store/practice-store.ts`（zustand store 模式参考）
- `src/db/dao/teacher-suggestion-dao.ts`（getActiveSuggestions / resolveSuggestion 函数签名）
- `src/components/chat/TaskPanel.tsx`（现有 UI 结构，active problems 展示模式）
- `src/app/chat.tsx` 行 141-180（useEffect 模式）+ 行 380-425（TaskPanel 接入点）
- `src/types/db.ts`（TeacherSuggestion 类型）
- `src/config/theme.ts`（颜色/间距/字体导出，UI 用）

### 步骤 2：新建 src/store/teacher-suggestion-store.ts

参考 practice-store.ts 模式（zustand create）：

```typescript
import { create } from 'zustand';
import type { TeacherSuggestion } from '../types/db';
import { getActiveSuggestions, resolveSuggestion } from '../db/dao/teacher-suggestion-dao';

interface TeacherSuggestionState {
  activeSuggestions: TeacherSuggestion[];
  isLoading: boolean;
}

interface TeacherSuggestionActions {
  loadSuggestions: (sessionId: string) => Promise<void>;
  skipSuggestion: (suggestionId: string) => Promise<void>;
  clearSuggestions: () => void;
}

export const useTeacherSuggestionStore = create<TeacherSuggestionState & TeacherSuggestionActions>((set) => ({
  activeSuggestions: [],
  isLoading: false,

  loadSuggestions: async (sessionId: string) => {
    set({ isLoading: true });
    try {
      const suggestions = await getActiveSuggestions(sessionId);
      set({ activeSuggestions: suggestions, isLoading: false });
    } catch (e) {
      set({ isLoading: false });
      // 降级：加载失败不 crash，保持空列表
    }
  },

  skipSuggestion: async (suggestionId: string) => {
    try {
      await resolveSuggestion(suggestionId);
      set((state) => ({
        activeSuggestions: state.activeSuggestions.filter((s) => s.id !== suggestionId),
      }));
    } catch (e) {
      // 降级：resolve 失败不影响 UI
    }
  },

  clearSuggestions: () => {
    set({ activeSuggestions: [] });
  },
}));
```

### 步骤 3：新建 src/store/__tests__/teacher-suggestion-store.test.ts

mock teacher-suggestion-dao，覆盖：
1. loadSuggestions 成功后 activeSuggestions 更新
2. loadSuggestions 失败降级（不 crash，保持空列表）
3. skipSuggestion 后 activeSuggestions 过滤掉该条
4. skipSuggestion 失败降级
5. clearSuggestions 清空列表
6. isLoading 状态切换

### 步骤 4：修改 src/components/chat/TaskPanel.tsx

在现有 active problems 列表下方，新增"教学建议"区域。

**新增 props**：
```typescript
interface TaskPanelProps {
  problems: ActiveProblemView[];
  onMarkComplete?: (problemId: string) => void;
  // 新增：
  teacherSuggestions?: TeacherSuggestion[];
  onSkipSuggestion?: (suggestionId: string) => void;
}
```

**UI 结构**（在 problems 列表后）：
```
[现有 active problems 列表]
─── 分隔线 ───
📚 教学建议（N）
  [建议卡片 1]
    task_description
    [难度标签] [任务类型标签]
    [跳过] 按钮
  [建议卡片 2]
    ...
```

**建议卡片样式**：
- task_description 显示为主要文字
- difficulty 用标签（easy=绿/medium=黄/hard=红）
- task_type 用文字标签（重写/分析/对比/生成）
- "跳过"按钮调用 onSkipSuggestion

**空状态**：如果 teacherSuggestions 为空或 undefined，不显示"教学建议"区域。

### 步骤 5：修改 src/app/chat.tsx

1. import useTeacherSuggestionStore
2. 在 sessionId 变化的 useEffect 中调用 loadSuggestions
3. 在 sendMessage 的 onComplete 后调用 loadSuggestions（刷新列表）
4. 将 activeSuggestions 和 skipSuggestion 传入 TaskPanel

```typescript
import { useTeacherSuggestionStore } from '@/store/teacher-suggestion-store';

// 在组件内：
const { activeSuggestions: teacherSuggestions, loadSuggestions: loadTeacherSuggestions, skipSuggestion: skipTeacherSuggestion } = useTeacherSuggestionStore();

// sessionId 变化时加载（在现有 useEffect 中加一行）
useEffect(() => {
  if (sessionId) {
    loadTeacherSuggestions(sessionId);
  }
}, [sessionId, loadTeacherSuggestions]);

// sendMessage onComplete 后刷新（在现有 onComplete 回调后加）
// onComplete 后调用 loadTeacherSuggestions(sessionId)

// TaskPanel 传入 props
<TaskPanel
  problems={activeProblems}
  onMarkComplete={handleMarkComplete}
  teacherSuggestions={teacherSuggestions}
  onSkipSuggestion={skipTeacherSuggestion}
/>
```

### 步骤 6：四闸验证
1. `npx.cmd tsc --noEmit` — 0 errors
2. `npx.cmd eslint src/store/teacher-suggestion-store.ts src/store/__tests__/teacher-suggestion-store.test.ts src/components/chat/TaskPanel.tsx src/app/chat.tsx` — 0 problems
3. `npx.cmd jest src/store/__tests__/teacher-suggestion-store.test.ts --silent` — 全通过
4. `npx.cmd jest --silent` — 全量全通过（零回归）

### 步骤 7：生成完成报告

## 四、验收标准

- [ ] tsc 0 errors
- [ ] ESLint 0 problems
- [ ] Jest 全通过（含新增 store 测试）
- [ ] 现有 1499 测试零回归
- [ ] teacher-suggestion-store 导出 loadSuggestions/skipSuggestion/clearSuggestions
- [ ] loadSuggestions 失败降级（不 crash）
- [ ] skipSuggestion 后 activeSuggestions 过滤
- [ ] TaskPanel 新增"教学建议"区域（teacherSuggestions 为空时不显示）
- [ ] TaskPanel 建议卡片含 task_description/difficulty 标签/task_type 标签/跳过按钮
- [ ] chat.tsx 在 sessionId 变化时加载 suggestions
- [ ] chat.tsx 在 onComplete 后刷新 suggestions
- [ ] 不修改 teacher-suggestion-dao.ts / chat-service.ts / practice-store.ts / subphase 状态机

## 五、关键约束

1. **不驱动训练执行**（只展示，用户手动决定）
2. **不改 practice-store / subphase 状态机**
3. **降级**：store 加载/resolve 失败不 crash
4. **不修改 DAO / chat-service / schema**
5. **代码注释用中文**
6. **用 npx.cmd**
7. **UI 遵循现有 TaskPanel 样式**（使用 useThemeColors / spacing / radius / typography）
