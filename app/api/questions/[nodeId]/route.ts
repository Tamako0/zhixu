import { NextResponse } from "next/server";
import { apiError, consumeFixedWindowQuota, type RateLimitEntry } from "@/lib/server/http";
import { parseXuekeNodeId } from "@/lib/xueke/course-config";
import { getQuestionsForNode, XuekeConfigurationError, XuekeDemoModeError, XuekeNodeNotAllowedError } from "@/lib/xueke/provider";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

// 开发热更新时复用同一个 Map，避免每次模块重载都清空进程内限流状态。
// 多实例生产环境必须替换成 Redis/KV 等共享存储。
const rateLimitStore = (globalThis as typeof globalThis & { __point3dQuestionRateLimit?: Map<string, RateLimitEntry> });
rateLimitStore.__point3dQuestionRateLimit ??= new Map();

export async function GET(request: Request, context: { params: { nodeId: string } }) {
  const nodeId = context.params.nodeId;
  if (!parseXuekeNodeId(nodeId)) return apiError("知识点 ID 无效", "INVALID_KNOWLEDGE_NODE_ID", 400);
  const quota = consumeFixedWindowQuota(rateLimitStore.__point3dQuestionRateLimit!, request, { limit: 30, windowMs: 60_000 });
  if (!quota.allowed) {
    return apiError("请求过于频繁，请稍后重试", "QUESTION_RATE_LIMITED", 429, { "Retry-After": String(quota.retryAfter) });
  }

  try {
    // Provider 会再次验证该节点属于当前教材映射，不能只信任 URL 中的复合 ID。
    const questions = await getQuestionsForNode(nodeId);
    return NextResponse.json({ questions, source: "xueke" }, {
      headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400" },
    });
  } catch (error) {
    if (error instanceof XuekeNodeNotAllowedError) return apiError("知识点不存在", "KNOWLEDGE_NODE_NOT_FOUND", 404);
    if (error instanceof XuekeDemoModeError) {
      return apiError("当前处于本地演示模式", "XUEKE_DEMO_MODE", 409);
    }
    if (error instanceof XuekeConfigurationError) {
      return apiError("学科网 OpenAPI 尚未配置", "XUEKE_NOT_CONFIGURED", 503);
    }
    console.warn("[Xueke OpenAPI] questions route failed", error instanceof Error ? error.message : "unknown error");
    return apiError("推荐题暂时无法加载，请稍后重试", "QUESTION_UPSTREAM_ERROR", 502);
  }
}
