# 月笙写作教练 — Wave 7 任务序列（工程卫生与发布就绪）

> 📅 编制日期：2026-07-19
> 📌 基线提交：`61b4936 refactor(wave6-followup): commitDiagnosisWithHistory 用事务包裹 4 个写入点`
> 📊 当前基线：tsc 0 错误 ｜ ESLint 0 错误 ｜ 56 套件 / 1297 测试全过
> 📐 输入依据：后续任务序列-V1.md 已完成 Wave 0-5、AGENTS.md 宪法、架构实施真源文档

---

## 0. 起点：为何需要 Wave 7

### 0.1 Wave 0-5 与 Wave 6 状态确认

| Wave | 任务范围 | 状态 |
|------|----------|------|
| Wave 0 | CI 红→绿 + P0 架构整改（T-00/01/02/03/04） | ✅ 已完成 |
| Wave 1 | 编辑器 + 诊断链路 + 选择器/双入口（T-10~13） | ✅ 已完成 |
| Wave 2 | Store 测试 + 大文件拆分 + 类型收敛 + Hook 封装（T-20~25） | ✅ 已完成 |
| Wave 3 | Expo 52→57 升级 + Knip + RN 新架构评估（T-30~32） | ✅ 已完成 |
| Wave 4 | Phase 2 功能补全（T-40~44） | ✅ 已完成 |
| Wave 5 | 性能/安全/E2E/发布准备（T-50~54） | ✅ 已完成 |
| Wave 6 | 诊断状态单一 owner 重构 | ✅ 已完成（含 followup） |

### 0.2 Wave 7 立项的触发证据

按 AGENTS.md「强化治理触发场景」表，当前触发 2 项：

| 触发场景 | 当前状态证据 | 影响 |
|---|---|---|
| **真源冲突** | 后续任务序列-V1.md 标记 Wave 0-5 完成，但 git 工作区存在大量未跟踪源文件（45 个 src/ 文件），代码与 git 历史脱节 | 高 - 任何磁盘故障将丢失工作成果 |
| **生产发布前** | Wave 5 标记发布准备已完成，但实际工程卫生不达标（临时文件污染、源码未入库） | 高 - 不具备发布条件 |

### 0.3 当前基线体检

| 维度 | 状态 | 说明 |
|------|------|------|
| TypeScript | ✅ 0 错误 | `node node_modules/typescript/bin/tsc --noEmit` |
| ESLint | ✅ 0 错误 | `node node_modules/eslint/bin/eslint.js src/` |
| 单元测试 | ✅ 1297/1297 | 56 套件全通过 |
| Git 跟踪率 | ⚠️ 80% | src/ 187 已跟踪 / 45 未跟踪（约 19% 源码未入库） |
| 工程卫生 | ❌ 不达标 | 33 个临时文件污染根目录 |
| Owner 映射 | ✅ 已落地 | AGENTS.md owner 表全部 ✅ |
| 文档体系 | ✅ 三层架构 | AGENTS.md → 实施真源文档 → 任务序列 |
| 工作流验证 | ✅ light + standard 已验证 | regular + high-risk 未验证 |

---

## 1. Wave 7 任务序列总览

Wave 7 聚焦三件事：**工程卫生清零 → 未跟踪源码归档 → 真机发布就绪验证**。共 8 个任务，约 7-9 人日。

| 任务 ID | 优先级 | 工作流 | 任务 | 人日 |
|---|---|---|---|---|
| T-70 | P0-Blocker | standard | 清理 33 个临时文件 + 更新 .gitignore | 0.5 |
| T-71 | P0-Blocker | standard | 45 个未跟踪 src/ 源文件分类入库 | 1.5 |
| T-72 | P0-Blocker | standard | maestro/scripts/dev-docs/docs 资产入库 | 0.5 |
| T-73 | P1 | regular | Phase 2 实机功能回归（按模拟器测试方案） | 1 |
| T-74 | P1 | regular | P2-7 债务清偿：light 完成定义规则细化 | 0.3 |
| T-75 | P1 | regular | P2-5 债务清偿：技术栈变更门禁规则 | 0.3 |
| T-76 | P2 | standard | 真机 release APK 构建与冒烟测试 | 2 |
| T-77 | P3 | high-risk | 应用商店发布资质清单与签名验证 | 1 |

