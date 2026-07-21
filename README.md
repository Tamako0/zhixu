# 知序 · K9 知识星图

知序是一个面向中国 K9（一年级至九年级）学习场景的三维知识导航 Web 应用。项目以语文、数学、英语三大主科为首期范围，通过 3D 星图、完整知识清单、知识点推荐题和 AI 学习问答，帮助学生从“看到知识结构”逐步进入“理解知识点并练习”。

项目使用 Next.js App Router 与 TypeScript 构建。首屏知识点由服务端渲染，Three.js 场景只在浏览器按需加载；学科网签名和豆包 API Key 始终保留在服务端。

> 当前项目是学习产品原型与技术演示，不替代学校教材、教师指导或正式考试评价。学科网内容的展示、缓存与分发应遵守账号权限和实际商务授权。

## 面向对象

- **K9 学生**：按学科和年级浏览知识结构、查看知识点说明与推荐练习，并向 AI 追问解题思路。
- **家长与教师**：用可视化方式了解某个年级的知识范围，辅助讲解、预习和复习。
- **教育产品设计者**：验证“知识图谱 + 题库 + AI 助教”的交互形态与信息架构。
- **前端与全栈开发者**：参考 Next.js SSR、Three.js、第三方 OpenAPI 和 SSE 流式 AI 的分层集成方式。

## 主要功能

### 1. 3D 知识星图

- 覆盖语文、数学、英语和一年级至九年级。
- 年级在垂直方向由低到高排列，并采用“年级 → 知识分类 → 知识点”的渐进式结构。
- 支持旋转、缩放、平移、移动端竖向滑动和显式重置视角。
- 点击年级节点先展示收起状态的知识分类，再点击分类节点展开对应知识点；多个年级分支可以同时保留。
- 节点间距会按分类数量、已展开分支数和知识点密度动态外扩，并使用稳定的多环纵深布局减少遮挡。
- 桌面端默认每年级取得最多 60 个精选知识点；移动端只保留一个展开分类且最多渲染 24 个知识点。

### 2. 完整知识清单

- 按教材映射后的学科网知识体系展示完整树形结构。
- 支持搜索、展开全部、收起全部和知识点数量统计。
- 点击可学习知识点时，与右侧知识详情和推荐题联动。
- 首次进入清单视图时按需加载，避免拖慢首页首屏。

### 3. 知识点与推荐题

- 显示知识点名称、说明、知识路径和数据来源。
- 点击知识点后，按需调用学科网推荐题接口。
- 展示题干、题型、难度、选项、答案、解析和安全图片。
- 上游 HTML 在服务端转换为纯文本，只允许可信的学科网 HTTPS 图片地址。

### 4. AI 学习问答

- 使用豆包 Ark Chat Completions 接口，回答按 SSE 实时流式返回。
- 自动携带当前学科、年级和可选知识点上下文。
- 支持停止生成、清空会话、上下文快捷问题和会话内缓存。
- 回答支持 GitHub Flavored Markdown、代码块、表格与 LaTeX 数学公式。
- 流式渲染期间会稳定未闭合代码围栏，并按动画帧合并更新，降低高频重渲染。

### 5. 数据安全与可靠性

- 浏览器只调用本项目的 `/api/*`，不会直接接触供应商密钥。
- Route Handler 统一完成参数校验、请求体限制、限流和错误映射。
- 学科网调用包含签名、超时、响应结构校验、分层缓存和短暂失败冷却。
- AI 历史记录、总字符数、单条长度、上下文和知识点归属都会在服务端重新校验。
- 默认不静默降级到演示数据；只有显式配置 `XKW_DATA_MODE=demo` 才启用本地样例。

## 技术栈

