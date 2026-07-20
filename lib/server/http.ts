import { NextResponse } from "next/server";

export const PRIVATE_NO_STORE_HEADERS = { "Cache-Control": "private, no-store" } as const;

export interface RateLimitEntry {
  count: number;
  resetAt: number;
}

interface FixedWindowOptions {
  limit: number;
  windowMs: number;
  maxEntries?: number;
}

export function apiError(error: string, code: string, status: number, headers?: HeadersInit) {
  return NextResponse.json({ error, code }, {
    status,
    headers: { ...PRIVATE_NO_STORE_HEADERS, ...headers },
  });
}

export function getRequestClientKey(request: Request): string {
  // 部署时必须由可信反向代理覆盖这些头，不能直接信任公网客户端自报的地址。
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwardedFor || request.headers.get("x-real-ip") || "local";
}

export function consumeFixedWindowQuota(
  store: Map<string, RateLimitEntry>,
  request: Request,
  options: FixedWindowOptions,
): { allowed: boolean; retryAfter: number } {
  const now = Date.now();
  const clientKey = getRequestClientKey(request);
  const current = store.get(clientKey);
  const maxEntries = options.maxEntries ?? 1_000;

  if (!current || current.resetAt <= now) {
    // 只在开启新窗口时顺便清理过期项，避免每次请求都全表扫描。
    if (store.size > maxEntries) {
      for (const [key, entry] of store) {
        if (entry.resetAt <= now) store.delete(key);
      }
    }
    store.set(clientKey, { count: 1, resetAt: now + options.windowMs });
    return { allowed: true, retryAfter: 0 };
  }

  if (current.count >= options.limit) {
    return { allowed: false, retryAfter: Math.max(1, Math.ceil((current.resetAt - now) / 1_000)) };
  }
  current.count += 1;
  return { allowed: true, retryAfter: 0 };
}