**Wave 7 累计：约 7.1 人日**

---

## 2. 任务详情

### 🔥 T-70 [P0-Blocker] 清理临时文件 + 更新 .gitignore

**触发场景**：工程卫生不达标（强化治理表第 8 项「生产发布」前置条件）

**范围**：删除以下 33 个临时文件（已确认无源码价值）：

```
android/build_bg.bat
android/build_fixed.bat
android/build_release.bat
android/init.gradle
build_bg_result.txt
build_err.txt
build_log.txt
build_log2.txt
build_log3.txt
build_log4.txt
build_offline_bundle.js
build_result.txt
check_metro_config.js
check_rn_exports.js
code-audit-report.md
com.facebook.react.ReactInstanceManager
current_state.png
eslint_output.txt
expo_export_help.txt
export_log.txt
final.apk
inject_bundle.py
metro2.png
metro_test.png
metro_ui.xml
metro_ui2.xml
original_apk.png
real_app_test.png
real_app_ui.xml
screen_batch11.png
start_metro.bat
temp_ui.xml
test2.png
test_home.png
test_home_ui.xml
test_real_1.png
test_result.png
tsc_output.txt
```

**附加**：扩充 `.gitignore` 规则，防止再次产生：
- `*.apk` / `*.keystore`（构建产物）
- `build_*.txt` / `build_*.log` / `build_*.js`（构建日志）
- `metro_*.png` / `metro_*.xml`（调试截图）
- `test_*.png` / `test_*.xml`（测试截图）
- `tsc_output.txt` / `eslint_output.txt`（lint 输出）
- `check_*.js`（临时调试脚本）
- `temp_*.xml`（临时文件）
- `android/build_*.bat` / `android/init.gradle`（临时构建脚本）

**风险**：standard 任务，需逐个确认无引用后删除
- 已检查 `final.apk`：构建产物，不入库
- 已检查 `inject_bundle.py`：临时构建脚本，不入库
- 已检查 `com.facebook.react.ReactInstanceManager`：系统临时文件
- 需确认 `start_metro.bat`、`build_*.bat` 是否有团队依赖

**验收**：
- 33 个临时文件全部删除
- `.gitignore` 新增 10+ 条规则
- `git status` 工作区清洁（除合法未跟踪源码外）
- tsc + ESLint + 全量测试不受影响

**预估**：0.5 人日

---

### 🔥 T-71 [P0-Blocker] 45 个未跟踪 src/ 源文件入库

**触发场景**：真源冲突（强化治理表第 5 项）+ 不可逆操作（第 4 项）

**范围**：以下 45 个 src/ 文件已实现但未入库，需分类提交：

#### 2.1 应用页面（2 文件）
- `src/app/growth.tsx` - 成长页（Wave 4 T-43）
- `src/app/settings.tsx` - 设置页

#### 2.2 Skill 资产（1 文件）
- `src/assets/skills/outline-diagnosis.ts` - 大纲诊断 skill

#### 2.3 组件（15 文件）
- `src/components/chat/ChatBreadcrumb.tsx`
- `src/components/chat/ChatModals.tsx`
- `src/components/chat/ChatWelcome.tsx`
- `src/components/diagnosis/DiagnosisPickerModal.tsx`
- `src/components/manuscript/ChapterSection.tsx`
- `src/components/manuscript/ConversationSection.tsx`
- `src/components/manuscript/FileSection.tsx`
- `src/components/manuscript/FileViewerModal.tsx`
- `src/components/manuscript/ManuscriptHeader.tsx`
- `src/components/modals/FileUploadSheet.tsx`
- `src/components/modals/SaveToFileSheet.tsx`
- `src/components/profile/AbilityChart.tsx`
- `src/components/profile/DiagnosisHistory.tsx`
- `src/components/profile/ProblemStats.tsx`
- `src/components/profile/ProgressSummaryCard.tsx`
- `src/components/profile/SyndromeHistoryList.tsx`
- `src/components/profile/WritingCurveChart.tsx`
- `src/components/shared/Breadcrumb.tsx`

