# Spec: Phase 1.5 基础设施优先

## 元信息
- 日期：2026-07-12
- Agent：产品官
- 关联 Phase：Phase 1.5
- 关联技术债务：D-011、D-013、D-014

## 需求背景

Phase 1.4（教学状态机）已完成阶段迁移校验、行为指引和阶段进度 UI。当前项目存在三类基础设施短板：

1. **运行时验证环境不可用**：D-011（BlueStacks XHR 网络失败）导致连续两个 Phase 的 UI 类 DoD 验证降级为代码审查，无法完成端到端运行时验证。
2. **UI 文案映射扩展性差**：D-013（phaseLabel 三元表达式链），新增阶段时 tsc 不会报错，容易遗漏文案更新。
3. **纯函数无单元测试**：D-014（validatePhaseTransition 无测试），缺乏回归保障，后续扩展迁移规则时风险增加。

本 Phase 的核心目标：**夯实基础设施，为后续功能开发提供可靠的验证环境和回归保障**。

## 用户故事

### 主故事
作为开发者，我希望有稳定的运行时验证环境和可靠的测试框架，以便后续 Phase 的功能开发能在真实设备上验证、纯函数变更有回归保障。

### 子故事 1（环境切换）
作为开发者，我希望切换到 Android Studio Emulator 并完成 API 连通性冒烟测试，以便验证 LLM 流式对话在真实设备上正常工作。

### 子故事 2（文案映射优化）
作为开发者，我希望 phaseLabel 的文案映射使用 TypeScript Record 类型，以便新增 TeachingPhase 枚举值时 tsc 自动报错提醒缺少映射。

### 子故事 3（单元测试框架）
作为开发者，我希望项目引入 jest 测试框架并为纯函数补充单元测试，以便代码变更有回归保障。

## 核心问题（灵魂拷问记录）

### Q1 真实需求在哪里？
真实需求不是"安装测试框架"或"切换模拟器"——这些是手段。真实需求是：**确保代码变更不会破坏已有功能，运行时验证能在真实设备上完成**。

行为证据：
- D-011 导致 UI 类 DoD 验证连续两次降级，无法确认阶段标签在真实设备上是否正确显示
- D-013 的三元链在扩展时易遗漏，如新增 P3_REVIEW 阶段时会静默显示"训练循环"
- D-014 无单元测试，审查官和 QA 师只能通过代码检查验证，缺乏自动化回归保障

### Q2 现状 workaround 成本？
当前 workaround 是"代码审查 + grep 验证"。成本：
- UI 功能缺乏运行时证据，审查和 QA 依赖逻辑推理而非实际验证
- 文案映射错误只有在运行时才会发现，tsc 无法拦截
- 纯函数修改后需要人工重新验证所有边界条件，耗时且易遗漏

### Q3 谁迫切需要？
**开发者自己**。后续 Phase（训练循环、成长页等）需要：
- 运行时验证能力（D-011 解决）
- TypeScript 类型安全保障（D-013 解决）
- 回归测试保障（D-014 解决）

### Q4 最小可付费版本？
- **环境切换**：Android Studio Emulator 配置 + API 连通性冒烟测试
- **文案映射优化**：phaseLabel 三元链改 Record<TeachingPhase, string>
- **单元测试框架**：引入 jest + jest-expo，为 validatePhaseTransition 补测试

砍掉：全量测试覆盖、复杂测试配置、其他债务偿还（D-001~D-010 保持现状）。

---

## In Scope（P0 必做）

### 1. 环境切换与 API 连通性验证
- 切换测试环境从 BlueStacks 到 Android Studio Emulator
- 完成 API 连通性冒烟测试：在 Emulator 中成功发送消息并接收 LLM 流式回复
- 将验证结果记录到 QA 报告中

### 2. phaseLabel 文案映射改为 lookup map
- 将 index.tsx 中的三元表达式链改为 `Record<TeachingPhase, string>` lookup map
- 新增阶段时 tsc 报缺字段提醒
- 验证方式：新增测试用枚举值确认 tsc 报错

### 3. 引入 jest 测试框架
- 安装 jest + jest-expo + @types/jest
- 配置 jest.config.js（或 jest.config.ts）
- 配置 package.json scripts（test / test:watch）

### 4. 为纯函数补充单元测试
- 为 `validatePhaseTransition` 创建 `.test.ts` 文件
- 覆盖 9 种迁移组合（P0→P0、P0→P1、P0→P2、P1→P0、P1→P1、P1→P2、P2→P0、P2→P1、P2→P2）
- 覆盖非法输入边界（undefined、null、非 TeachingPhase 字符串）

