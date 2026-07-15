# 月笙写作教练 — 架构健康体检报告

- **检查时间**: 2026-07-15T04:27:30.545Z
- **项目路径**: D:\teacher\yuesheng-android

## 总体评分

| 指标 | 数值 |
|------|------|
| **健康评分** | **0 / 100** |
| 通过规则 | 9 |
| 失败规则 | 21 |
| 总规则数 | 30 |

## 维度评分

| 维度 | 评分 | 通过/总计 |
|------|------|-----------|
| 🔴 架构设计 | 0/100 | 3/7 |
| 🔴 代码质量 | 0/100 | 0/6 |
| 🔴 测试覆盖 | 0/100 | 1/6 |
| 🔴 依赖健康 | 0/100 | 1/4 |
| 🟢 Android 原生 | 96/100 | 2/4 |
| 🟢 安全 | 85/100 | 2/3 |

## 架构设计

### ❌ `ERROR` 分层依赖检查
> 发现 24 处违反分层依赖的引用

| 文件 | 问题 |
|------|------|
| `src\components\chat\AttitudeSuggestionBanner.tsx` | 从 [components] 层违规引用 [services] 层：src\services\attitude-advisor.service.ts |
| `src\components\dev\ApiConfigPanel.tsx` | 从 [components] 层违规引用 [services] 层：src\services\llm-client.ts |
| `src\components\dev\ApiConfigPanel.tsx` | 从 [components] 层违规引用 [services] 层：src\services\performance.ts |
| `src\components\dev\DbTestPanel.tsx` | 从 [components] 层违规引用 [db/dao] 层：src\db\dao\basic-dao.ts |
| `src\components\dev\DbTestPanel.tsx` | 从 [components] 层违规引用 [db/dao] 层：src\db\dao\diagnosis-dao.ts |
| `src\components\dev\DevToolPanel.tsx` | 从 [components] 层违规引用 [store] 层：src\store\modal-store.ts |
| `src\components\dev\DevToolPanel.tsx` | 从 [components] 层违规引用 [store] 层：src\store\chat-store.ts |
| `src\components\dev\DevToolPanel.tsx` | 从 [components] 层违规引用 [store] 层：src\store\practice-store.ts |
| `src\components\dev\DevToolPanel.tsx` | 从 [components] 层违规引用 [db/dao] 层：src\db\dao\basic-dao.ts |
| `src\components\dev\DevToolPanel.tsx` | 从 [components] 层违规引用 [services] 层：src\services\message-card-service.ts |
| `src\components\dev\DiagnosisPickerModal.tsx` | 从 [components] 层违规引用 [db/dao] 层：src\db\dao\basic-dao.ts |
| `src\components\dev\PerfMonitor.tsx` | 从 [components] 层违规引用 [services] 层：src\services\performance.ts |
| `src\components\diagnosis\SyndromeDetailModal.tsx` | 从 [components] 层违规引用 [services] 层：src\services\syndrome-tracker.service.ts |
| `src\components\profile\SyndromeTrendList.tsx` | 从 [components] 层违规引用 [services] 层：src\services\syndrome-tracker.service.ts |
| `src\components\reference\FileUploadModal.tsx` | 从 [components] 层违规引用 [services] 层：src\services\file-parser.ts |
| `src\components\reference\FileUploadModal.tsx` | 从 [components] 层违规引用 [db/dao] 层：src\db\dao\basic-dao.ts |
| `src\components\reference\FileUploadModal.tsx` | 从 [components] 层违规引用 [db/dao] 层：src\db\dao\reference-dao.ts |
| `src\components\reference\FileUploadModal.tsx` | 从 [components] 层违规引用 [store] 层：src\store\chat-store.ts |
| `src\components\reference\ReferenceBar.tsx` | 从 [components] 层违规引用 [db/dao] 层：src\db\dao\reference-dao.ts |
| `src\components\reference\ReferencePicker.tsx` | 从 [components] 层违规引用 [db/dao] 层：src\db\dao\basic-dao.ts |
| `src\components\shared\ErrorBoundary.tsx` | 从 [components] 层违规引用 [services] 层：src\services\error-logger.ts |
| `src\db\dao\diagnosis-dao.ts` | 从 [db/dao] 层违规引用 [services] 层：src\services\phase-validator.ts |
| `src\services\progressive-diagnosis.ts` | 从 [services] 层违规引用 [assets] 层：src\assets\skills\syndrome-diagnosis.ts |
| `src\services\skill-dispatcher.ts` | 从 [services] 层违规引用 [assets] 层：src\assets\skills\index.ts |

