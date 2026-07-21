# 知序技术架构

本文说明知序项目的运行时边界、页面组件拆分、状态归属、API 集成、缓存、安全策略和扩展约定。实现新功能前，应先确认它属于浏览器、Next.js 服务端还是外部供应商适配层，再沿既有依赖方向复用公共能力。

## 1. 架构目标

项目围绕以下目标设计：

1. **首屏可用**：核心知识点通过 Next.js 动态 SSR 返回，不要求用户等待浏览器二次请求后才能看到页面状态。
2. **交互隔离**：Three.js、完整知识树和 Markdown/KaTeX 等较重能力按视图加载，不扩大不相关页面的首始执行成本。
3. **密钥不出服务端**：学科网签名、豆包鉴权和系统提示词均在服务端完成。
4. **供应商可替换**：页面只依赖项目领域类型，不直接消费学科网或豆包的原始响应。
5. **失败透明**：实时数据失败时显示明确状态；除显式 demo 模式外，不用本地样例静默冒充真实数据。
6. **适合原型演进**：缓存、限流和会话先使用轻量实现，同时为后续 Redis、数据库和账号体系保留清晰替换点。

## 2. 系统上下文

```mermaid
flowchart LR
    U["K9 学生 / 家长 / 教师"] --> B["浏览器"]
    B -->|"页面与 /api/*"| N["Next.js 应用"]
    N -->|"签名请求"| X["学科网 OpenAPI"]
    N -->|"Bearer + SSE"| D["火山方舟豆包"]
    B --> W["Three.js / Markdown / KaTeX"]
```

浏览器和外部供应商之间没有直连。Next.js 既负责页面 SSR，也充当 Backend for Frontend（BFF），把供应商协议转换为稳定的项目协议。

## 3. 运行时与渲染边界

### 3.1 首页 SSR

```text
app/page.tsx（Server Component）
  → getInitialKnowledgePayload()
  → 默认加载八年级数学精选知识点
  → KnowledgeApp initialPayload
  → 浏览器水合并接管后续交互
```

首页使用 `dynamic = "force-dynamic"`，因为它依赖服务端环境变量和可能变化的上游数据。`initialPayload` 必须保持可序列化，不能包含类实例、函数、`Map` 或 `AbortController`。

### 3.2 客户端边界

以下能力必须运行在客户端：

- 学科、年级、视图、选中节点和详情抽屉交互。
- Three.js WebGL 场景与相机控制。
- 搜索键盘交互、完整树展开和页面会话缓存。
- SSE 数据流消费、停止生成和 Markdown 增量渲染。

`KnowledgeGraph` 使用 `next/dynamic({ ssr: false })`，避免服务端执行依赖 WebGL 和 DOM 的代码。`MarkdownMessage` 也在出现 AI 回答时才动态加载。

### 3.3 Node.js 服务端

所有 Route Handler 明确使用 Node.js runtime。原因包括：

- 学科网签名依赖 `node:crypto`。
- SSE 转发需要稳定的 Web Stream 支持。
- 服务端需要读取私有环境变量。
- 当前缓存和限流使用进程内状态或 Next.js 服务端缓存。

## 4. 页面与组件架构

### 4.1 组件树

```text
RootLayout
└── HomePage                         服务端首屏数据入口
    └── KnowledgeApp                 客户端页面编排
        ├── useKnowledgeTree         清单启用时加载完整树，供顶部搜索与清单共享
        ├── AppHeader                按当前视图搜索星图精选点或完整树
        ├── ContextBar               学科/年级选择
        ├── WorkspaceNavigation      星图/清单/AI 视图导航
        ├── GraphWorkspace           3D 视图状态层与工具栏
        │   └── KnowledgeGraph       Three.js 场景、节点和相机
        ├── KnowledgeList            完整知识树展示
        ├── QuestionPanel            知识详情和推荐题
        └── AiTutor                  AI 功能容器
            ├── AiChatMessage        单条消息与首 Token 等待状态
            │   └── MarkdownMessage  Markdown + GFM + LaTeX
            ├── AiComposer           快捷问题、输入和发送/停止
            └── AiContextPanel       当前课程上下文说明
```

### 4.2 组件职责

