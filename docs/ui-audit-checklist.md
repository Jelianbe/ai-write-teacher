# UI 展示逻辑与交互逻辑人工审查清单

## 使用说明

本清单用于每个 sprint 结束前，由开发者对当次变更涉及的页面和组件进行逐项自检。配合自动化工具（eslint-plugin-boundaries + RNTL + Maestro）使用，自动化覆盖"是否出现"问题，人工覆盖"对不对"问题。

**执行时机**：sprint 最后一天或 PR 合并前。
**预计耗时**：单个页面约 5 分钟，全量 9 页面约 30 分钟。
**审查人**：当次变更的开发者 + 可选 peer reviewer。

对每条检查项，标记状态：
- PASS：确认无误
- FAIL：发现问题（附 issue 链接或修复记录）
- N/A：不适用于本次变更

---

## 一、布局与可见性（8 条）

### 1.1 条件渲染正确性

| # | 检查项 | 状态 |
|---|--------|------|
| 1 | 所有条件渲染（&& / ternary / if-return）在 true/false 两种状态下 UI 均正确 | |
| 2 | Modal/Overlay 在 visible=false 时不占用屏幕空间 | |
| 3 | visible=true 时 Modal 能正确覆盖底层内容，且遮罩层不透出下方交互 | |
| 4 | 数据加载中的 loading 状态与空数据 empty 状态不会同时出现 | |
| 5 | 条件渲染的优先级正确（如 progress-detail 的顺序：!sessionId → loading → showReport → main） | |

### 1.2 组件边界

| # | 检查项 | 状态 |
|---|--------|------|
| 6 | 没有跨领域组件引用（如 chat 组件引用 diagnosis 组件），可通过 `npx tsx scripts/audit/component-deps.ts` 自动检查 | |
| 7 | 新增 Modal 由 pages 层直接引用，没有被其他组件嵌套引用 | |
| 8 | 新增 shared 组件不依赖业务领域（chat/diagnosis/profile）的任何模块 | |

---

## 二、交互逻辑验证（7 条）

### 2.1 事件回调

| # | 检查项 | 状态 |
|---|--------|------|
| 9 | 所有 onPress / onChangeText / onSubmit 在组件卸载后不会触发（检查 useEffect return cleanup） | |
| 10 | 异步操作（API 调用、DB 操作）有错误处理，且错误状态能正确回传 UI | |
| 11 | debounce 函数在组件卸载时正确取消（如 chapter-editor 的 saveTimer） | |
| 12 | 关闭 Modal/Overlay 后，内部状态正确重置（如 FileUploadModal 的 uploading/progress/error） | |

### 2.2 表单验证

| # | 检查项 | 状态 |
|---|--------|------|
| 13 | 所有输入框有非空校验，纯空格视为无效 | |
| 14 | 输入长度限制在 UI 上有明确反馈（如字数统计、超限警告） | |
| 15 | 提交按钮在表单校验未通过时正确禁用或提示 | |

---

## 三、状态管理（3 条）

| # | 检查项 | 状态 |
|---|--------|------|
| 16 | Modal 的 visible 状态通过受控属性传递，不依赖组件内部自行管理可见性 | |
| 17 | Zustand store 的布尔标志在 Modal 关闭时正确重置，不会残留为 true | |
| 18 | 页面级 state（如 loading/manuscripts/progress）在组件首次挂载时有合理的初始值 | |

---

## 四、可访问性与 UX（2 条）

| # | 检查项 | 状态 |
|---|--------|------|
| 19 | 关键操作按钮有足够的触摸面积（iOS 推荐 44x44pt，当前项目最小 32x32） | |
| 20 | 错误/警告信息使用颜色+文字双重表示（不只靠颜色传达含义），如离线 bar 同时有图标和文字 | |

---

## 执行记录模板

```markdown
### Sprint [N] UI 审查 — [YYYY-MM-DD]

**审查人**：[name]
**变更范围**：[page/component names]

| 检查项 | 状态 | 备注 |
|--------|------|------|
| 1      |      |      |
| 2      |      |      |
| ...    |      |      |

**总结**：
- PASS：[N] / 20
- FAIL：[N] / 20（附带 issue 链接）
- N/A：[N] / 20

**后续动作**：
- [ ] 修复 FAIL 项目（issue #[number]）
- [ ] 补充缺失的自动化测试
```

---

## 与自动化工具的配合

| 层级 | 工具 | 覆盖范围 | 执行频率 |
|------|------|----------|----------|
| L1 静态边界 | `npx eslint src/ --ext .ts,.tsx` + `npx tsx scripts/audit/component-deps.ts` | 组件边界违规、死代码 | 每次 PR |
| L2 组件测试 | `npx jest` | 条件渲染分支、交互回调 | 每次 PR |
| L3 E2E 冒烟 | `maestro test maestro/` | 关键用户路径 UI 可见性 | 每日/每次发布 |
| L4 人工审查 | 本清单 | UX 细节、代码逻辑合理性 | 每 sprint |

---

## 审查清单版本

v1.0 — 2026-07-16 — 初始版本，基于 Phase C 落地结果创建
