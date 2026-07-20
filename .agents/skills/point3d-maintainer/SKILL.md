---
name: point3d-maintainer
description: Maintain and extend the 知序 K9 knowledge-map repository with its established Next.js SSR, React/TypeScript, Three.js, Xueke OpenAPI, and Doubao SSE architecture. Use when Codex changes this project’s API integrations, Route Handlers, provider adapters, page or component structure, hooks and state ownership, 3D knowledge graph, AI streaming/Markdown/LaTeX flow, documentation, tests, or security boundaries.
---

# 知序项目维护

## 开始工作

1. 阅读仓库根目录 `README.md`，确认产品范围、数据模式和环境变量。
2. 阅读 `docs/ARCHITECTURE.md`，确认运行时边界、依赖方向和缓存策略。
3. 用 `rg --files` 和 `rg` 定位真实实现；不要仅根据文档推断代码。
4. 检查工作区现有改动并保留用户内容。不要读取或输出 `.env.local` 的值。
5. 根据任务读取下列最小参考：
   - 外部 API、Route、签名、缓存、错误或 SSE：读取 `references/api-integration.md`。
   - 页面、组件、Hook、状态、3D 或响应式交互：读取 `references/page-components.md`。

## 遵守分层

保持依赖方向：

```text
components → hooks → lib/api → app/api → lib/server/provider → vendor client
```

- 只允许 `lib/api/http.ts`、`lib/xueke/client.ts` 和 `lib/doubao/client.ts` 作为底层网络出口。
- 保持供应商原始结构在供应商目录内，并映射为 `types/` 中的项目领域类型。
- 把密钥、签名、系统提示词和供应商错误留在服务端。
- 把高频局部交互留在最小组件中；不要把 Three.js 相机或流式临时值提升到页面容器。
- 只在显式 `XKW_DATA_MODE=demo` 时使用本地样例，不做静默降级。

## 按任务执行

### 集成或修改 API

1. 定义最小领域类型和公开契约。
2. 在供应商 client 中完成鉴权、超时和原始响应读取。
3. 在 loader/mapper 中校验、清洗并转换数据。
4. 在 provider 中处理缓存、失败策略和业务错误。
5. 在 Route Handler 中完成输入校验、限流和 HTTP 错误映射。
6. 在 `lib/api` 暴露有类型的浏览器方法。
7. 在 Hook 中管理请求、取消和 UI 状态。
8. 添加不含真实密钥的确定性测试。

### 修改页面或组件

1. 先确定状态是否跨视图共享。
2. 把请求生命周期放入领域 Hook，把纯展示保留为 props 驱动。
3. 对 Three.js、Markdown/KaTeX 等重型能力使用动态加载。
4. 派生数据优先在渲染或 `useMemo` 中计算，不用 Effect 回写重复状态。
5. 使用 `AbortController` 防止旧请求覆盖新上下文。
6. 同时检查桌面、紧凑和移动端布局、键盘、ARIA 与焦点状态。

### 修改 AI 流

1. 保持浏览器 → 本站 SSE → 豆包 SSE 的两段式边界。
2. 只转发解析后的文本 delta、稳定错误和 `[DONE]`，不透传整个上游事件。
3. 同时传播客户端取消和服务端超时，并在所有出口清理 reader、计时器和监听器。
4. 保持 Markdown 禁用原始 HTML和不可信图片；保持 KaTeX `trust: false`。
5. 合并高频流更新，避免每个小 token 都触发整棵消息树重渲染。

### 修改知识星图

1. 保持一年级在下、九年级在上。
2. 不因拖动、年级选择或普通数据更新自动复位相机。
3. 只有显式重置操作才消费 `resetSignal`。
4. 在 Three.js ref 中执行逐帧动画，避免逐帧 React state。
5. 验证触摸、旋转、平移、缩放、移动端竖向滑动和节点点击互不冲突。

### 更新文档和注释

- 以实现为准同步 README、架构文档、环境变量、接口表和限制项。
- 注释解释“为什么、边界和失败条件”，不逐行翻译语法。
- 对缓存键、递归树处理、启发式选择、SSE 缓冲、取消传播和安全清洗添加中文注释。
- 不在文档、测试、示例、日志或注释中写入真实密钥。

## 验证

按修改范围运行：

```bash
npm run typecheck
npm run test:xueke
npm run build
```

再用 `rg` 检查：

- 没有组件或 Hook 新增直接供应商 `fetch`。
- 没有 `NEXT_PUBLIC_*` 密钥或真实凭据字面量。
- 新 Route 具备输入校验、安全错误和合理缓存头。
- 文档中的路径、命令、模型配置和组件名称仍与代码一致。

报告完成结果时，列出修改的文档/模块、验证命令和仍然存在的生产限制。

