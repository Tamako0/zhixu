# API 集成参考

## 目录路由

| 层级 | 文件 | 责任 |
| --- | --- | --- |
| 浏览器 HTTP | `lib/api/http.ts` | 统一本站 fetch、JSON、错误和查询参数 |
| 浏览器知识 API | `lib/api/knowledge.ts` | 精选点、完整树、推荐题 |
| 浏览器 AI API | `lib/api/ai.ts` | 配置状态、打开流、解析项目 SSE |
| 服务端公共能力 | `lib/server/*` | 错误响应、客户端标识、限流、查询解析 |
| Next.js 边界 | `app/api/**/route.ts` | 校验、限流、调用服务、HTTP 映射 |
| 学科网编排 | `lib/xueke/provider.ts` | 模式、缓存、冷却和领域错误 |
| 学科网装载 | `lib/xueke/loader.ts` | 教材选择、章节映射、树组装 |
| 学科网映射 | `lib/xueke/mapper.ts` | HTML 清洗、图片白名单、题型转换 |
| 学科网出口 | `lib/xueke/client.ts` | 签名请求、超时、业务码 |
| 豆包出口 | `lib/doubao/client.ts` | Chat 请求、中止、SSE 安全重编码 |

## 当前本站契约

```text
GET  /api/knowledge?subject=<chinese|math|english>&grade=<1..9>
GET  /api/knowledge/tree?subject=<...>&grade=<1..9>
GET  /api/questions/xueke:<courseId>:<grade>:<externalId>
GET  /api/ai/chat
POST /api/ai/chat
```

知识接口返回 `KnowledgePayload` 或 `KnowledgeTreePayload`。失败 JSON 保持：

```json
{ "error": "可展示的安全信息", "code": "STABLE_ERROR_CODE" }
```

AI 成功响应是 `text/event-stream`：

```text
data: {"delta":"文本"}

data: {"error":"安全错误","code":"STABLE_CODE"}

data: [DONE]
```

## 新增供应商或端点检查清单

- 在服务端读取凭据；禁止 `NEXT_PUBLIC_*`。
- 对 Base URL、路径和协议做约束，防止越界请求或 SSRF。
- 使用超时与取消；在 `finally` 或统一 cleanup 中释放资源。
- 把 `unknown` 原始响应做运行时校验后再映射。
- 限制上游文本、数组、图片和递归深度。
- 不返回供应商原始错误、请求头、密钥或学生完整输入。
- 为昂贵接口增加限流与合理缓存。
- 只有幂等数据可以共享缓存；用户或对话数据使用私有、不缓存响应。
- 缓存键必须包含会改变结果的配置作用域，但不能包含 Secret 明文。
- 添加成功、无权限、超时、空数据、畸形响应和取消路径测试。

## 学科网约束

- 小学语数英课程 ID：`1/2/3`。
- 初中语数英课程 ID：`10/11/12`。
- 项目年级 ID：`1–9`。
- 签名参数键按字典序排列；签名路径不带查询串。
- 上游成功业务码必须是 `2_000_000`。
- 年级知识点必须通过教材 → 目录 → 知识点映射筛选。
- 推荐题节点必须重新验证属于当前教材映射。
- 图片仅允许 `https` 且主机为 `xkw.com` 或其子域名。

## 豆包约束

- API Key、模型接入点和系统提示词只在服务端。
- 请求历史只允许 `user/assistant` 交替，最后一条为用户。
- 浏览器提交的知识点 ID必须在服务端还原，不能信任标题或描述。
- 上游必须返回 SSE；意外 Content-Type 视为错误。
- 客户端取消与服务端超时共用上游 `AbortController`，但映射成不同错误。
- 只提取 `choices[0].delta.content`；不原样透传 usage、错误体或供应商元数据。

## 反向代理注意事项

AI Route 已设置：

```text
Content-Type: text/event-stream; charset=utf-8
Cache-Control: private, no-cache, no-store, must-revalidate, no-transform
X-Accel-Buffering: no
```

如果部署在 Nginx 后面，确认该路径没有 gzip/代理缓冲导致首字延迟。客户端断开时应让 Next.js 请求信号最终中止豆包上游。

