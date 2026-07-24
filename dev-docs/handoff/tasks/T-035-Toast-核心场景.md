# T-035 禁用 Alert.alert 做提示（核心场景）— 执行交接文档

## 任务来源
- 整改清单 §P3：`T-035 禁用 Alert.alert 做提示`
- 任务原文：用 Toast 组件替代 Alert.alert，至少在锁定工具点击、设置保存反馈等场景

## 决策来源
- 主对话 2026-07-21 决策：本轮只做核心场景（约 12 处），其余 28 处下一轮
- T-036 已删除锁定工具，原计划"锁定工具点击"场景已不存在
- 不引入第三方 Toast 库（项目宪法规定纯前端本地 App），自研轻量 Toast + Zustand store
- 保留 Alert.alert 用于确认对话框（删除/清空/草稿恢复等需要用户明确选择的场景）

## 改动方案

### 步骤 1：新建 Toast store（Zustand）
- 新文件：`src/store/toast-store.ts`
- 设计：
  ```typescript
  import { create } from 'zustand';
  
  export type ToastType = 'success' | 'error' | 'info' | 'warning';
  
  export interface ToastItem {
    id: number;
    message: string;
    type: ToastType;
    duration: number;
  }
  
  interface ToastState {
    toasts: ToastItem[];
    show: (message: string, type?: ToastType, duration?: number) => void;
    dismiss: (id: number) => void;
  }
  
  let toastIdCounter = 0;
  
  export const useToastStore = create<ToastState>((set) => ({
    toasts: [],
    show: (message, type = 'info', duration = 2000) => {
      const id = ++toastIdCounter;
      set((state) => ({ toasts: [...state.toasts, { id, message, type, duration }] }));
      setTimeout(() => {
        set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
      }, duration);
    },
    dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
  }));
  
  // 便捷调用函数（非 hook，可在任意位置调用）
  export function showToast(message: string, type?: ToastType, duration?: number) {
    useToastStore.getState().show(message, type, duration);
  }
  ```

### 步骤 2：新建 Toast 组件
- 新文件：`src/components/shared/Toast.tsx`
- 设计：
  - `ToastContainer` 组件：订阅 useToastStore，渲染所有 toasts
  - 单个 Toast：顶部下拉/淡入淡出动画（用 Animated）
  - 样式按 type 分色：success（绿色）/ error（红色）/ info（品牌色）/ warning（橙色）
  - 位置：屏幕顶部（避免遮挡键盘），状态栏下方
  - 多条 toast 垂直堆叠，最多显示 3 条（多余的丢弃）
  - 点击 toast 可提前关闭
- 依赖：react-native 内置 Animated / useEffect / useWindowDimensions
- 不引入新依赖

```typescript
import { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated, Easing } from 'react-native';
import { useToastStore, type ToastItem } from '@/store/toast-store';
import { colors, spacing, radius, typography } from '@/config/theme';

const MAX_VISIBLE = 3;

export function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  const visible = toasts.slice(0, MAX_VISIBLE);
  return (
    <View style={styles.container} pointerEvents="box-none">
      {visible.map((t) => <ToastItem key={t.id} toast={t} />)}
    </View>
  );
}

function ToastItem({ toast }: { toast: ToastItem }) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 200,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);
  const dismiss = useToastStore.getState().dismiss;
  return (
    <Animated.View style={[styles.toast, styles[toast.type], { opacity: fadeAnim }]}>
      <Text style={styles.message}>{toast.message}</Text>
      <TouchableOpacity onPress={() => dismiss(toast.id)}>
        <Text style={styles.closeBtn}>×</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}
```

### 步骤 3：挂载 ToastContainer 到根 layout
- 文件：`src/app/_layout.tsx`
- 在根 View 末尾添加 `<ToastContainer />`
- 需要 import：`import { ToastContainer } from '@/components/shared/Toast';`
- 位置：在所有页面内容之上，但 pointerEvents="box-none" 不阻挡交互

### 步骤 4：改造核心场景（12 处 Alert.alert → showToast）

#### 4.1 settings.tsx（5 处，保留 97/122 确认对话框）
| 行号 | 当前 | 改为 |
|---|---|---|
| 53 | `Alert.alert('提示', '请填写完整的 API 配置')` | `showToast('请填写完整的 API 配置', 'warning')` |
| 63 | `Alert.alert('成功', 'API 配置已保存')` | `showToast('API 配置已保存', 'success')` |
| 65 | `Alert.alert('失败', e.message)` | `showToast(e.message, 'error')` |
| 113 | `Alert.alert('失败', e.message)`（清空配置失败）| `showToast(e.message, 'error')` |
| 134 | `Alert.alert('完成', '缓存已清除')` | `showToast('缓存已清除', 'success')` |
| 136 | `Alert.alert('失败', e.message)`（清除缓存失败）| `showToast(e.message, 'error')` |

