# Plan: Phase 1.5 基础设施优先

## 元信息
- 日期：2026-07-12
- Agent：架构师
- 关联 spec：[phase1-5-infrastructure-spec.md](../specs/phase1-5-infrastructure-spec.md)
- 改动规模：2 修改 + 2 新建（约 80 行净增）
- 工作流：Full link（新功能，>100 行）

## 实现策略

Phase 1.5 分 3 步实现，2 修改 + 2 新建。

核心思路：
1. 环境切换：配置 Android Studio Emulator，完成 API 连通性冒烟测试
2. 文案映射优化：phaseLabel 三元链改 Record<TeachingPhase, string>
3. 测试框架：引入 jest + jest-expo，为 validatePhaseTransition 补单元测试

---

## 步骤详情

### 步骤 1：环境切换与 API 连通性验证（DoD-1/2）

**文件**：无代码文件改动（环境配置）

**操作**：
1. 确认 Android Studio Emulator 已安装（Android Studio 自带）
2. 创建虚拟设备（推荐 Pixel 7，API 34）
3. 启动 Emulator，等待设备就绪
4. `adb devices` 确认设备连接
5. 在 Emulator 中安装 APK（`npx expo run:android --device emulator-xxx` 或 `adb install -r`）
6. 在应用页配置 API key / baseUrl / model（SecureStore 设备特定）
7. 在对话页发送消息，确认流式回复正常
8. 记录验证结果到 QA 报告

**验证方式**：
- `adb devices` 输出含 emulator-xxx
- logcat 中可见 LLM 响应内容
- UI 中消息气泡正常显示

---

### 步骤 2：phaseLabel 文案映射改为 lookup map（DoD-3/4）

**文件**：`src/app/(tabs)/index.tsx`（修改）

**改动**：
1. 移除三元表达式链（当前 line 76-78）
2. 新增 lookup map 常量：
   ```typescript
   const PHASE_LABELS: Record<TeachingPhase, string> = {
     P0_ENGAGE: '建立投入',
     P1_WORLD: '暴露问题',
     P2_PRACTICE_LOOP: '训练循环',
   };
   ```
3. phaseLabel Text 改为：`{PHASE_LABELS[currentPhase]}`

**验证方式**：
- grep 确认无三元表达式（`?:` 模式）
- 代码检查 Record 定义完整
- 临时新增 TeachingPhase 枚举值确认 tsc 报错

---

### 步骤 3：引入 jest 测试框架（DoD-5/6/10）

**文件**：`package.json`（修改）、`jest.config.js`（新建）

**改动**：
1. `package.json`：
   - 安装依赖：`npm install --save-dev jest jest-expo @types/jest`
   - 新增 scripts：`"test": "jest", "test:watch": "jest --watch"`

2. `jest.config.js`：
   ```javascript
   module.exports = {
     preset: 'jest-expo',
     testMatch: ['**/*.test.ts', '**/*.test.tsx'],
     moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx'],
     moduleNameMapper: {
       '^@/(.*)$': '<rootDir>/src/$1',
     },
   };
   ```

**验证方式**：
- `npm list jest jest-expo @types/jest` 确认版本
- `npm test -- --help` 确认 jest 可运行

---

### 步骤 4：为 validatePhaseTransition 补充单元测试（DoD-7）

**文件**：`src/services/phase-validator.test.ts`（新建）

**测试内容**：
1. 合法迁移（5 种）：
   - 同阶段：P0→P0、P1→P1、P2→P2
   - 递进迁移：P0→P1、P1→P2
2. 不合法迁移（4 种）：
   - 跳级：P0→P2
   - 回退：P2→P0、P2→P1、P1→P0
3. 非法输入边界：
   - undefined、null、空字符串、非 TeachingPhase 字符串

**测试代码框架**：
```typescript
import { validatePhaseTransition } from './phase-validator';
import type { TeachingPhase } from '../types/db';

describe('validatePhaseTransition', () => {
  // 合法迁移测试
  it('should return true for same phase', () => { /* ... */ });
  it('should return true for P0 -> P1', () => { /* ... */ });
  it('should return true for P1 -> P2', () => { /* ... */ });

  // 不合法迁移测试
  it('should return false for P0 -> P2 (skip)', () => { /* ... */ });
  it('should return false for P2 -> P0 (regress)', () => { /* ... */ });
  // ...

  // 非法输入测试
  it('should return false for undefined', () => { /* ... */ });
  // ...
});
```

**验证方式**：
- 运行 `npm test` 全部通过（退出码 0）

---

## 文件清单

### 代码文件（3 个）

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 修改 | `src/app/(tabs)/index.tsx` | phaseLabel 三元链改 Record lookup map |
| 修改 | `package.json` | 新增 jest / jest-expo / @types/jest 依赖 + test scripts |
| 新建 | `jest.config.js` | jest 配置文件 |
| 新建 | `src/services/phase-validator.test.ts` | validatePhaseTransition 单元测试 |

### 环境配置（无代码改动）

| 操作 | 说明 |
|------|------|
| 配置 | Android Studio Emulator 虚拟设备 |
| 验证 | API 连通性冒烟测试 |

---

## 技术约束

1. **jest-expo 版本**：安装与 Expo SDK 52 匹配的版本（jest-expo@52）
2. **路径别名**：jest.config.js 中配置 `^@/(.*)$` 映射到 `<rootDir>/src/$1`，与 tsconfig 一致
3. **测试文件位置**：`.test.ts` 文件放置在被测文件同级目录（`src/services/`）
4. **不修改 Metro 配置**：测试文件通过 jest 处理，不影响 Metro bundler

---

## 风险与缓解

### R1：jest-expo 版本兼容性
- **缓解**：安装 jest-expo@52（与 Expo SDK 52 匹配）
- **验证**：`npm install jest-expo@52`

### R2：Emulator 启动问题
- **缓解**：使用 Android Studio JBR 作为 JAVA_HOME；确保系统满足 Emulator 要求（VT-x 启用）
- **验证**：`emulator -avd <device-name>` 手动启动

### R3：API 配置未迁移
- **缓解**：在 Emulator 中通过应用页重新配置 API 信息
- **验证**：logcat 确认配置读取成功

---

**签名**：架构师 / 2026-07-12
