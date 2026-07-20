import { NextResponse } from "next/server";
import { createSafeDoubaoSseStream, DoubaoRequestAbortedError, DoubaoTimeoutError, DoubaoUpstreamError, openDoubaoChatStream } from "@/lib/doubao/client";
import { getDoubaoPublicModelName, getDoubaoSettings } from "@/lib/doubao/config";
import { buildTutorSystemPrompt } from "@/lib/doubao/prompt";
import { isK9Grade, isSubjectId } from "@/lib/domain/knowledge";
import { apiError as jsonError, consumeFixedWindowQuota, type RateLimitEntry } from "@/lib/server/http";
import { getKnowledgePayload, getKnowledgeTreePayload } from "@/lib/xueke/provider";
import type { AiChatContext, AiChatMessage, AiChatRequest, AiChatRole } from "@/types/ai";
import type { KnowledgePoint, KnowledgeTreeNode } from "@/types/knowledge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ROLES = new Set<AiChatRole>(["user", "assistant"]);
const MAX_MESSAGES = 14;
const MAX_MESSAGE_LENGTH = 4_000;
const MAX_TOTAL_MESSAGE_LENGTH = 18_000;
const MAX_REQUEST_BYTES = 64 * 1024;

interface ValidationSuccess { ok: true; value: AiChatRequest }
interface ValidationFailure { ok: false; error: string }

// 使用 globalThis 让开发热更新继续复用限流状态；它仍然只是单进程保护。
const rateLimitStore = (globalThis as typeof globalThis & { __point3dAiRateLimit?: Map<string, RateLimitEntry> });
rateLimitStore.__point3dAiRateLimit ??= new Map();

class RequestTooLargeError extends Error {}

async function readJsonBody(request: Request): Promise<unknown> {
  if (!request.body) throw new SyntaxError("empty body");
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let byteLength = 0;
  let text = "";
  try {
    // 不依赖可能缺失或被伪造的 Content-Length，边读取边执行真实字节上限。
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      byteLength += value.byteLength;
      if (byteLength > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new RequestTooLargeError();
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text) as unknown;
  } finally {
    reader.releaseLock();
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function onlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  const allowedSet = new Set(allowed);
  return Object.keys(value).every((key) => allowedSet.has(key));
}

function validateMessages(value: unknown): AiChatMessage[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_MESSAGES) return null;
  const messages: AiChatMessage[] = [];
  let totalLength = 0;

  for (const item of value) {
    if (!isPlainObject(item) || !onlyKeys(item, ["role", "content"])) return null;
    if (!ROLES.has(item.role as AiChatRole) || typeof item.content !== "string") return null;
    const content = item.content.trim();
    if (!content || content.length > MAX_MESSAGE_LENGTH || content.includes("\0")) return null;
    totalLength += content.length;
    if (totalLength > MAX_TOTAL_MESSAGE_LENGTH) return null;
    const role = item.role as AiChatRole;
    // 强制 user/assistant 交替，避免调用方注入 system 等未授权角色。
    if (messages.at(-1)?.role === role) return null;
    messages.push({ role, content });
  }

  if (messages.at(-1)?.role !== "user") return null;
  return messages;
}

function validateContext(value: unknown): AiChatContext | null {
  if (!isPlainObject(value) || !onlyKeys(value, ["subjectId", "grade", "knowledgePointId"])) return null;
  if (!isSubjectId(value.subjectId) || !isK9Grade(value.grade)) {
    return null;
  }
  if (value.knowledgePointId !== undefined) {
    if (typeof value.knowledgePointId !== "string" || !/^[A-Za-z0-9:_-]{1,160}$/.test(value.knowledgePointId)) return null;
  }
  return {
    subjectId: value.subjectId,
    grade: value.grade,
    ...(value.knowledgePointId ? { knowledgePointId: value.knowledgePointId } : {}),
  };
}

function validateRequest(value: unknown): ValidationSuccess | ValidationFailure {
  if (!isPlainObject(value) || !onlyKeys(value, ["messages", "context"])) return { ok: false, error: "请求格式无效" };
  const messages = validateMessages(value.messages);
  if (!messages) return { ok: false, error: "对话记录无效或超出长度限制" };
  const context = validateContext(value.context);
  if (!context) return { ok: false, error: "学科、年级或知识点参数无效" };
  return { ok: true, value: { messages, context } };
}

function findKnowledgePoint(roots: KnowledgeTreeNode[], knowledgePointId: string): KnowledgePoint | null {
  // 用显式栈遍历，避免上游知识树过深时递归调用栈溢出。
  const pending = [...roots];
  while (pending.length) {
    const node = pending.pop()!;
    if (node.point?.id === knowledgePointId && node.kind === "point") return node.point;
    pending.push(...node.children);
  }
  return null;
}