#### 2.4 配置（2 文件）
- `src/config/phase-constants.ts`
- `src/config/shared-constants.ts`

#### 2.5 DAO（2 文件）
- `src/db/dao/chapter-draft-dao.ts` + 测试
- `src/db/dao/file-dao.ts`

#### 2.6 Hooks（5 文件）
- `src/hooks/useBootstrap.ts`
- `src/hooks/usePrimaryReference.ts`
- `src/hooks/useReferenceMutation.ts`
- `src/hooks/useReferenceQuery.ts`
- `src/hooks/useUndoRedo.ts` + 测试

#### 2.7 Services 测试（10 文件）
- `src/services/confirmation-state.test.ts`
- `src/services/context-injector.test.ts`
- `src/services/diagnosis-evaluator.test.ts`
- `src/services/error-logger.test.ts`
- `src/services/gap-analyzer.test.ts`
- `src/services/growth-service.ts`
- `src/services/progress-service.test.ts`
- `src/services/progressive-diagnosis.test.ts`
- `src/services/skill-lifecycle.test.ts`
- `src/services/student-profile.test.ts`
- `src/services/syndrome-scheduler.test.ts`
- `src/services/training-evaluator.test.ts`

#### 2.8 Utils（1 文件）
- `src/utils/phase-transition.test.ts`

#### 2.9 其他
- `scripts/audit/code-audit.ts`

**提交策略**：按层分批提交（config → DAO → services → hooks → components → app），每批跑一次 tsc + 测试，避免一次性提交产生回归难以定位

**风险**：standard 任务，因为：
- 跨 owner 改动（涉及所有层）
- 文件数量大（45 个），需逐个确认 import 关系完整
- 可能存在未发现的依赖问题

**验收**：
- 45 个文件全部入库
- 每批提交后 tsc 0 错误 + 相关测试通过
- 最终全量 56 套件 / 1297 测试通过
- `git status` src/ 下无未跟踪文件

**预估**：1.5 人日

---

### 🔥 T-72 [P0-Blocker] maestro/scripts/dev-docs/docs 资产入库

**范围**：以下未入库的资产文件：

#### 3.1 E2E 测试（2 文件）
- `maestro/diagnosis-loop.yaml`
- `maestro/growth-page.yaml`

#### 3.2 代码审计脚本（1 文件）
- `scripts/audit/code-audit.ts`

#### 3.3 文档（如需保留）
- `code-audit-report.md` - 代码审计报告（如有效则保留，如过期则删除）

**验收**：3 个文件入库，maestro 测试可正常 `maestro test` 执行

**预估**：0.5 人日

---

### 🛠 T-73 [P1] Phase 2 实机功能回归

**触发场景**：regular 工作流实战验证（架构实施真源文档 §1.2）