| 类型 | 代表文件 | 职责 |
| --- | --- | --- |
| 页面入口 | `app/page.tsx` | SSR 数据获取和可序列化 props 传递 |
| 页面编排 | `KnowledgeApp.tsx` | 组合视图、协调共享选中项和页面级状态 |
| 功能容器 | `AiTutor.tsx`、`GraphWorkspace.tsx` | 连接领域 Hook 与多个展示组件 |
| 领域 Hook | `hooks/*.ts` | 请求生命周期、取消、缓存、派生状态和领域交互 |
| 展示组件 | `components/ai/*`、`components/app/*` | 通过 props 渲染并回传用户事件 |
| 重型客户端模块 | `KnowledgeGraph.tsx`、`MarkdownMessage.tsx` | 按需加载 3D 或富文本能力 |

组件不应直接访问学科网、豆包或服务端环境变量。展示组件不应重新实现请求和缓存逻辑。

### 4.3 状态归属

| 状态 | 所属位置 | 设计原因 |
| --- | --- | --- |
| 当前学科、年级、精选知识点、加载状态 | `useKnowledgeWorkspace` | 星图、搜索、详情和 AI 共用 |
| 当前工作区视图、抽屉、顶部搜索、重置视角信号 | `KnowledgeApp` | 页面级组件协调 |
| 搜索下拉、键盘候选索引 | `AppHeader` | 顶部搜索局部交互 |
| 年级分支展开集合 | `GraphWorkspace` | 只影响星图视图；同学科切换年级时保留，切换学科时重置 |
| 分类展开集合、移动端渲染预算 | `KnowledgeGraph` | 星图局部交互；桌面允许多分类，移动端只保留一个分类并限制为 24 点 |
| 相机旋转、缩放、平移和移动端竖向偏移 | `KnowledgeGraph` | 高频临时状态，避免提升后导致全页重渲染 |
| 完整树、筛选、展开集合 | `KnowledgeApp` 中的 `useKnowledgeTree` | 顶部搜索与知识清单共享同一份完整树快照，仍只在进入清单时启用 |
| 推荐题加载状态 | `useRecommendedQuestions` | 跟随选中知识点生命周期 |
| AI 消息、输入、SSE、中止和会话缓存 | `useAiConversation` | 隔离流协议与复杂生命周期 |

原则是把状态放到所有消费者的最近公共父级，同时保留高频交互在最小组件边界内。

### 4.4 三个学习工作区

#### 知识星图

- 输入：当前学科已加载的全部年级节点、当前年级和选中 ID。
- 布局：年级主干沿 Y 轴从一年级到九年级递增；分类半径根据分类总数和已展开数动态外扩，具体知识点再按密度拆分为多环扇形，并增加纵深错层。
- 展开策略：保留九个年级节点和主干；年级展开后只显示收起的分类节点，用户点击分类后才渲染对应知识点。收起年级会清除其分类展开状态。
- 移动端预算：最多保留一个展开分类，并在所有可见年级中优先为当前年级分配最多 24 个知识点；桌面端默认每年级取得最多 60 个精选点。
- 交互：`OrbitControls` 保存拖动后的相机状态；只有显式重置才恢复默认相机。
- 性能：自适应间距是确定性布局，只在输入或展开集合变化时通过 `useMemo` 重算，不运行逐帧碰撞模拟；场景通过 `memo` 避免无关更新。

#### 知识清单

- 首次进入时请求当前学科/年级的完整知识树。
- 顶部搜索和清单统计复用同一个完整树快照，搜索数量与“完整树可学习知识点”数量保持一致。
- 模块级 `Map` 在当前页面会话中复用已加载树。
- 搜索使用 `useDeferredValue`，输入更新和递归过滤不阻塞同一优先级渲染。
- 搜索时强制展开匹配路径；普通浏览由 `expandedIds` 决定可见行。
- 长列表行使用 `content-visibility: auto` 降低屏外渲染成本。

#### AI 问答

- 会话按 `subjectId:grade` 隔离并缓存于浏览器内存。
- 选中知识点只提交 ID，服务端重新从授权知识树还原可信上下文。
- 每个 SSE delta 累积到完整答案，再通过 `requestAnimationFrame` 合并 React 状态更新。
- Markdown 禁止原始 HTML和任意协议链接；流式未闭合代码围栏只在渲染副本中补齐。

## 5. 前端数据流

### 5.1 切换学科或年级