async function restoreKnowledgeContext(context: AiChatContext): Promise<KnowledgePoint | null> {
  if (!context.knowledgePointId) return null;

  try {
    // 星图精选数据命中成本最低，优先尝试；清单节点不一定在精选集合内。
    const featured = await getKnowledgePayload(context.subjectId, context.grade);
    const point = featured.points.find((item) => item.id === context.knowledgePointId);
    if (point && point.subject === context.subjectId && point.grade === context.grade) return point;
  } catch {
    // 精选数据失败或未命中时继续查询权威完整树，也覆盖从知识清单选择的节点。
  }

  const tree = await getKnowledgeTreePayload(context.subjectId, context.grade);
  const point = findKnowledgePoint(tree.roots, context.knowledgePointId);
  if (!point || point.subject !== context.subjectId || point.grade !== context.grade) return null;
  return point;
}

function mapUpstreamError(error: DoubaoUpstreamError) {
  console.warn("[Doubao Ark] chat request failed", { status: error.status, code: error.code || "unknown" });
  if (error.status === 429) {
    const retryAfter = error.retryAfter && /^\d{1,5}$/.test(error.retryAfter) ? error.retryAfter : null;
    return jsonError("AI 服务当前请求较多，请稍后重试", "DOUBAO_RATE_LIMITED", 429, retryAfter ? { "Retry-After": retryAfter } : undefined);
  }
  if (error.status === 401) {
    return jsonError("豆包 API Key 无效或已失效，请在服务端更新后重试", "DOUBAO_AUTHENTICATION_ERROR", 503);
  }
  if (error.status === 403) {
    return jsonError("当前豆包 Key 没有该模型的调用权限，请在方舟控制台开通或更换接入点", "DOUBAO_PERMISSION_DENIED", 503);
  }
  if (error.status === 400 || error.status === 404) {
    return jsonError("豆包模型或接入点配置不可用，请检查 DOUBAO_MODEL_OR_ENDPOINT", "DOUBAO_MODEL_UNAVAILABLE", 503);
  }
  return jsonError("AI 服务暂时不可用，请稍后重试", "DOUBAO_UPSTREAM_ERROR", 502);
}

export async function GET() {
  const settings = getDoubaoSettings();
  return NextResponse.json({
    configured: settings !== null,
    model: getDoubaoPublicModelName(settings),
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return jsonError("请求内容过大", "AI_REQUEST_TOO_LARGE", 413);
  }

  const quota = consumeFixedWindowQuota(rateLimitStore.__point3dAiRateLimit!, request, { limit: 20, windowMs: 60_000 });
  if (!quota.allowed) {
    return jsonError("AI 问答请求过于频繁，请稍后重试", "AI_RATE_LIMITED", 429, { "Retry-After": String(quota.retryAfter) });
  }

  let rawBody: unknown;
  try {
    rawBody = await readJsonBody(request);
  } catch (error) {
    if (error instanceof RequestTooLargeError) return jsonError("请求内容过大", "AI_REQUEST_TOO_LARGE", 413);
    return jsonError("请求 JSON 无效", "AI_INVALID_JSON", 400);
  }
  const validated = validateRequest(rawBody);
  if (!validated.ok) return jsonError(validated.error, "AI_INVALID_REQUEST", 400);

  const settings = getDoubaoSettings();
  if (!settings) return jsonError("豆包 API Key 尚未在服务端配置", "DOUBAO_NOT_CONFIGURED", 503);

  let knowledgePoint: KnowledgePoint | null = null;
  if (validated.value.context.knowledgePointId) {
    try {
      knowledgePoint = await restoreKnowledgeContext(validated.value.context);
    } catch (error) {
      console.warn("[AI Tutor] knowledge context restore failed", error instanceof Error ? error.message : "unknown error");
      return jsonError("知识点上下文暂时无法加载，请稍后重试", "AI_CONTEXT_UNAVAILABLE", 502);
    }
    if (!knowledgePoint) return jsonError("知识点不存在或不属于当前学科年级", "AI_CONTEXT_NOT_FOUND", 404);
  }

  const prompt = buildTutorSystemPrompt(validated.value.context.subjectId, validated.value.context.grade, knowledgePoint);
  try {
    const opened = await openDoubaoChatStream(settings, prompt, validated.value.messages, request.signal);
    return new Response(createSafeDoubaoSseStream(opened), {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "private, no-cache, no-store, must-revalidate, no-transform",
        Connection: "keep-alive",
        // 明确关闭 Nginx 响应缓冲，否则浏览器会等到缓存积累后才看到首个 token。
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    if (error instanceof DoubaoTimeoutError) return jsonError("AI 回答生成超时，请重试", "DOUBAO_TIMEOUT", 504);
    if (error instanceof DoubaoRequestAbortedError) return jsonError("请求已取消", "AI_REQUEST_ABORTED", 408);
    if (error instanceof DoubaoUpstreamError) return mapUpstreamError(error);
    console.warn("[Doubao Ark] unexpected chat error", error instanceof Error ? error.message : "unknown error");
    return jsonError("AI 服务暂时不可用，请稍后重试", "DOUBAO_UPSTREAM_ERROR", 502);
  }
}