**范围**：按 [模拟器测试方案.md](file:///d:/teacher/yuesheng-android/模拟器测试方案.md) 执行 Phase 2 关键路径：
1. 章节编辑器：创建章节 → 输入内容 → 保存 → 草稿保护
2. 诊断链路：选择章节 → 提交诊断 → 接收诊断卡片 → 跳转章节
3. 选择器分页：487 章项目搜索 + 加载更多
4. 双对话入口：底部 Tab vs 项目内 Tab 视觉差异
5. 成长页：能力图谱 + 写作曲线 + 症候历史
6. Wave 6 事务回滚：模拟诊断写入失败，验证数据一致性

**工作流**：按 regular 任务执行（推理闸 7 问 + 测试计划 + 针对性验收）

**验收**：6 条路径全部通过实机验证，截图归档到 `dev-docs/artifacts/qa-reports/`

**预估**：1 人日

---

### 🛠 T-74 [P1] P2-7 债务清偿：light 完成定义规则细化

**触发场景**：架构实施真源文档 P2-7 已识别债务

**范围**：在架构实施真源文档 §1.1 light 任务工作流补充：
- 完成定义明确为「相关测试通过 + tsc 0 错误」
- 涉及文件 rename / 删除时升级为 regular（需跑全量测试）
- 涉及 mock 修改时必须重跑依赖该 mock 的所有测试

**工作流**：light 任务

**验收**：架构实施真源文档 v1.3 发布，P2-7 债务划除

**预估**：0.3 人日

---

### 🛠 T-75 [P1] P2-5 债务清偿：技术栈变更门禁规则

**范围**：在架构实施真源文档新增章节「§8. 技术栈变更门禁」：
- 触发条件：Expo SDK / RN / TypeScript / Zustand 主版本升级
- 必须产出：影响评估、迁移方案、回滚方案、用户确认
- 升级流程：单独分支 + 全量回归测试 + 实机验证
- 禁止场景：与功能开发混在同一 PR

**工作流**：light 任务

**验收**：架构实施真源文档 v1.4 发布，P2-5 债务划除

**预估**：0.3 人日

---

### 📦 T-76 [P2] 真机 release APK 构建与冒烟测试

**触发场景**：standard 工作流（跨 owner：android/ + expo build）

**范围**：
1. 清理 android/ 下的临时构建脚本（已在 T-70 完成）
2. 验证 `android/app/release.keystore` 是否有效（不入库，本地保留）
3. 按 [PRD-V2.1-数据模型规格.md](file:///d:/teacher/yuesheng-android/PRD-V2.1-数据模型规格.md) 构建 release APK
4. 真机安装并冒烟测试：
   - 应用启动无白屏
   - 首页 Tab 切换正常
   - 章节编辑器读写正常
   - 诊断提交流程完整
   - 成长页渲染正常

**风险**：standard 任务，可能触发 keystore 重新生成（不可逆操作）

**验收**：APK 文件大小合理（< 50MB），真机冒烟测试 5 条路径全部通过

**预估**：2 人日

---

### 🚢 T-77 [P3] 应用商店发布资质清单与签名验证

**触发场景**：high-risk（生产发布 + 密钥 + 不可逆操作）

**范围**：
1. 应用商店资质清单核对：
   - 应用图标（adaptive-icon.png / icon.png / favicon.png）✅
   - 启动屏（splash.png）✅
   - 应用名称、版本号、构建号（app.json）✅
   - 隐私政策 URL（待补）
   - 应用描述文案（待补）
2. 签名验证：
   - `release.keystore` 有效性
   - APK 签名方案（v1/v2/v3）
   - 包名一致性（com.yuesheng.app）
3. 用户确认事项：
   - 是否就绪提交应用商店
   - 灰度策略（先内测再公开）

**工作流**：high-risk 流程（用户确认 + 备份 + 回滚方案 + 扩大验收）

**验收**：发布资质清单全部 ✅，用户明确确认是否提交商店

**预估**：1 人日

---

## 3. 排期总览

| 任务 | 时间窗 | 人日 | 主要交付 | 工作流 |
|---|---|---|---|---|
| T-70 | 第 1 周前半 | 0.5 | 临时文件清理 + .gitignore 扩充 | standard |
| T-71 | 第 1 周前半 | 1.5 | 45 个源文件分批入库 | standard |
| T-72 | 第 1 周前半 | 0.5 | maestro/scripts 资产入库 | standard |
| T-73 | 第 1 周后半 | 1 | Phase 2 实机回归 | regular |
| T-74 | 第 1 周后半 | 0.3 | P2-7 债务清偿 | light |
| T-75 | 第 1 周后半 | 0.3 | P2-5 债务清偿 | light |
| T-76 | 第 2 周 | 2 | Release APK 构建 + 冒烟 | standard |
| T-77 | 第 2 周 | 1 | 发布资质清单 + 签名验证 | high-risk |

**总工期：约 7.1 人日 / 2 周**

---

## 4. 关键里程碑

| 里程碑 | 完成标志 | 时点 |
|---|---|---|
| M7-1 工程卫生清零 | T-70/71/72 完成，git status 清洁 | 第 1 周前半 |
| M7-2 实机回归通过 | T-73 完成，6 条路径全过 | 第 1 周后半 |
| M7-3 规则体系完善 | T-74/75 完成，P2-5/P2-7 债务清偿 | 第 1 周后半 |
| M7-4 发布就绪 | T-76/77 完成，APK 签名验证通过 | 第 2 周 |

---

## 5. 风险与依赖

| 风险 | 等级 | 缓解措施 |
|---|---|---|
| 45 个未跟踪源文件存在隐藏依赖问题 | 中 | 按层分批提交，每批跑 tsc + 测试 |
| release.keystore 失效需重新生成 | 高 | 备份现有 keystore，重新生成需用户确认 |
| 实机回归发现 Wave 6 事务包裹影响功能 | 中 | 准备回滚方案 `git reset --hard 61b4936` |
| 应用商店资质材料缺失（隐私政策等） | 中 | T-77 输出清单交用户补足 |
| 临时文件中存在误删的有效脚本 | 低 | T-70 逐个 grep 确认无引用 |

---

## 6. 验收标准

### 6.1 工程卫生（M7-1）
- `git status` src/ 下无未跟踪文件
- `git status` 根目录无临时文件
- `.gitignore` 规则覆盖所有已知临时文件类型
- tsc 0 错误 + ESLint 0 错误 + 全量测试通过

### 6.2 实机回归（M7-2）
- 6 条关键路径全部通过
- 截图归档至 `dev-docs/artifacts/qa-reports/wave7-回归报告.md`

### 6.3 规则完善（M7-3）
- 架构实施真源文档 v1.4 发布
- P2-5、P2-7 债务从清单划除
- regular 工作流得到实战验证

### 6.4 发布就绪（M7-4）
- Release APK 构建成功
- 真机冒烟测试 5 条路径全过
- 应用商店资质清单全部 ✅ 或明确「待用户补足」
- 用户明确确认是否提交商店

---

## 7. 与现有文档的关系

| 文档 | 关系 |
|---|---|
| 后续任务序列-V1.md | Wave 0-5 已完成，Wave 7 是新规划（Wave 6 是诊断 owner 重构，已在 AGENTS.md 记录） |
| AGENTS.md | Wave 7 严格遵守宪法，所有任务按风险分级工作流执行 |
| 架构实施真源文档.md | T-74/75 直接修订此文档；T-70/71/72 验证 standard 工作流可用性 |
| 代码体检测试流程.md | M7-1 完成后运行一次代码体检，验证工程卫生清零 |
| 模拟器测试方案.md | T-73 按此文档执行 |
| PRD-V2.1-数据模型规格.md | T-76 按此规格构建 release APK |

---

## 8. 后续 Wave 预告

Wave 7 完成后，可能的后续方向：

- **Wave 8：Phase 3 功能深化**（如大纲诊断、技能编排、深度学习路径）
- **Wave 9：性能优化与监控**（首 token < 1.5s、INP < 200ms 等指标达标）
- **Wave 10：多端扩展**（如 Web 版本、桌面版本）

这些方向待 Wave 7 完成后根据用户优先级再规划。

---

*本任务序列为活文档，M7-1 完成后根据实际工程卫生清零情况滚动更新。*