```mermaid
sequenceDiagram
    participant C as ContextBar/GradeNode
    participant A as KnowledgeApp
    participant H as useKnowledgeWorkspace
    participant API as lib/api/knowledge
    participant R as /api/knowledge

    C->>A: onChange(subject, grade)
    A->>H: selectContext(...)
    H->>H: 中止旧请求并先更新界面上下文
    alt 会话中已有同来源数据
        H->>H: 直接复用已有节点
    else 未命中
        H->>API: fetchKnowledgePoints(signal)
        API->>R: GET
        R-->>API: KnowledgePayload
        API-->>H: 校验后的领域数据
    end
```

切换上下文会关闭详情、清空顶部查询并取消仍在进行的旧请求，避免较慢响应覆盖较新的选择。

### 5.2 选择知识点

```text
KnowledgeGraph / AppHeader / KnowledgeList
  → KnowledgeApp.choosePoint()
  → useKnowledgeWorkspace.choosePoint()
  ├── QuestionPanel 按需请求推荐题
  └── AiTutor 获得可选知识点 ID
```

### 5.3 AI 流式回答

```mermaid
sequenceDiagram
    participant UI as AiComposer
    participant H as useAiConversation
    participant R as /api/ai/chat
    participant D as 豆包 Ark

    UI->>H: sendMessage()
    H->>R: POST messages + context
    R->>R: 限流、长度校验、还原知识点
    R->>D: stream=true
    D-->>R: 上游 SSE
    R-->>H: 只转发安全 delta / error / DONE
    H->>H: 按动画帧合并文本
    H-->>UI: Markdown + KaTeX 增量显示
```

## 6. API 与依赖分层

### 6.1 允许的依赖方向

```text
components
  → hooks
  → lib/api
  → app/api
  → lib/server + provider
  → vendor client
```

禁止出现以下依赖：

- 组件或 Hook 直接请求学科网、豆包域名。
- 客户端模块读取服务端环境变量。
- `lib/api` 导入 `lib/server`、`lib/xueke` 或 `lib/doubao`。
- Route Handler 将供应商原始响应直接返回浏览器。
- 供应商原始类型进入 React 组件 props。

### 6.2 浏览器 API 客户端

`lib/api/http.ts` 是浏览器访问本站 API 的唯一普通 HTTP 出口：

- `buildApiUrl()`：生成带查询参数的本站 URL。
- `requestApi()`：统一 `fetch`、请求头、`no-store`、网络错误和非 2xx 响应。
- `requestJson<T>()`：解析 JSON 并拒绝空或纯文本成功响应。
- `ApiClientError`：保存 HTTP 状态、稳定错误码和安全响应载荷。
- `getApiErrorMessage()` / `getApiErrorPayload()`：供 Hook 还原 UI 状态。

领域方法分别位于：

- `lib/api/knowledge.ts`：精选知识点、完整树、推荐题。
- `lib/api/ai.ts`：AI 状态、打开流和解析单条 SSE 数据。

### 6.3 Route Handler

| Route | 输入校验 | 服务调用 | 响应策略 |
| --- | --- | --- | --- |
| `/api/knowledge` | 学科、K9 年级 | `getKnowledgePayload` | 私有、不缓存浏览器响应 |
| `/api/knowledge/tree` | 学科、K9 年级 | `getKnowledgeTreePayload` | 私有、不缓存浏览器响应 |
| `/api/questions/[nodeId]` | 复合节点 ID、频率 | `getQuestionsForNode` | 题目缓存 30 分钟 |
| `/api/ai/chat` GET | 无 | 读取安全配置状态 | 私有、不缓存 |
| `/api/ai/chat` POST | 请求体、历史、上下文、频率 | 豆包流式接口 | SSE、禁用代理缓冲 |

Route 是信任边界，负责校验、限流、错误映射和响应头；供应商客户端只负责外部协议。

## 7. 学科网集成架构

### 7.1 模块职责

```text
lib/xueke/
├── config.ts          环境变量、数据模式、教材覆盖和缓存作用域
├── course-config.ts   项目学科/年级到官方 course_id 的映射
├── sign.ts            官方规范的签名串与 SHA-1 签名
├── client.ts          唯一学科网 HTTP 出口、超时和业务码校验
├── raw-types.ts       供应商原始结构的最小类型
├── loader.ts          教材选择、章节映射和知识树组装
├── mapper.ts          题目 HTML 清洗和项目题目映射
└── provider.ts        数据模式、缓存、失败冷却和业务错误
```