保留：
- 第 97 行清空配置确认（Alert.alert 带 [取消, 清空] 按钮）
- 第 122 行清除缓存确认（Alert.alert 带 [取消, 清除] 按钮）
- 第 145 行反馈邮箱展示（Alert.alert 带 [知道了] 按钮，多行信息展示）

#### 4.2 project-settings.tsx（2 处，保留 90 删除确认）
| 行号 | 当前 | 改为 |
|---|---|---|
| 81 | `Alert.alert('成功', '设置已保存', [{ text: '确定', onPress: () => router.back() }])` | `showToast('设置已保存', 'success'); setTimeout(() => router.back(), 800);` |
| 85 | `Alert.alert('保存失败', e.message)` | `showToast(e.message, 'error')` |

注意：第 81 行原来用 Alert 的 onPress 回调返回，改 Toast 后用 setTimeout(800ms) 让用户看到 Toast 再返回。

保留：
- 第 90 行删除项目确认（Alert.alert 带 [取消, 删除] 按钮）
- 第 65 行表单校验"请输入作品名称"（可改 Toast，但本轮范围外）
- 第 105 行删除失败（可改 Toast，但本轮范围外）

#### 4.3 ProgressReport.tsx（2 处复制反馈）
| 行号 | 当前 | 改为 |
|---|---|---|
| 41 | `Alert.alert('已复制', REPORT_TEXT.copySuccess)` | `showToast(REPORT_TEXT.copySuccess, 'success')` |
| 43 | `Alert.alert('复制失败', REPORT_TEXT.copyFailed)` | `showToast(REPORT_TEXT.copyFailed, 'error')` |

#### 4.4 apps.tsx（1 处敬请期待）
| 行号 | 当前 | 改为 |
|---|---|---|
| 58 | `Alert.alert(GROWTH_TAB_TEXT.comingSoonTitle, GROWTH_TAB_TEXT.comingSoonMessage)` | `showToast(GROWTH_TAB_TEXT.comingSoonMessage, 'info')` |

#### 4.5 bookshelf.tsx（1 处搜索 WIP）
| 行号 | 当前 | 改为 |
|---|---|---|
| 172 | `Alert.alert('搜索功能即将上线', '搜索功能即将上线')` | `showToast('搜索功能即将上线', 'info')` |

#### 4.6 MoreMenuSheet.tsx（1 处 WIP 提示）
| 行号 | 当前 | 改为 |
|---|---|---|
| 44 | `Alert.alert('提示', msg)`（handleWip 函数）| `showToast(msg, 'info')` |

### 步骤 5：测试更新
- 检查 `src/app/__tests__/` 下是否有依赖 Alert.alert 的测试断言
- 如有，调整为 mock showToast 或验证 Toast 渲染
- 新增 Toast 组件单元测试（可选，如时间紧可不做）：
  - `src/components/shared/__tests__/Toast.test.tsx`
  - 测试 ToastContainer 渲染、show/dismiss、最多 3 条

### 步骤 6：四闸验证 + commit
- 跑 tsc / ESLint / Jest / 文档同步
- commit message：
  ```
  T-035: 禁用 Alert.alert 做提示（核心场景）

  任务ID: T-035
  决策来源: dev-docs/handoff/tasks/T-035-Toast-核心场景.md

  变更摘要:
  - 新建 Toast store（Zustand）+ Toast 组件，不引入第三方依赖
  - 挂载 ToastContainer 到根 layout
  - 改造 12 处核心场景 Alert.alert → showToast
  - 保留 9 处确认对话框 Alert.alert

  四闸验证结果:
  - tsc: 0 errors
  - ESLint: 0 problems
  - Jest: N suites / N tests
  - 文档同步: 系统锐评与整改清单.md T-035 已标注 ✅
  ```

## 文件清单

### 新建（2 个）
- `src/store/toast-store.ts` — Toast Zustand store + showToast 便捷函数
- `src/components/shared/Toast.tsx` — ToastContainer + ToastItem 组件

### 修改（7 个）
- `src/app/_layout.tsx` — 挂载 ToastContainer
- `src/app/settings.tsx` — 5 处 Alert.alert → showToast
- `src/app/project-settings.tsx` — 2 处 Alert.alert → showToast（81 行带 setTimeout）
- `src/components/profile/ProgressReport.tsx` — 2 处复制反馈 Alert.alert → showToast
- `src/app/(tabs)/apps.tsx` — 1 处敬请期待 Alert.alert → showToast
- `src/app/(tabs)/bookshelf.tsx` — 1 处搜索 WIP Alert.alert → showToast
- `src/components/modals/MoreMenuSheet.tsx` — 1 处 WIP 提示 Alert.alert → showToast

### 可能修改（视测试断言而定）
- `src/app/__tests__/*.test.tsx` — 如有 Alert.alert 断言需调整