### ✅ `ERROR` 循环依赖检测
> 发现 0 个循环依赖

### ❌ `WARN` 未引用文件
> 发现 13 个未被引用的文件

| 文件 | 问题 |
|------|------|
| `src\components\chat\message-cards\DiagnosisFailedCard.tsx` | 该文件未被任何其他源文件 import |
| `src\components\chat\message-cards\PartialAgreementCard.tsx` | 该文件未被任何其他源文件 import |
| `src\components\chat\message-cards\PhaseSummaryCard.tsx` | 该文件未被任何其他源文件 import |
| `src\components\chat\message-cards\PhaseUpgradeCard.tsx` | 该文件未被任何其他源文件 import |
| `src\components\modals\DiagnosisFailedModal.tsx` | 该文件未被任何其他源文件 import |
| `src\components\modals\PartialAgreementModal.tsx` | 该文件未被任何其他源文件 import |
| `src\components\modals\PhaseSummaryModal.tsx` | 该文件未被任何其他源文件 import |
| `src\components\modals\PhaseUpgradeModal.tsx` | 该文件未被任何其他源文件 import |
| `src\config\icons.ts` | 该文件未被任何其他源文件 import |
| `src\services\phase-validator.test.ts` | 该文件未被任何其他源文件 import |
| `src\types\db.ts` | 该文件未被任何其他源文件 import |
| `src\types\display.ts` | 该文件未被任何其他源文件 import |
| `src\types\profile.ts` | 该文件未被任何其他源文件 import |

### ❌ `WARN` Skill 完整性
> 23 个 skill 中，23 个未被引用

