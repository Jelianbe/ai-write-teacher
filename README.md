# 月笙写作教练 (YueSheng Writing Coach)

一款移动端 AI 写作教练应用，以对话为核心交互方式，帮助轻量写作爱好者发现写作问题、掌握改进方法、追踪成长轨迹。

不只是"改作文"的工具，而是一位耐心的、永远在线的写作伙伴——能诊断问题、能拆解练习、能鼓励进步。

## 功能特性

- **AI 对话诊断**：写完一段或一篇后，提交诊断即可获得写作问题的详细分析
- **症候教学系统**：基于 19 种写作症候的知识库，提供针对性的教学建议和练习
- **渐进式训练**：根据症候难度分级训练（表达类 3 轮 / 结构类 5 轮 / 深层类 5 轮）
- **能力成长画像**：追踪写作能力的变化轨迹，可视化成长过程
- **离线写作**：支持离线写作与草稿自动保存，联网后自动同步
- **多模型支持**：兼容 DeepSeek、Kimi、通义千问、智谱 GLM、OpenRouter、OpenAI、Groq 等 OpenAI 兼容端点

## 技术栈

- **框架**：React Native + Expo（Android）
- **语言**：TypeScript
- **数据库**：SQLite（expo-sqlite），开启外键约束
- **安全存储**：expo-secure-store（API Key 加密存储）
- **状态管理**：Zustand
- **测试**：Jest + React Native Testing Library
- **代码质量**：ESLint + Prettier + TypeScript 严格模式 + Husky pre-commit hooks

## 前提条件

- Node.js >= 18
- JDK 17
- Android SDK（通过 Android Studio 或独立安装）
- 一个支持的 LLM API Key（如 DeepSeek、智谱 GLM 等）

## 安装

```bash
# 克隆仓库
git clone https://github.com/YueSheng/yuesheng-android.git
cd yuesheng-android

# 安装依赖
npm install

# 配置 Android SDK 路径
# 编辑 android/local.properties，设置 sdk.dir 路径
# 示例：sdk.dir=D:\\Android\\Sdk
```

## 运行

```bash
# 启动 Metro 开发服务器
npm start

# 在模拟器或真机上运行（Debug 模式）
npm run android

# 构建 Release APK
cd android
./gradlew assembleRelease
# 产物路径：android/app/build/outputs/apk/release/app-release.apk
```

## 配置 API Key

API Key 在应用内配置，无需环境变量：

1. 启动应用后进入 **设置** 页面
2. 选择 LLM 厂商预设（如 DeepSeek、智谱 GLM 等）
3. 输入对应的 API Key
4. API Key 通过 `expo-secure-store` 加密存储在设备本地

### 支持的 LLM 厂商

| 厂商 | 端点 | 建议模型 | 获取 API Key |
|------|------|----------|-------------|
| DeepSeek | api.deepseek.com/v1 | deepseek-chat | platform.deepseek.com |
| Kimi (Moonshot) | api.moonshot.cn/v1 | moonshot-v1-32k | platform.moonshot.cn |
| 通义千问 | dashscope.aliyuncs.com | qwen-plus | 阿里云百炼控制台 |
| 智谱 GLM | open.bigmodel.cn | glm-4-flash | open.bigmodel.cn（有免费额度） |
| OpenRouter | openrouter.ai/api/v1 | deepseek/deepseek-chat | openrouter.ai |
| OpenAI | api.openai.com/v1 | gpt-4o-mini | platform.openai.com |
| Groq | api.groq.com/openai/v1 | llama-3.3-70b-versatile | console.groq.com |

## 项目结构

```
src/
├── app/              # 页面组件（书架、章节编辑、对话、设置等）
├── components/       # 可复用 UI 组件
├── config/           # 配置常量（模型预设、共享常量）
├── db/               # 数据库层（SQLite DAO、迁移）
├── services/         # 业务服务（LLM 客户端、聊天服务、诊断服务）
├── store/            # Zustand 状态管理
├── types/            # TypeScript 类型定义
└── utils/            # 工具函数
```

## 开发

```bash
# 类型检查
npm run typecheck

# 代码检查
npm run lint

# 运行测试
npm test

# 四闸验证（tsc + eslint + jest + 构建）
node scripts/run-gates.js
```

### Pre-commit Hooks

项目使用 Husky 管理的 pre-commit hooks，提交前自动执行：
- TypeScript 类型检查（0 错误）
- ESLint 代码检查（0 问题）
- Jest 相关测试通过

## 贡献

欢迎提交 Issue 和 Pull Request。请确保提交前通过四闸验证：

```bash
node scripts/run-gates.js
```

## License

[MIT](./LICENSE)