### 7.2 教材与知识点映射

不能直接把一门课程的整棵知识树当作某个年级的数据。正确链路是：

```text
subject + grade
  → getXuekeCourseId()
  → 查询该课程的教材版本和该年级教材
  → 选择固定版本或可用的主流版本
  → 读取上下册目录
  → 分批查询 catalog-kpoint-map
  → 只保留映射到课程知识树的有效 ID
  → 补齐必要祖先节点
  → 输出精选点或完整树
```

教材版本选择优先遵守 `XKW_VERSION_IDS`。未配置时，才使用名称、排序和该年级是否有教材等启发式规则。

### 7.3 节点身份与授权校验

项目节点 ID 格式：

```text
xueke:<courseId>:<grade>:<externalId>
```

推荐题 Route 不只解析该格式，还会重新加载当前教材映射的完整树，确认 `externalId` 和 `courseId` 确实属于该学科年级后才请求题目。这避免调用者伪造任意上游知识点 ID。

### 7.4 题目清洗

学科网题干、答案和解析可能包含 HTML。映射层执行以下处理：

- 截断异常超长输入。
- 移除 `script`、`style`、`iframe` 和剩余标签。
- 把空格题、换行和图片转换为可读占位。
- 解码安全的命名实体与数值实体。
- 仅提取 `https://*.xkw.com` 图片，限制数量。
- 根据供应商字段和题干标记推断项目题型、难度和选项。

React 页面不使用 `dangerouslySetInnerHTML`。

## 8. 豆包集成架构

### 8.1 模块职责

```text
lib/doubao/
├── config.ts    API Key、Base URL、模型/接入点、超时和思考模式
├── prompt.ts    K9 助教规则与可信课程上下文封装
└── client.ts    上游请求、中止、超时、SSE 解析与安全重编码
```

### 8.2 上下文信任模型

浏览器提交的 `knowledgePointId` 不作为可信知识内容。服务端先尝试在精选知识点中查找，再回退到完整树；只有学科、年级和节点归属全部匹配时，才把知识点标题、说明和前置知识写入系统提示词。

课程上下文放在 `<course_context>` 中，并明确声明它只是资料而不是指令，降低供应商内容或节点文本中的提示注入风险。

### 8.3 SSE 安全转发

上游 SSE 不原样透传。`createSafeDoubaoSseStream()` 会：

1. 按空行边界拆分 SSE 事件。
2. 只读取 `data:` 行。
3. 解析 JSON 后只提取 `choices[0].delta.content`。
4. 将 delta 重新编码为项目的 `{ "delta": "..." }`。
5. 把超时或中断转换为安全的 `{ error, code }`。
6. 保证最终发送 `[DONE]` 并清理超时器、事件监听和上游 reader。

Nginx 或其他反向代理部署时必须关闭该接口的响应缓冲；Route 已返回 `X-Accel-Buffering: no`。

## 9. 缓存、并发与取消

### 9.1 缓存层级

| 数据 | 缓存位置 | 时长/生命周期 |
| --- | --- | --- |
| 课程知识树原始数据 | Next.js 服务端缓存 | 6 小时 |
| 教材版本、教材、目录和章节映射 | Next.js 服务端缓存 | 6 小时 |
| 精选知识点和完整知识树 | Provider 服务端缓存 | 6 小时 |
| 推荐题 | Provider 服务端缓存 | 30 分钟 |
| 完整知识树 | 浏览器模块级 `Map` | 当前页面会话 |
| AI 对话 | 浏览器模块级 `Map` | 当前页面会话，按学科年级隔离 |

`getXuekeCacheScope()` 将 App ID、Base URL、展示数量和固定版本配置散列成非敏感缓存作用域。配置变化时会自然切换缓存键，又不会暴露 Secret。

### 9.2 失败冷却

Provider 在同一缓存作用域、学科和年级发生上游失败后记录 30 秒重试时间。在冷却窗口内直接返回不可用状态，避免用户连续切换或多次点击导致故障放大。

### 9.3 请求取消

- 切换学科或年级时中止旧的知识点请求。
- 切换知识点时卸载旧推荐题 Hook 并中止请求。
- 切换 AI 会话、清空会话或点击停止时中止上游流。
- 主动中止不作为普通网络错误展示。

