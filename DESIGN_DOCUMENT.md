# ACPBuddy 项目设计文档

## 1. 项目概述

ACPBuddy 是一个 ACP（敏捷认证专家）考试学习辅助工具，提供用户认证、学习进度追踪、错题管理和历史记录等功能。

### 1.1 核心功能
- 用户认证系统（登录/注销）
- 学习进度追踪
- 错题本管理
- 考试历史记录
- 设备管理（多设备登录支持）

## 2. 架构设计

### 2.1 整体架构

```mermaid
sequenceDiagram
    participant Client as 前端
    participant Server as 后端 API
    participant DB as 数据库
    
    Client->>Server: 登录请求 (phone, password, deviceId)
    Server->>DB: 验证用户凭据
    DB-->>Server: 返回用户信息
    Server->>DB: 生成/更新设备令牌
    Server-->>Client: 返回令牌和用户信息
    
    Client->>Server: 获取题目列表
    Server->>DB: 读取题目数据
    DB-->>Server: 返回题目数据
    Server-->>Client: 返回题目列表
    
    Client->>Server: 保存答题进度
    Server->>DB: 更新进度记录
    DB-->>Server: 确认保存
    Server-->>Client: 返回成功
    
    Client->>Server: 获取错题本
    Server->>DB: 读取错题记录
    DB-->>Server: 返回错题数据
    Server-->>Client: 返回错题列表
    
    Client->>Server: 获取历史记录
    Server->>DB: 读取历史数据
    DB-->>Server: 返回历史记录
    Server-->>Client: 返回历史列表
```

### 2.2 模块职责

| 模块 | 职责 |
|------|------|
| 认证模块 | 处理用户登录、注销和令牌验证 |
| 数据库模块 | 管理数据库初始化、表结构和数据操作 |
| API 客户端 | 封装前端API调用 |
| 类型定义 | 定义数据结构和接口 |
| 前端组件 | 提供用户界面和交互体验 |
| API 路由 | 处理后端请求 |

## 3. 数据设计

### 3.1 数据结构

#### 3.1.1 核心数据模型

**题目**
- id: 唯一标识
- question: 题目内容
- options: 选项列表
- answer: 正确答案
- answer_text: 答案解析（可选）
- source: 来源试卷
- type: 题目类型（单选题/多选题）

**用户**
- id: 唯一标识
- phone: 手机号
- role: 用户角色
- created_at: 创建时间

**设备**
- id: 唯一标识
- user_id: 关联用户ID
- device_id: 设备标识
- device_type: 设备类型
- device_name: 设备名称
- token: 认证令牌
- last_active: 最后活跃时间
- created_at: 创建时间

**学习进度**
- question_id: 题目ID
- selected: 选中的答案
- correct: 是否正确
- answered: 是否已答题

**错题本**
- paperName: 试卷名称
- source: 来源
- questionId: 题目ID
- question: 题目内容
- options: 选项列表
- answer: 正确答案
- answer_text: 答案解析（可选）
- type: 题目类型
- userAnswer: 用户答案

**历史记录**
- paperName: 试卷名称
- total: 总题数
- correct: 正确题数
- wrong: 错误题数
- unanswered: 未答题数
- score: 得分
- scoredAt: 记录时间

#### 3.1.2 数据库表结构

**users 表**
| 字段名 | 数据类型 | 约束 | 描述 |
|-------|---------|------|------|
| id | TEXT | PRIMARY KEY | 用户ID |
| phone | TEXT | UNIQUE NOT NULL | 手机号 |
| password | TEXT | NOT NULL | 加密后的密码 |
| role | TEXT | DEFAULT 'user' | 用户角色 |
| created_at | INTEGER | DEFAULT (strftime('%s', 'now')) | 创建时间 |

**devices 表**
| 字段名 | 数据类型 | 约束 | 描述 |
|-------|---------|------|------|
| id | TEXT | PRIMARY KEY | 设备记录ID |
| user_id | TEXT | NOT NULL | 用户ID |
| device_id | TEXT | NOT NULL | 设备标识 |
| device_type | TEXT | NOT NULL | 设备类型 |
| device_name | TEXT | | 设备名称 |
| token | TEXT | | 认证令牌 |
| last_active | INTEGER | DEFAULT (strftime('%s', 'now')) | 最后活跃时间 |
| created_at | INTEGER | DEFAULT (strftime('%s', 'now')) | 创建时间 |

**progress 表**
| 字段名 | 数据类型 | 约束 | 描述 |
|-------|---------|------|------|
| id | TEXT | PRIMARY KEY | 进度记录ID |
| user_id | TEXT | NOT NULL | 用户ID |
| paper_name | TEXT | NOT NULL | 试卷名称 |
| question_id | TEXT | NOT NULL | 题目ID |
| selected | TEXT | | 选中的答案 |
| correct | INTEGER | | 是否正确 |
| answered_at | INTEGER | DEFAULT (strftime('%s', 'now')) | 答题时间 |

**wrong_notebook 表**
| 字段名 | 数据类型 | 约束 | 描述 |
|-------|---------|------|------|
| id | TEXT | PRIMARY KEY | 错题记录ID |
| user_id | TEXT | NOT NULL | 用户ID |
| paper_name | TEXT | NOT NULL | 试卷名称 |
| question_id | TEXT | NOT NULL | 题目ID |
| question | TEXT | | 题目内容 |
| options | TEXT | | 选项（JSON字符串） |
| answer | TEXT | | 正确答案 |
| answer_text | TEXT | | 答案解析 |
| type | TEXT | | 题目类型 |
| user_answer | TEXT | | 用户答案 |
| added_at | INTEGER | DEFAULT (strftime('%s', 'now')) | 添加时间 |