---

## Out of Scope（明确不做）

1. **偿还其他技术债务**：D-001~D-010（除 D-013/D-014）保持现状，不处理
2. **全量测试覆盖**：只为 validatePhaseTransition 补测试，不覆盖其他函数
3. **集成测试/E2E 测试**：不引入 Detox 或其他 E2E 框架
4. **mock 环境搭建**：不搭建完整的 mock 服务或测试桩
5. **CI/CD 测试流水线**：不配置 GitHub Actions 或其他 CI 测试
6. **其他纯函数测试**：不为 diagnosis-parser、skill-dispatcher 等其他纯函数补测试（推后续 Phase）
7. **Android Studio Emulator 性能优化**：不做 GPU 加速、快照优化等配置
8. **BlueStacks 网络问题排查**：直接切换到 Android Studio Emulator，不修复 BlueStacks

---

## 验收标准（DoD）

### 环境切换（2 条）

**DoD-1：Android Studio Emulator 配置完成**
- Emulator 可启动并连接到 ADB
- `adb devices` 显示 emulator-xxx 设备
- 验证方式：运行 `adb devices` 确认设备列表

**DoD-2：API 连通性冒烟测试通过**
- 在 Emulator 中成功发送消息并接收 LLM 流式回复
- 消息完整显示在 UI 中
- 验证方式：手动操作或 logcat 确认

### 文案映射优化（2 条）

**DoD-3：phaseLabel 使用 Record 类型**
- index.tsx 中 phaseLabel 映射使用 `Record<TeachingPhase, string>`
- 删除三元表达式链
- 验证方式：grep 确认无三元表达式；代码检查 Record 定义

**DoD-4：新增阶段时 tsc 报错提醒**
- 当新增 TeachingPhase 枚举值时，Record 定义缺失对应字段导致 tsc 报错
- 验证方式：临时新增枚举值确认 tsc 报错

### 测试框架（3 条）

**DoD-5：jest + jest-expo 安装完成**
- package.json 中存在 jest、jest-expo、@types/jest 依赖
- 验证方式：运行 `npm list jest jest-expo` 确认版本

**DoD-6：jest 配置完成**
- 存在 jest.config.js 或 jest.config.ts
- package.json scripts 中存在 test 命令
- 验证方式：读取配置文件；运行 `npm test -- --help` 确认

**DoD-7：validatePhaseTransition 单元测试通过**
- 存在 `src/services/phase-validator.test.ts`
- 测试覆盖 9 种迁移组合 + 非法输入边界
- 运行 `npm test` 全部通过
- 验证方式：运行 `npm test` 查看结果

### 集成（2 条）

**DoD-8：tsc 编译 0 错误**
- `npx tsc --noEmit` 退出码 0
- 验证方式：运行 tsc

**DoD-9：测试文件不影响生产构建**
- `.test.ts` 文件不被 Metro bundler 打包进 APK
- 验证方式：构建 APK 确认包体积无异常增加

### 安全与性能（1 条）

**DoD-10：测试框架不引入生产依赖**
- jest 及其依赖仅在 devDependencies 中
- 验证方式：检查 package.json

---

## 技术约束

1. **使用 jest-expo**：Expo 项目标准测试框架，与 Expo 52 兼容
2. **测试文件命名**：`.test.ts` 后缀，放置在被测文件同级目录
3. **不修改 DB schema**：本 Phase 不涉及数据层改动
4. **不修改 UI 功能**：仅优化文案映射方式，不改变 UI 呈现效果

---

## 风险

### R1：jest-expo 与 Expo 52 兼容性
- **风险**：jest-expo 版本与 Expo 52 不兼容
- **缓解**：安装与 Expo SDK 版本匹配的 jest-expo（如 jest-expo@52）
- **接受度**：P0 可接受安装问题，需在 plan 阶段确认版本

### R2：Emulator 启动失败或性能差
- **风险**：Android Studio Emulator 启动慢或无法启动
- **缓解**：使用已有的 Android Studio JBR 作为 JAVA_HOME；确保 VT-x 启用
- **接受度**：环境配置问题，可通过调整配置解决

### R3：API 配置未迁移到 Emulator
- **风险**：SecureStore 中的 API 配置是设备特定的，切换到 Emulator 后需重新配置
- **缓解**：在 Emulator 中重新配置 API key / baseUrl / model
- **接受度**：手动操作，QA 阶段完成

---

**签名**：产品官 / 2026-07-12