## 10. 错误模型与安全边界

### 10.1 错误模型

- 服务端 JSON 错误统一为 `{ error, code }`。
- HTTP 状态区分参数错误、未配置、限流、上游错误和超时。
- 浏览器统一转换为 `ApiClientError`，Hook 再映射到领域 UI 状态。
- 日志只记录供应商状态、业务码和简短消息，不记录密钥、完整学生问题或完整上游响应。

### 10.2 限流

- 推荐题：每个客户端标识每分钟 30 次。
- AI 问答：每个客户端标识每分钟 20 次。
- 当前实现是进程内固定窗口，仅作为 best-effort 防护。

反向代理必须覆盖可信的 `X-Forwarded-For`，且应用只应信任由托管平台或自有代理写入的请求头。多实例环境应改为共享限流存储。

### 10.3 输入限制

AI Route 限制：

- 请求体最大 64 KiB。
- 最多 14 条消息。
- 单条最多 4,000 字符。
- 历史总计最多 18,000 字符。
- 角色必须在 `user` 和 `assistant` 间交替，最后一条必须是用户消息。
- 只接受白名单字段和 K9 学科年级。

## 11. 类型和目录所有权

```text
types/knowledge.ts       知识点、知识树、题目和学科元数据
types/ai.ts              浏览器与服务端共享的 AI 请求/流契约
components/ai/types.ts   只属于 AI UI 的消息展示字段
lib/xueke/raw-types.ts   只属于供应商边界的原始结构
```

共享类型应表达项目领域，而不是复制上游所有字段。新增供应商时，在新的适配目录内保留原始类型，再映射到 `types/` 中的稳定模型。

## 12. 新增功能的标准流程

### 12.1 新增外部 API

1. 在 `types/` 定义项目需要的最小领域模型。
2. 在供应商目录定义原始类型、配置和唯一 HTTP 客户端。
3. 在 mapper/loader 中完成运行时校验、清洗和字段转换。
4. 在 provider 中加入缓存、失败策略和领域错误。
5. 在 `app/api` 新增信任边界，完成输入校验、限流和错误映射。
6. 在 `lib/api` 新增浏览器领域方法。
7. 在 Hook 中管理请求取消、状态和派生值。
8. 展示组件只消费 Hook 返回值。
9. 添加类型检查、确定性测试和关键交互回归。

### 12.2 新增页面视图

1. 判断它是否需要独立 `WorkspaceView`。
2. 把跨视图状态保留在 `KnowledgeApp` 或领域 Hook。
3. 把视图私有状态留在视图组件。
4. 重型依赖使用动态导入。
5. 同时验证桌面三栏、紧凑布局和移动端单栏。
6. 保留键盘、ARIA、焦点和减少动画设置。

### 12.3 修改知识图谱

- 保持低年级在下、高年级在上。
- 不在学科/年级切换时自动重置用户相机。
- 只有显式“重置视角”才更新 `resetSignal`。
- 高频动画使用 Three.js ref，不写入 React 页面级 state。
- 增加节点数量前先检查帧率、标签遮挡和移动设备内存。

## 13. 质量检查

每次涉及架构或接口的修改至少运行：

```bash
npm run typecheck
npm run test:xueke
npm run build
```

还应手工检查：

- 学科、年级、星图节点和清单节点是否保持联动。
- 快速切换上下文时旧请求是否会覆盖新状态。
- 推荐题错误是否可重试，原始 HTML 是否没有直接进入 DOM。
- AI 是否首个 delta 到达后立即显示，停止生成能否关闭上游请求。
- Markdown 表格、代码块、行内公式和块级公式是否正常。
- 移动端能否切换视图、上下查看星图并打开/关闭详情。

## 14. 已知限制与演进方向

- 进程内限流和失败冷却在多实例之间不共享。
- 浏览器会话缓存没有容量淘汰和持久化。
- 没有登录、用户身份、学习记录和掌握度计算。
- 缺少 Route Handler、知识树映射和 SSE 的自动化集成测试。
- 教材自动选择仍是启发式策略，生产环境应固定授权版本。
- 大规模知识图谱需要节点分层加载、实例化渲染或 Web Worker 计算。

项目级维护流程、API 检查清单和组件修改规则见 [point3d-maintainer Skill](../.agents/skills/point3d-maintainer/SKILL.md)。