| 层级 | 技术 | 作用 |
| --- | --- | --- |
| Web 框架 | Next.js 14 App Router | 动态 SSR、Server Component、Route Handler |
| UI | React 18 | 页面组件、交互状态与客户端水合 |
| 语言 | TypeScript 5 | 领域类型、API 契约和严格类型检查 |
| 样式 | Tailwind CSS 3、PostCSS、Autoprefixer | 响应式布局、设计令牌与组件样式 |
| 3D | Three.js、React Three Fiber、Drei | 3D 场景、相机控制、星空、连线与 HTML 标签 |
| 富文本 | react-markdown、remark-gfm、remark-math | Markdown 与数学语法解析 |
| 数学公式 | KaTeX、rehype-katex | 行内公式与块级公式渲染 |
| 内容数据 | 学科网官方 OpenAPI | 教材版本、章节、知识树和推荐题 |
| AI | 火山方舟豆包 Chat Completions | 带课程上下文的流式学习问答 |
| 缓存 | Next.js `unstable_cache`、会话内 `Map` | 服务端上游缓存和客户端知识树/对话复用 |
| 测试 | Node.js Test Runner、TypeScript | 学科网签名固定向量与类型检查 |

## 运行架构

```text
浏览器
  ├── React 页面、知识树、3D 星图、Markdown/KaTeX
  └── 只请求本站 /api/*
             │
             ▼
Next.js 服务端
  ├── 首页动态 SSR
  ├── 参数校验、限流、缓存与错误映射
  ├── 学科网签名和教材映射
  └── 豆包 SSE 安全转发
             │
             ├── 学科网 OpenAPI
             └── 火山方舟 Ark API
```

完整的页面组件、状态边界、数据流和供应商适配架构见 [技术架构文档](./docs/ARCHITECTURE.md)。维护本项目时可使用项目级 Skill：[point3d-maintainer](./.agents/skills/point3d-maintainer/SKILL.md)。

## 本地开发

### 环境要求

- Node.js 20 LTS 或更高版本
- npm 10 或兼容版本
- 可用的学科网 OpenAPI 凭据（实时数据模式）
- 可用的火山方舟 API Key（AI 问答）

### 启动步骤

```bash
npm install
cp .env.example .env.local
npm run dev
```

访问 `http://localhost:3000`。

默认数据模式是 `xueke`。如果没有配置学科网凭据，页面会显示“未配置”，不会用本地数据伪装为实时数据。离线开发时可以在 `.env.local` 中明确设置：

```dotenv
XKW_DATA_MODE=demo
```

### 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动 Next.js 开发服务 |
| `npm run build` | 执行生产构建，同时验证服务端和客户端边界 |
| `npm run start` | 启动已构建的生产服务 |
| `npm run typecheck` | 运行 TypeScript 严格类型检查 |
| `npm run test:xueke` | 编译并运行学科网签名测试 |

## 环境变量

所有密钥必须只写入 `.env.local` 或部署平台的服务端环境变量。不要使用 `NEXT_PUBLIC_*`，也不要把真实值提交到版本库。

### 学科网 OpenAPI

```dotenv
XKW_DATA_MODE=xueke
XKW_APP_ID=你的_App_ID
XKW_APP_SECRET=你的_App_Secret
XKW_API_BASE_URL=https://openapi.xkw.com
XKW_REQUEST_TIMEOUT_MS=12000
XKW_MAX_POINTS_PER_GRADE=60
XKW_VERSION_IDS={}
```

`XKW_VERSION_IDS` 用于固定教材版本，避免上游默认排序变化：

```dotenv
XKW_VERSION_IDS={"1":539,"3:1":456,"11":101}
```

- `course_id`：该课程的默认版本。
- `course_id:grade_id`：覆盖指定年级。
- K9 课程 ID：小学语数英为 `1/2/3`，初中语数英为 `10/11/12`。
- 年级 ID：`1–9`。

项目不会直接按整棵课程树猜测年级，而是按以下官方数据关系筛选：

```text
课程 + 年级
  → 教材版本
  → 上下册教材
  → 教材章节
  → 章节/知识点映射
  → 课程知识树中的有效节点
```

### 豆包 AI

```dotenv
DOUBAO_API_KEY=你的_Ark_API_Key
DOUBAO_API_BASE_URL=https://ark.cn-beijing.volces.com/api/v3
DOUBAO_MODEL_OR_ENDPOINT=doubao-seed-evolving
DOUBAO_REQUEST_TIMEOUT_MS=60000
DOUBAO_THINKING_MODE=disabled
```

