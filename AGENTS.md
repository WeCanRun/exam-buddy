# ACPBuddy 项目配置指南

## 项目概述

**项目类型：Web应用**

ACPBuddy 是一个基于 SvelteKit 的 ACP（敏捷认证专家）考试学习辅助工具，提供用户认证、学习进度追踪、错题管理和历史记录等功能。

**核心功能：**

- 用户认证系统（登录/注销）
- 学习进度追踪
- 错题本管理
- 考试历史记录
- 设备管理（多设备登录支持）

**技术栈：**

- Svelte 5 + SvelteKit
- TypeScript
- TailwindCSS
- SQL.js (嵌入式SQLite数据库)
- bcryptjs (密码加密)
- jsonwebtoken (JWT认证)
- uuid (唯一ID生成)

**架构说明：**

- 前端：Svelte 5 组件化开发
- 后端：SvelteKit 服务器端路由
- 数据库：嵌入式 SQLite (SQL.js)
- 认证：基于令牌的设备认证系统

## 开发命令

### 安装依赖

```bash
npm install
```

### 启动开发服务器

```bash
npm run dev

# 启动服务器并在新浏览器标签页打开
npm run dev -- --open
```

### 构建生产版本

```bash
npm run build
```

### 预览生产构建

```bash
npm run preview
```

### 类型检查

```bash
npm run check

# 监视模式
npm run check:watch
```

## 项目结构

```
├── src/
│   ├── lib/              # 共享代码和工具
│   │   ├── server/       # 服务器端代码
│   │   │   ├── auth.ts   # 认证逻辑
│   │   │   └── db.ts     # 数据库操作
│   │   ├── api.ts        # API 客户端
│   │   ├── stores.ts     # Svelte 存储
│   │   └── types.ts      # 类型定义
│   ├── routes/           # 路由和API端点
│   │   ├── api/          # API 路由
│   │   │   ├── auth/     # 认证相关API
│   │   │   ├── progress/ # 进度相关API
│   │   │   ├── wrong/    # 错题本API
│   │   │   └── history/  # 历史记录API
│   │   ├── +layout.svelte # 根布局
│   │   └── +page.svelte  # 首页
│   ├── data/             # 数据库文件
│   └── app.html          # 应用入口HTML
├── data/                 # 数据库文件（生产环境）
├── package.json          # 项目配置和依赖
├── svelte.config.js      # Svelte 配置
└── vite.config.ts        # Vite 配置
```

**核心模块职责：**

- **auth.ts**: 处理用户认证、设备识别和令牌验证
- **db.ts**: 管理数据库初始化、表结构和各类数据操作
- **API 路由**: 提供后端接口，处理前端请求
- **前端组件**: 提供用户界面和交互体验

## 代码规范

### 命名约定

- **文件命名**: 使用小写字母和连字符，如 `auth.ts`、`+server.ts`
- **变量命名**: 使用驼峰命名法，如 `userId`、`deviceType`
- **函数命名**: 使用驼峰命名法，如 `getAuthFromRequest`、`saveProgress`
- **类命名**: 使用 Pascal 命名法，如 `AuthResult`
- **常量命名**: 使用大写字母和下划线，如 `JWT_SECRET`、`TOKEN_EXPIRY_MS`

### 风格要求

- 使用 TypeScript 严格模式
- 遵循 Svelte 组件最佳实践
- 使用 TailwindCSS 进行样式管理
- 代码缩进使用 2 个空格
- 行尾不使用分号
- 使用 ES 模块导入/导出语法

### 项目特有的编码标准

- **API 响应格式**: 统一使用 JSON 格式，包含 `success`、`data` 和 `error` 字段
- **数据库操作**: 所有数据库变更后必须调用 `saveDB()` 方法保存更改
- **认证流程**: 所有需要认证的 API 端点必须使用 `requireAuth` 函数验证令牌
- **错误处理**: 统一的错误处理机制，返回标准化的错误信息

## 测试策略

### 测试框架

项目使用 SvelteKit 内置的测试工具和 TypeScript 类型检查。

### 运行命令

```bash
# 类型检查
npm run check

# 构建测试
npm run build
```

### 覆盖率要求

- TypeScript 类型检查必须通过
- 构建过程必须无错误
- 代码提交前必须运行 `npm run check` 确保类型安全

## 环境配置

### 开发环境

- Node.js 18.0 或更高版本
- npm 9.0 或更高版本

### 环境变量

- `JWT_SECRET`: JWT 签名密钥，默认为 'acpbuddy-secret-key-2024'

### 数据库配置

- 使用嵌入式 SQLite 数据库（SQL.js）
- 数据库文件位于 `data/acpbuddy.db`
- 首次启动时会自动创建数据库和表结构

## 部署流程

1. 运行 `npm run build` 构建生产版本
2. 部署生成的 `build` 目录到目标服务器
3. 确保服务器环境已安装 Node.js 18.0+ 版本
4. 启动应用：`node build/index.js`

## 安全注意事项

⚠️ **重要安全提示**

- 生产环境必须设置安全的 `JWT_SECRET` 环境变量
- 密码使用 bcryptjs 加密存储
- 令牌有效期为 24 小时，过期后需要重新登录
- 数据库文件应定期备份

## 项目特色

- **嵌入式数据库**: 使用 SQL.js 实现无服务器数据库，简化部署
- **多设备支持**: 智能设备识别和管理，支持多设备登录
- **离线功能**: 本地数据库支持离线使用
- **响应式设计**: 适配 PC、平板和移动设备
- **实时进度追踪**: 实时保存学习进度，防止数据丢失

## 贡献指南

1. 克隆项目：`git clone <repository-url>`
2. 安装依赖：`npm install`
3. 启动开发服务器：`npm run dev`
4. 进行代码修改
5. 运行类型检查：`npm run check`
6. 提交代码：`git commit -m "描述你的修改"`
7. 推送代码：`git push`
8. 创建 Pull Request

## 已知问题

- 数据库文件大小会随着使用增长，需要定期清理
- 多设备同时登录可能会导致令牌冲突
- 离线模式下数据同步可能存在延迟

## 后续优化方向

- 实现数据备份和恢复功能
- 添加用户设置和个性化选项
- 优化数据库查询性能
- 增加更多学习辅助功能
- 实现数据统计和分析功能