### 整改清单标注
- `系统锐评与整改清单.md` 第 600-602 行 T-035 状态从 `[ ]` 改为 `[x]`，补 commit hash，注明"核心场景已完成，剩余 28 处下一轮"

## 验收标准（功能验收）

1. ✅ `src/store/toast-store.ts` 存在，导出 `useToastStore` 和 `showToast`
2. ✅ `src/components/shared/Toast.tsx` 存在，导出 `ToastContainer`
3. ✅ `src/app/_layout.tsx` 挂载 `<ToastContainer />`
4. ✅ settings.tsx 5 处 Alert.alert 改为 showToast（保留 97/122/145 确认/信息对话框）
5. ✅ project-settings.tsx 2 处 Alert.alert 改为 showToast（81 行带 setTimeout 800ms 后 router.back()）
6. ✅ ProgressReport.tsx 2 处复制反馈改为 showToast
7. ✅ apps.tsx 1 处敬请期待改为 showToast
8. ✅ bookshelf.tsx 1 处搜索 WIP 改为 showToast
9. ✅ MoreMenuSheet.tsx 1 处 WIP 提示改为 showToast
10. ✅ 四闸全绿（tsc 0 / ESLint 0 / Jest 全绿 / 文档同步）
11. ✅ 整改清单 T-035 标注 ✅ 已完成 + commit hash + 注明"核心场景已完成"
12. ✅ commit message 含任务 ID `T-035`

## 约束条件（禁止行为）

- ❌ 禁止引入新的第三方依赖（不装 react-native-toast-message 等）
- ❌ 禁止修改 `src/db/**`、`src/services/**`、`src/config/theme.ts`
- ❌ 禁止修改 `src/components/shared/Icon.tsx`、`EmptyState.tsx`（T-030 刚做完）
- ❌ 禁止修改 `src/components/chat/ChatHeader.tsx`（T-032 刚做完）
- ❌ 禁止修改 `src/components/shared/Breadcrumb.tsx`、`PageHeader.tsx`（T-033 刚做完）
- ❌ 禁止删除 9 处确认对话框 Alert.alert（settings.tsx 97/122、project-settings.tsx 90、chapter-editor.tsx 129、materials.tsx 75、FileSection.tsx 49、FileViewerModal.tsx 49/73）
- ❌ 禁止改造非核心场景的 Alert.alert（约 28 处下一轮，不在本任务范围）
- ❌ 禁止"顺手优化"非本任务范围的代码
- ❌ 禁止用 setTimeout 替代 Alert.alert 的 onPress 回调（除 project-settings.tsx 第 81 行明确允许外）

## 风险提示

1. **Toast 挂载位置**：必须挂在根 layout（`src/app/_layout.tsx`），不能挂在单个页面里，否则页面切换后 Toast 消失。读 _layout.tsx 确认根 View 结构
2. **Toast 与 Modal 层级**：Toast 可能被 Modal 遮挡。如发现此问题，本任务不处理（属于 Toast 组件局限性），在完成报告中记录
3. **project-settings.tsx 第 81 行时机**：原 Alert 的 onPress 回调在用户点击"确定"后返回，改 Toast 后用 setTimeout(800ms) 让用户看到 Toast 再返回。800ms 是经验值，不要太短（看不到）也不要太长（用户等待）
4. **Toast store 全局性**：showToast 是非 hook 函数，可在任意位置调用（包括非组件代码）。但本任务只在组件内调用
5. **测试断言风险**：如测试用 `jest.spyOn(Alert, 'alert')` 验证调用，改 showToast 后会失败。需调整 spy 目标为 `showToast`
6. **保守策略**：如不确定某处 Alert.alert 是否属"核心场景"，保留现状并在完成报告中记录疑点
7. **Toast 视觉设计**：顶部下拉/淡入淡出，按 type 分色。如时间紧可简化为纯淡入淡出（不下拉），但 type 分色必须做（用户需区分成功/失败/信息）
8. **多 toast 堆叠**：最多显示 3 条，多余的丢弃（避免无限堆叠）。toastIdCounter 持续递增不重置

## 工作流约定

1. 读取本交接文档后用 TodoWrite 拆分 6 步
2. 按步骤 1-6 顺序执行
3. 严格遵守"约束条件"中的禁止行为列表
4. 发现方案问题立即停止并报告
5. 跑四闸验证
6. commit 使用精确文件添加（不要 `git add -A`）
7. commit message 必须包含任务 ID `T-035`
8. 生成完成报告回复主对话，包含：
   - commit hash
   - 变更文件清单（含 +/- 行数）
   - 四闸结果（具体数字）
   - 12 项功能验收逐项 ✅/❌
   - 偏离方案记录（无 / 描述 + 理由）
   - 自验证补充说明（特别说明 Toast 组件设计、挂载位置、保留的 Alert.alert 清单）

## 完成标准

- 6 步全部完成
- 12 项功能验收全部 ✅
- 四闸全绿
- commit message 含 T-035
- 完成报告回复主对话