| 文件 | 问题 |
|------|------|
| `src\assets\skills\advanced-phases.ts` | Skill "advanced-phases" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\attitude-doubao.ts` | Skill "attitude-doubao" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\attitude-sensei.ts` | Skill "attitude-sensei" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\attitude-yuesheng.ts` | Skill "attitude-yuesheng" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\beginner-path.ts` | Skill "beginner-path" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\coaching-actions.ts` | Skill "coaching-actions" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\core-iron-triangle.ts` | Skill "core-iron-triangle" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\core-product-identity.ts` | Skill "core-product-identity" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\diagnosis-confirmation.ts` | Skill "diagnosis-confirmation" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\feedback-cognition.ts` | Skill "feedback-cognition" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\gap-detector.ts` | Skill "gap-detector" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\index.ts` | Skill "index" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\phase-mapper.ts` | Skill "phase-mapper" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\reference-drawer.ts` | Skill "reference-drawer" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\scenario-rules.ts` | Skill "scenario-rules" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\syndrome-diagnosis.ts` | Skill "syndrome-diagnosis" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\teaching-strategy.ts` | Skill "teaching-strategy" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\technique-library.ts` | Skill "technique-library" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\training-evaluation.ts` | Skill "training-evaluation" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\training-loop.ts` | Skill "training-loop" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\training-templates.backup.20260714.ts` | Skill "training-templates.backup.20260714" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\training-templates.ts` | Skill "training-templates" 未被 skill-dispatcher.ts 引用 |
| `src\assets\skills\validation-rules.ts` | Skill "validation-rules" 未被 skill-dispatcher.ts 引用 |

### ✅ `ERROR` DAO 使用规范
> 发现 0 处非 DAO 层直接引用 expo-sqlite

### ✅ `ERROR` Store 使用范围
> 发现 0 处 services/ 层引用 store/ 层

### ❌ `WARN` 文件行数检查
> 发现 21 个超过 300 行的文件

| 文件 | 问题 |
|------|------|
| `src\app\(tabs)\bookshelf.tsx:369` | 文件 369 行（超过 300 行阈值） |
| `src\app\(tabs)\index.tsx:652` | 文件 652 行（超过 300 行阈值） |
| `src\app\chapter-editor.tsx:396` | 文件 396 行（超过 300 行阈值） |
| `src\app\manuscript-detail.tsx:386` | 文件 386 行（超过 300 行阈值） |
| `src\app\progress-detail.tsx:459` | 文件 459 行（超过 300 行阈值） |
| `src\assets\skills\syndrome-diagnosis.ts:678` | 文件 678 行（超过 300 行阈值） |
| `src\assets\skills\teaching-strategy.ts:488` | 文件 488 行（超过 300 行阈值） |
| `src\assets\skills\technique-library.ts:691` | 文件 691 行（超过 300 行阈值） |
| `src\assets\skills.backup.20260713\teaching-strategy.ts:301` | 文件 301 行（超过 300 行阈值） |
| `src\components\dev\ApiConfigPanel.tsx:330` | 文件 330 行（超过 300 行阈值） |
| `src\components\dev\DevToolPanel.tsx:381` | 文件 381 行（超过 300 行阈值） |
| `src\components\diagnosis\DiagnosisCard.tsx:379` | 文件 379 行（超过 300 行阈值） |
| `src\components\modals\PhaseSummaryModal.tsx:306` | 文件 306 行（超过 300 行阈值） |
| `src\components\profile\EvaluationReportPanel.tsx:310` | 文件 310 行（超过 300 行阈值） |
| `src\components\profile\OnboardingQuestionnaire.tsx:486` | 文件 486 行（超过 300 行阈值） |
| `src\components\profile\StudentProfilePanel.tsx:347` | 文件 347 行（超过 300 行阈值） |
| `src\components\reference\FileUploadModal.tsx:338` | 文件 338 行（超过 300 行阈值） |
| `src\components\reference\ReferencePicker.tsx:355` | 文件 355 行（超过 300 行阈值） |
| `src\db\dao\diagnosis-dao.ts:357` | 文件 357 行（超过 300 行阈值） |
| `src\services\chat-service.ts:358` | 文件 358 行（超过 300 行阈值） |
| `src\services\student-profile.ts:504` | 文件 504 行（超过 300 行阈值） |

## 代码质量

### ❌ `WARN` any 类型使用
> 5 个文件中使用了 any 类型

| 文件 | 问题 |
|------|------|
| `src\app\(tabs)\bookshelf.tsx` | 使用了 1 次 any 类型 |
| `src\app\manuscript-detail.tsx` | 使用了 1 次 any 类型 |
| `src\components\chat\MessageBubble.tsx` | 使用了 4 次 any 类型 |
| `src\services\evaluation-service.ts` | 使用了 3 次 any 类型 |
| `src\services\message-card-service.ts` | 使用了 1 次 any 类型 |

### ❌ `ERROR` 错误处理检查
> services/ 层中 1 个文件缺少错误处理

| 文件 | 问题 |
|------|------|
| `src\services\message-card-service.ts` | 文件包含 async 函数但未发现 try/catch 或 .catch() 错误处理 |

### ❌ `INFO` Magic Number 检查
> 103 个文件中存在 magic number

| 文件 | 问题 |
|------|------|
| `src\app\(tabs)\apps.tsx` | 发现 34 处 magic number |
| `src\app\(tabs)\bookshelf.tsx` | 发现 36 处 magic number |
| `src\app\(tabs)\index.tsx` | 发现 14 处 magic number |
| `src\app\(tabs)\_layout.tsx` | 发现 4 处 magic number |
| `src\app\+not-found.tsx` | 发现 4 处 magic number |
| `src\app\chapter-editor.tsx` | 发现 34 处 magic number |
| `src\app\manuscript-detail.tsx` | 发现 39 处 magic number |
| `src\app\progress-detail.tsx` | 发现 46 处 magic number |
| `src\assets\skills\advanced-phases.ts` | 发现 2 处 magic number |
| `src\assets\skills\attitude-doubao.ts` | 发现 1 处 magic number |
| `src\assets\skills\attitude-sensei.ts` | 发现 1 处 magic number |
| `src\assets\skills\attitude-yuesheng.ts` | 发现 1 处 magic number |
| `src\assets\skills\beginner-path.ts` | 发现 5 处 magic number |
| `src\assets\skills\coaching-actions.ts` | 发现 3 处 magic number |
| `src\assets\skills\core-iron-triangle.ts` | 发现 3 处 magic number |
| `src\assets\skills\core-product-identity.ts` | 发现 3 处 magic number |
| `src\assets\skills\diagnosis-confirmation.ts` | 发现 2 处 magic number |
| `src\assets\skills\feedback-cognition.ts` | 发现 2 处 magic number |
| `src\assets\skills\gap-detector.ts` | 发现 4 处 magic number |
| `src\assets\skills\phase-mapper.ts` | 发现 3 处 magic number |
| `src\assets\skills\reference-drawer.ts` | 发现 3 处 magic number |
| `src\assets\skills\scenario-rules.ts` | 发现 3 处 magic number |
| `src\assets\skills\syndrome-diagnosis.ts` | 发现 23 处 magic number |
| `src\assets\skills\teaching-strategy.ts` | 发现 7 处 magic number |
| `src\assets\skills\technique-library.ts` | 发现 22 处 magic number |
| `src\assets\skills\training-evaluation.ts` | 发现 6 处 magic number |
| `src\assets\skills\training-loop.ts` | 发现 3 处 magic number |
| `src\assets\skills\training-templates.backup.20260714.ts` | 发现 3 处 magic number |
| `src\assets\skills\training-templates.ts` | 发现 4 处 magic number |
| `src\assets\skills\validation-rules.ts` | 发现 13 处 magic number |
| ... | 还有 20 条 |

### ❌ `INFO` 未使用导出
> 发现 112 个可能未使用的导出

| 文件 | 问题 |
|------|------|
| `src\assets\skills\index.ts` | 导出的 "SkillGroup" 未被其他文件 import |
| `src\assets\skills\index.ts` | 导出的 "SkillMeta" 未被其他文件 import |
| `src\assets\skills\index.ts` | 导出的 "Skill" 未被其他文件 import |
| `src\assets\skills\technique-library.ts` | 导出的 "TechniqueEntry" 未被其他文件 import |
| `src\assets\skills.backup.20260713\index.ts` | 导出的 "SkillGroup" 未被其他文件 import |
| `src\assets\skills.backup.20260713\index.ts` | 导出的 "SkillMeta" 未被其他文件 import |
| `src\assets\skills.backup.20260713\index.ts` | 导出的 "Skill" 未被其他文件 import |
| `src\components\modals\DiagnosisFailedModal.tsx` | 导出的 "DiagnosisFailedModal" 未被其他文件 import |
| `src\components\modals\PartialAgreementModal.tsx` | 导出的 "PartialAgreementModal" 未被其他文件 import |
| `src\components\modals\PhaseSummaryModal.tsx` | 导出的 "PhaseSummaryModal" 未被其他文件 import |
| `src\components\modals\PhaseUpgradeModal.tsx` | 导出的 "PhaseUpgradeModal" 未被其他文件 import |
| `src\config\icons.ts` | 导出的 "icons" 未被其他文件 import |
| `src\config\icons.ts` | 导出的 "IconName" 未被其他文件 import |
| `src\config\theme.ts` | 导出的 "shadows" 未被其他文件 import |
| `src\config\theme.ts` | 导出的 "animations" 未被其他文件 import |
| `src\config\theme.ts` | 导出的 "Severity" 未被其他文件 import |
| `src\db\dao\basic-dao.ts` | 导出的 "SessionWithPhase" 未被其他文件 import |
| `src\db\dao\diagnosis-dao.ts` | 导出的 "SyndromeFlatEntry" 未被其他文件 import |
| `src\db\dao\error-log-dao.ts` | 导出的 "ErrorLevel" 未被其他文件 import |
| `src\db\dao\error-log-dao.ts` | 导出的 "ErrorCategory" 未被其他文件 import |
| `src\db\dao\error-log-dao.ts` | 导出的 "ErrorLogEntry" 未被其他文件 import |
| `src\db\dao\error-log-dao.ts` | 导出的 "ErrorLogQuery" 未被其他文件 import |
| `src\db\dao\student-model-dao.ts` | 导出的 "DiagnosisRecord" 未被其他文件 import |
| `src\db\dao\student-model-dao.ts` | 导出的 "ConfirmationRecord" 未被其他文件 import |
| `src\db\dao\student-model-dao.ts` | 导出的 "TeachingHistoryRecord" 未被其他文件 import |
| `src\db\migrations.ts` | 导出的 "Migration" 未被其他文件 import |
| `src\db\migrations.ts` | 导出的 "MIGRATIONS" 未被其他文件 import |
| `src\db\migrations.ts` | 导出的 "TARGET_VERSION" 未被其他文件 import |
| `src\db\validation.ts` | 导出的 "validateAndBuildDiagnosis" 未被其他文件 import |
| `src\services\chat-service.ts` | 导出的 "SendMessageCallbacks" 未被其他文件 import |
| ... | 还有 20 条 |

### ❌ `WARN` 函数复杂度
> 发现 53 个超过 50 行的函数

| 文件 | 问题 |
|------|------|
| `src\app\(tabs)\apps.tsx:15` | 函数 AppsPage() 共 106 行（超过 50 行阈值） |
| `src\app\(tabs)\bookshelf.tsx:23` | 函数 BookshelfPage() 共 182 行（超过 50 行阈值） |
| `src\app\(tabs)\index.tsx:54` | 函数 ChatPage() 共 527 行（超过 50 行阈值） |
| `src\app\chapter-editor.tsx:24` | 函数 ChapterEditorPage() 共 224 行（超过 50 行阈值） |
| `src\app\manuscript-detail.tsx:23` | 函数 ManuscriptDetailPage() 共 161 行（超过 50 行阈值） |
| `src\app\progress-detail.tsx:39` | 函数 ProgressDetailPage() 共 210 行（超过 50 行阈值） |
| `src\components\chat\AttitudeIndicator.tsx:26` | 函数 AttitudeIndicator() 共 69 行（超过 50 行阈值） |
| `src\components\chat\ChatHeader.tsx:20` | 函数 ChatHeader() 共 53 行（超过 50 行阈值） |
| `src\components\chat\message-cards\DiagnosisFailedCard.tsx:11` | 函数 DiagnosisFailedCard() 共 65 行（超过 50 行阈值） |
| `src\components\chat\message-cards\PartialAgreementCard.tsx:21` | 函数 PartialAgreementCard() 共 93 行（超过 50 行阈值） |
| `src\components\chat\message-cards\PhaseSummaryCard.tsx:16` | 函数 PhaseSummaryCard() 共 140 行（超过 50 行阈值） |
| `src\components\chat\message-cards\PhaseUpgradeCard.tsx:12` | 函数 PhaseUpgradeCard() 共 94 行（超过 50 行阈值） |
| `src\components\chat\MessageBubble.tsx:41` | 函数 MessageBubble() 共 193 行（超过 50 行阈值） |
| `src\components\chat\MessageList.tsx:47` | 函数 MessageList() 共 123 行（超过 50 行阈值） |
| `src\components\chat\SessionDrawer.tsx:37` | 函数 SessionDrawer() 共 134 行（超过 50 行阈值） |
| `src\components\dev\ApiConfigPanel.tsx:15` | 函数 ApiConfigPanel() 共 198 行（超过 50 行阈值） |
| `src\components\dev\DbTestPanel.tsx:20` | 函数 DbTestPanel() 共 88 行（超过 50 行阈值） |
| `src\components\dev\DbTestPanel.tsx:28` | 函数 runDbTest() 共 54 行（超过 50 行阈值） |
| `src\components\dev\DevToolPanel.tsx:22` | 函数 DevToolPanel() 共 271 行（超过 50 行阈值） |
| `src\components\dev\DiagnosisPickerModal.tsx:20` | 函数 DiagnosisPickerModal() 共 121 行（超过 50 行阈值） |
| `src\components\diagnosis\DiagnosisCard.tsx:35` | 函数 DiagnosisCard() 共 159 行（超过 50 行阈值） |
| `src\components\diagnosis\DiagnosisConfirmationBar.tsx:27` | 函数 DiagnosisConfirmationBar() 共 83 行（超过 50 行阈值） |
| `src\components\diagnosis\PracticeTaskCard.tsx:28` | 函数 PracticeTaskCard() 共 92 行（超过 50 行阈值） |
| `src\components\diagnosis\SyndromeDetailModal.tsx:24` | 函数 SyndromeDetailModal() 共 129 行（超过 50 行阈值） |
| `src\components\modals\DiagnosisFailedModal.tsx:13` | 函数 DiagnosisFailedModal() 共 84 行（超过 50 行阈值） |
| `src\components\modals\PartialAgreementModal.tsx:26` | 函数 PartialAgreementModal() 共 133 行（超过 50 行阈值） |
| `src\components\modals\PhaseSummaryModal.tsx:18` | 函数 PhaseSummaryModal() 共 159 行（超过 50 行阈值） |
| `src\components\modals\PhaseUpgradeModal.tsx:14` | 函数 PhaseUpgradeModal() 共 113 行（超过 50 行阈值） |
| `src\components\profile\EvaluationReportPanel.tsx:17` | 函数 EvaluationReportPanel() 共 160 行（超过 50 行阈值） |
| `src\components\profile\OnboardingQuestionnaire.tsx:45` | 函数 OnboardingQuestionnaire() 共 241 行（超过 50 行阈值） |
| ... | 还有 20 条 |

### ❌ `INFO` 类型断言使用
> 19 个文件中使用了 as 类型断言

| 文件 | 问题 |
|------|------|
| `src\components\chat\MessageBubble.tsx` | 使用了 2 次 as 类型断言 |
| `src\components\dev\DevToolPanel.tsx` | 使用了 3 次 as 类型断言 |
| `src\components\diagnosis\DiagnosisCard.tsx` | 使用了 1 次 as 类型断言 |
| `src\db\index.ts` | 使用了 1 次 as 类型断言 |
| `src\db\validation.ts` | 使用了 6 次 as 类型断言 |
| `src\hooks\usePractice.ts` | 使用了 1 次 as 类型断言 |
| `src\services\diagnosis-parser.ts` | 使用了 8 次 as 类型断言 |
| `src\services\diagnosis-service.ts` | 使用了 1 次 as 类型断言 |
| `src\services\diagnosis-validator.ts` | 使用了 2 次 as 类型断言 |
| `src\services\error-logger.ts` | 使用了 1 次 as 类型断言 |
| `src\services\evaluation-service.ts` | 使用了 1 次 as 类型断言 |
| `src\services\file-parser.ts` | 使用了 2 次 as 类型断言 |
| `src\services\fsrs-scheduler.ts` | 使用了 1 次 as 类型断言 |
| `src\services\llm-client.ts` | 使用了 1 次 as 类型断言 |
| `src\services\phase-validator.test.ts` | 使用了 4 次 as 类型断言 |
| `src\services\progressive-diagnosis.ts` | 使用了 1 次 as 类型断言 |
| `src\services\student-profile.ts` | 使用了 1 次 as 类型断言 |
| `src\services\syndrome-scheduler.ts` | 使用了 1 次 as 类型断言 |
| `src\store\chat-store.ts` | 使用了 1 次 as 类型断言 |

## 测试覆盖

### ❌ `WARN` Service 测试覆盖
> 19 个 service 文件中，18 个缺少测试

| 文件 | 问题 |
|------|------|
| `src/services/attitude-advisor.service.ts` | 缺少对应的测试文件 src/services/attitude-advisor.service.test.ts |
| `src/services/chat-service.ts` | 缺少对应的测试文件 src/services/chat-service.test.ts |
| `src/services/diagnosis-parser.ts` | 缺少对应的测试文件 src/services/diagnosis-parser.test.ts |
| `src/services/diagnosis-service.ts` | 缺少对应的测试文件 src/services/diagnosis-service.test.ts |
| `src/services/diagnosis-validator.ts` | 缺少对应的测试文件 src/services/diagnosis-validator.test.ts |
| `src/services/error-logger.ts` | 缺少对应的测试文件 src/services/error-logger.test.ts |
| `src/services/evaluation-service.ts` | 缺少对应的测试文件 src/services/evaluation-service.test.ts |
| `src/services/file-parser.ts` | 缺少对应的测试文件 src/services/file-parser.test.ts |
| `src/services/fsrs-scheduler.ts` | 缺少对应的测试文件 src/services/fsrs-scheduler.test.ts |
| `src/services/llm-client.ts` | 缺少对应的测试文件 src/services/llm-client.test.ts |
| `src/services/message-card-service.ts` | 缺少对应的测试文件 src/services/message-card-service.test.ts |
| `src/services/performance.ts` | 缺少对应的测试文件 src/services/performance.test.ts |
| `src/services/progress-service.ts` | 缺少对应的测试文件 src/services/progress-service.test.ts |
| `src/services/progressive-diagnosis.ts` | 缺少对应的测试文件 src/services/progressive-diagnosis.test.ts |
| `src/services/skill-dispatcher.ts` | 缺少对应的测试文件 src/services/skill-dispatcher.test.ts |
| `src/services/student-profile.ts` | 缺少对应的测试文件 src/services/student-profile.test.ts |
| `src/services/syndrome-scheduler.ts` | 缺少对应的测试文件 src/services/syndrome-scheduler.test.ts |
| `src/services/syndrome-tracker.service.ts` | 缺少对应的测试文件 src/services/syndrome-tracker.service.test.ts |

### ❌ `WARN` DAO 测试覆盖
> 6 个 DAO 文件中，6 个缺少测试

| 文件 | 问题 |
|------|------|
| `src/db/dao/basic-dao.ts` | 缺少对应的测试文件 src/db/dao/basic-dao.test.ts |
| `src/db/dao/diagnosis-dao.ts` | 缺少对应的测试文件 src/db/dao/diagnosis-dao.test.ts |
| `src/db/dao/error-log-dao.ts` | 缺少对应的测试文件 src/db/dao/error-log-dao.test.ts |
| `src/db/dao/reference-dao.ts` | 缺少对应的测试文件 src/db/dao/reference-dao.test.ts |
| `src/db/dao/student-model-dao.ts` | 缺少对应的测试文件 src/db/dao/student-model-dao.test.ts |
| `src/db/dao/teaching-state-dao.ts` | 缺少对应的测试文件 src/db/dao/teaching-state-dao.test.ts |

### ❌ `WARN` Store 测试覆盖
> 4 个 Store 文件中，4 个缺少测试

| 文件 | 问题 |
|------|------|
| `src/store/chat-store.ts` | 缺少对应的测试文件 src/store/chat-store.test.ts |
| `src/store/diagnosis-store.ts` | 缺少对应的测试文件 src/store/diagnosis-store.test.ts |
| `src/store/modal-store.ts` | 缺少对应的测试文件 src/store/modal-store.test.ts |
| `src/store/practice-store.ts` | 缺少对应的测试文件 src/store/practice-store.test.ts |

### ❌ `WARN` Hook 测试覆盖
> 2 个 Hook 文件中，2 个缺少测试

| 文件 | 问题 |
|------|------|
| `src/hooks/useDiagnosis.ts` | 缺少对应的测试文件 src/hooks/useDiagnosis.test.ts |
| `src/hooks/usePractice.ts` | 缺少对应的测试文件 src/hooks/usePractice.test.ts |

### ❌ `ERROR` 关键 Service 测试
> 3/3 个关键 service 缺少测试

| 文件 | 问题 |
|------|------|
| `src/services/chat-service.ts` | 关键 service 缺少测试文件 |
| `src/services/diagnosis-service.ts` | 关键 service 缺少测试文件 |
| `src/services/llm-client.ts` | 关键 service 缺少测试文件 |

### ✅ `INFO` Jest 配置检查
> Jest 配置正常

## 依赖健康

### ❌ `WARN` 依赖过期检查
> 26 个依赖已过期

| 文件 | 问题 |
|------|------|
| `package.json` | @babel/core: 7.29.7 → 8.0.1 (undefined) |
| `package.json` | @expo/vector-icons: 14.0.4 → 15.1.1 (undefined) |
| `package.json` | @react-native-community/netinfo: 11.4.1 → 12.0.1 (undefined) |
| `package.json` | @types/react: 18.3.31 → 19.2.17 (undefined) |
| `package.json` | @typescript-eslint/eslint-plugin: 8.63.0 → 8.64.0 (undefined) |
| `package.json` | @typescript-eslint/parser: 8.63.0 → 8.64.0 (undefined) |
| `package.json` | eslint: 8.57.1 → 10.7.0 (undefined) |
| `package.json` | expo: 52.0.49 → 57.0.4 (undefined) |
| `package.json` | expo-asset: 11.0.5 → 57.0.3 (undefined) |
| `package.json` | expo-font: 13.0.4 → 57.0.0 (undefined) |
| `package.json` | expo-router: 4.0.22 → 57.0.4 (undefined) |
| `package.json` | expo-secure-store: 14.0.1 → 57.0.0 (undefined) |
| `package.json` | expo-sqlite: 15.1.4 → 57.0.0 (undefined) |
| `package.json` | jest: 29.7.0 → 30.4.2 (undefined) |
| `package.json` | jest-expo: 52.0.6 → 57.0.1 (undefined) |
| `package.json` | metro: 0.81.5 → 0.87.0 (undefined) |
| `package.json` | metro-cache: 0.81.5 → 0.87.0 (undefined) |
| `package.json` | metro-core: 0.81.5 → 0.87.0 (undefined) |
| `package.json` | react: 18.3.1 → 19.2.7 (undefined) |
| `package.json` | react-dom: 18.3.1 → 19.2.7 (undefined) |
| `package.json` | react-native: 0.76.9 → 0.86.0 (undefined) |
| `package.json` | react-native-safe-area-context: 4.12.0 → 5.8.0 (undefined) |
| `package.json` | react-native-screens: 4.4.0 → 4.26.1 (undefined) |
| `package.json` | react-native-web: 0.19.13 → 0.21.2 (undefined) |
| `package.json` | typescript: 5.9.3 → 7.0.2 (undefined) |
| `package.json` | zustand: 4.5.7 → 5.0.14 (undefined) |

### ❌ `ERROR` 安全漏洞检查
> 6 个高危/严重安全漏洞

| 文件 | 问题 |
|------|------|
| `package.json` | @expo/cli: HIGH — @expo/cli |
| `package.json` | @expo/plist: HIGH — @expo/plist |
| `package.json` | @xmldom/xmldom: HIGH — @xmldom/xmldom |
| `package.json` | cacache: HIGH — cacache |
| `package.json` | expo: HIGH — expo |
| `package.json` | tar: HIGH — tar |

### ❌ `INFO` 未使用依赖检查
> 18 个依赖可能未被直接使用

| 文件 | 问题 |
|------|------|
| `package.json` | 依赖 "expo-asset" 未在源码中直接 import |
| `package.json` | 依赖 "expo-font" 未在源码中直接 import |
| `package.json` | 依赖 "react-dom" 未在源码中直接 import |
| `package.json` | 依赖 "react-native-safe-area-context" 未在源码中直接 import |
| `package.json` | 依赖 "react-native-screens" 未在源码中直接 import |
| `package.json` | 依赖 "react-native-web" 未在源码中直接 import |
| `package.json` | 依赖 "@babel/core" 未在源码中直接 import |
| `package.json` | 依赖 "@types/jest" 未在源码中直接 import |
| `package.json` | 依赖 "@typescript-eslint/eslint-plugin" 未在源码中直接 import |
| `package.json` | 依赖 "@typescript-eslint/parser" 未在源码中直接 import |
| `package.json` | 依赖 "babel-plugin-module-resolver" 未在源码中直接 import |
| `package.json` | 依赖 "eslint" 未在源码中直接 import |
| `package.json` | 依赖 "eslint-config-prettier" 未在源码中直接 import |
| `package.json` | 依赖 "eslint-plugin-react-native-a11y" 未在源码中直接 import |
| `package.json` | 依赖 "jest" 未在源码中直接 import |
| `package.json` | 依赖 "jest-expo" 未在源码中直接 import |
| `package.json` | 依赖 "metro" 未在源码中直接 import |
| `package.json` | 依赖 "metro-core" 未在源码中直接 import |

### ✅ `INFO` 重复依赖检查
> 依赖树正常

## Android 原生

### ✅ `WARN` ProGuard 混淆检查
> 混淆配置正常

### ❌ `INFO` 新架构检查
> 新架构未启用

| 文件 | 问题 |
|------|------|
| `android/gradle.properties` | React Native 新架构未启用 (newArchEnabled=false) |

### ✅ `INFO` Android 权限清单
> AndroidManifest.xml 声明了 5 项权限

| 文件 | 问题 |
|------|------|
| `android/app/src/main/AndroidManifest.xml` | INTERNET |
| `android/app/src/main/AndroidManifest.xml` | READ_EXTERNAL_STORAGE [危险权限] |
| `android/app/src/main/AndroidManifest.xml` | SYSTEM_ALERT_WINDOW |
| `android/app/src/main/AndroidManifest.xml` | VIBRATE |
| `android/app/src/main/AndroidManifest.xml` | WRITE_EXTERNAL_STORAGE [危险权限] |

### ❌ `INFO` Kotlin 静态分析配置
> 未发现 detekt/ktlint 配置

| 文件 | 问题 |
|------|------|
| `android/` | 未配置 detekt 或 ktlint，建议添加 Kotlin 代码静态分析 |

## 安全

### ❌ `ERROR` 硬编码密钥检查
> 发现 1 处疑似硬编码密钥

| 文件 | 问题 |
|------|------|
| `src\services\llm-client.ts:4` | 疑似硬编码密钥: API_KEY = '***' |

### ✅ `WARN` 日志敏感信息检查
> 发现 0 处 console 输出可能包含敏感信息

### ✅ `WARN` 安全存储检查
> 0 个文件使用 AsyncStorage 但未搭配 SecureStore