`DOUBAO_MODEL_OR_ENDPOINT` 可以填写模型 ID 或方舟控制台创建的 `ep-...` 推理接入点。默认关闭深度思考以缩短首字等待时间；复杂推理场景可设为 `enabled`。

## 本站 API

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| `GET` | `/api/knowledge?subject=math&grade=8` | 当前年级精选知识点 |
| `GET` | `/api/knowledge/tree?subject=math&grade=8` | 当前教材映射的完整知识树 |
| `GET` | `/api/questions/:nodeId` | 指定知识点的推荐题 |
| `GET` | `/api/ai/chat` | AI 配置状态和公开模型名称 |
| `POST` | `/api/ai/chat` | 流式 AI 学习问答 |

`nodeId` 是项目内部的知识点复合标识，不是目录名的业务概念。学科网节点格式为：

```text
xueke:<courseId>:<grade>:<externalId>
```

例如动态路由目录 `app/api/questions/[nodeId]/route.ts` 表示请求路径中的这一段由实际知识点 ID 替换。

## 项目目录

```text
app/                 Next.js 页面、全局样式和服务端 API
components/          页面容器、功能组件和展示组件
hooks/               客户端请求生命周期与领域交互状态
lib/api/             浏览器访问本站 API 的统一客户端
lib/domain/          跨层领域校验
lib/server/          Route Handler 共用的服务端能力
lib/xueke/           学科网配置、签名、请求、映射与缓存编排
lib/doubao/          豆包配置、提示词、上游流和安全转发
types/               跨前后端共享的领域类型
data/                显式 demo 模式的本地样例
docs/                技术架构文档
.agents/skills/      随项目维护的 Codex Skill
tests/               确定性测试
```

## 数据与缓存策略

- 首屏默认由服务端获取八年级数学精选知识点并渲染。
- 精选知识点、教材映射和完整知识树缓存 6 小时。
- 推荐题缓存 30 分钟。
- 上游失败后，同一学科年级短暂冷却 30 秒，避免故障期间连续冲击供应商。
- 完整知识树在浏览器页面会话内缓存；切换视图不会重复请求。
- 浏览器请求本站 API 默认使用 `no-store`，服务端仍可复用受控的上游缓存。

## 安全说明

- 不要提交 `.env.local`、真实 API Key、App Secret 或生产接入点。
- 已经通过聊天、截图、日志或版本库暴露过的密钥应立即在供应商控制台轮换。
- 推荐题接口会验证知识点确实属于当前教材映射，避免将任意外部 ID 当作上游查询参数。
- 当前限流存储在单个 Node.js 进程内，只适合原型和单实例部署。多实例生产环境应替换为 Redis、KV 或平台级限流。
- 当前 AI 会话只保存在浏览器内存中，没有账号、数据库和跨设备同步能力。

## 当前边界

- 只覆盖语文、数学和英语，最高到九年级。
- 学科网教材版本默认按名称和排序启发式选择；正式环境建议固定授权版本 ID。
- 星图的每个年级分支展示精选知识点，完整范围以“知识清单”为准。
- 学习掌握度没有接入用户数据；学科网节点会显示“尚无学习记录”。
- 没有登录、用户画像、学习历史、错题本和持久化数据库。
- 第三方内容和模型结果均可能变化，正式教学使用前应由教师或内容团队复核。

## 外部接口参考

- [学科网知识树](https://s.apifox.cn/2ce0a407-a1d0-4293-a270-d721bf0b9cae/api-78071301)
- [学科网教材](https://s.apifox.cn/2ce0a407-a1d0-4293-a270-d721bf0b9cae/api-78070319)
- [学科网章节知识点映射](https://s.apifox.cn/2ce0a407-a1d0-4293-a270-d721bf0b9cae/api-78071375)
- [学科网知识点推荐题](https://s.apifox.cn/2ce0a407-a1d0-4293-a270-d721bf0b9cae/api-77952873)
- [火山方舟 Chat API](https://api.volcengine.com/api-docs/view?action=ChatCompletions&serviceCode=ark&version=2024-01-01)