**history 表**
| 字段名 | 数据类型 | 约束 | 描述 |
|-------|---------|------|------|
| id | TEXT | PRIMARY KEY | 历史记录ID |
| user_id | TEXT | NOT NULL | 用户ID |
| paper_name | TEXT | NOT NULL | 试卷名称 |
| total | INTEGER | | 总题数 |
| correct | INTEGER | | 正确题数 |
| wrong | INTEGER | | 错误题数 |
| unanswered | INTEGER | | 未答题数 |
| score | INTEGER | | 得分 |
| scored_at | INTEGER | DEFAULT (strftime('%s', 'now')) | 记录时间 |

### 3.2 数据流程

1. **用户登录**：
   - 前端提交手机号和密码
   - 后端验证用户凭据
   - 后端生成设备令牌并存储
   - 前端保存令牌

2. **获取题目**：
   - 前端请求题目列表
   - 后端读取题目数据
   - 后端返回题目列表

3. **保存进度**：
   - 前端提交答题结果
   - 后端验证令牌
   - 后端更新进度记录
   - 后端检查是否为错题，若是则添加到错题本

4. **获取错题本**：
   - 前端请求错题列表
   - 后端验证令牌
   - 后端读取错题记录
   - 后端返回错题列表

5. **获取历史记录**：
   - 前端请求历史记录
   - 后端验证令牌
   - 后端读取历史记录
   - 后端返回历史列表

## 4. 功能实现

### 4.1 用户认证

#### 4.1.1 登录流程

1. 前端提交登录表单（手机号、密码）
2. 后端验证用户凭据
3. 后端生成设备令牌
4. 后端存储设备信息
5. 后端返回令牌和用户信息
6. 前端保存令牌

#### 4.1.2 设备管理

- 前端生成设备ID并存储
- 登录时提交设备ID
- 后端为每个设备生成独立令牌
- 支持多设备登录，同类型设备会踢掉旧设备

### 4.2 学习进度追踪

#### 4.2.1 进度保存

1. 前端提交答题结果
2. 后端验证令牌
3. 后端更新进度记录
4. 后端返回成功

#### 4.2.2 进度获取

- 进入试卷时获取已保存的进度
- 显示已答题目的状态
- 支持继续上次答题

### 4.3 错题本管理

#### 4.3.1 错题收集

- 答题错误时自动添加到错题本
- 存储题目详情、用户答案和正确答案
- 按添加时间倒序排列

#### 4.3.2 错题查看

- 显示所有错题列表
- 展示题目内容、用户答案和正确答案
- 支持重新练习错题

### 4.4 历史记录

#### 4.4.1 记录生成

- 完成试卷时自动生成历史记录
- 计算得分、正确率等统计信息
- 存储答题时间

#### 4.4.2 历史查看

- 显示历史记录列表
- 按时间倒序排列
- 展示每次考试的得分和统计信息

## 5. 核心API设计

### 5.1 认证API

- **POST /api/auth/login**：处理登录请求
  - 请求参数：phone, password, deviceId
  - 返回：token, user信息

- **POST /api/auth/logout**：处理注销请求
  - 请求参数：无（使用Authorization header）
  - 返回：成功状态

### 5.2 题目API

- **GET /api/questions**：获取题目列表
  - 请求参数：无
  - 返回：题目列表

### 5.3 进度API

- **POST /api/progress**：保存答题进度
  - 请求参数：paperName, questionId, selected, correct
  - 返回：成功状态

- **GET /api/progress/[paperName]**：获取指定试卷的进度
  - 请求参数：paperName（路径参数）
  - 返回：进度记录

### 5.4 错题本API

- **GET /api/wrong**：获取错题本
  - 请求参数：无
  - 返回：错题列表

### 5.5 历史API

- **GET /api/history**：获取历史记录
  - 请求参数：无
  - 返回：历史记录列表

## 6. 安全性

### 6.1 密码安全

- 密码加密存储
- 密码哈希加盐处理
- 防止密码明文存储

### 6.2 认证安全

- 基于令牌的认证系统
- 设备令牌独立管理
- 令牌过期处理

### 6.3 数据安全

- 敏感数据加密存储
- 防止SQL注入攻击
- 输入验证和清理

## 7. 业务逻辑

### 7.1 用户认证逻辑

1. 验证用户凭据
2. 生成设备令牌
3. 存储设备信息
4. 处理设备冲突（同类型设备踢掉旧设备）

### 7.2 进度管理逻辑

1. 保存答题进度
2. 检查是否为错题
3. 若为错题，添加到错题本
4. 计算并更新统计信息

### 7.3 错题本逻辑

1. 收集错题
2. 存储错题详情
3. 按时间排序
4. 提供错题查询

### 7.4 历史记录逻辑

1. 完成试卷时生成记录
2. 计算得分和统计信息
3. 存储历史记录
4. 按时间倒序查询

## 8. 部署与维护

### 8.1 部署考虑

1. 数据库备份策略
2. 数据迁移方案
3. 服务启动配置

### 8.2 维护建议

- 定期备份数据库
- 监控应用性能和错误
- 及时更新依赖
- 定期清理过期数据

## 9. 扩展与未来规划

### 9.1 潜在扩展功能

- 数据备份和恢复功能
- 用户设置和个性化选项
- 更多学习辅助功能
- 数据统计和分析功能
- 社交分享功能

### 9.2 架构扩展

- 支持更复杂的用户权限系统
- 实现数据同步和备份
- 优化多设备协同

## 10. 总结

ACPBuddy 项目是一个功能完整的 ACP 考试学习辅助工具，提供了用户认证、学习进度追踪、错题管理和历史记录等核心功能。本设计文档详细说明了项目的架构设计、数据结构、功能实现和业务逻辑，为使用其他技术栈复刻核心后端逻辑提供了完整的参考。