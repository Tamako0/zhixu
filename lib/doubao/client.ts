import type { AiChatMessage, AiChatStreamDelta, AiChatStreamError } from "@/types/ai";
import type { DoubaoSettings } from "./config";

export class DoubaoUpstreamError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string | undefined,
    public readonly retryAfter: string | null,
  ) {
    super("豆包上游接口请求失败");
    this.name = "DoubaoUpstreamError";
  }
}

export class DoubaoTimeoutError extends Error {
  constructor() {
    super("豆包上游接口请求超时");
    this.name = "DoubaoTimeoutError";
  }
}

export class DoubaoRequestAbortedError extends Error {
  constructor() {
    super("客户端已中止请求");
    this.name = "DoubaoRequestAbortedError";
  }
}

interface OpenedDoubaoStream {
  body: ReadableStream<Uint8Array>;
  cleanup: () => void;
  upstreamAbort: AbortController;
  wasClientAborted: () => boolean;
  wasTimedOut: () => boolean;
}

function getUpstreamErrorCode(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined;
  const body = value as Record<string, unknown>;
  if (typeof body.code === "string") return body.code.slice(0, 80);
  if (body.error && typeof body.error === "object") {
    const code = (body.error as Record<string, unknown>).code;
    if (typeof code === "string") return code.slice(0, 80);
  }
  return undefined;
}

async function parseSafeErrorCode(response: Response): Promise<string | undefined> {
  try {
    return getUpstreamErrorCode(await response.json());
  } catch {
    return undefined;
  }
}

export async function openDoubaoChatStream(
  settings: DoubaoSettings,
  systemPrompt: string,
  messages: AiChatMessage[],
  clientSignal: AbortSignal,
): Promise<OpenedDoubaoStream> {
  const upstreamAbort = new AbortController();
  let timedOut = false;
  let clientAborted = clientSignal.aborted;
  // 浏览器断开和服务端超时统一中止上游连接，但分别记录原因供错误映射。
  const abortFromClient = () => {
    clientAborted = true;
    upstreamAbort.abort();
  };
  if (clientSignal.aborted) upstreamAbort.abort();
  else clientSignal.addEventListener("abort", abortFromClient, { once: true });

  const timeoutId = setTimeout(() => {
    timedOut = true;
    upstreamAbort.abort();
  }, settings.requestTimeoutMs);

  const cleanup = () => {
    clearTimeout(timeoutId);
    clientSignal.removeEventListener("abort", abortFromClient);
  };

  try {
    const response = await fetch(`${settings.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${settings.apiKey}`,
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({
        model: settings.modelOrEndpoint,
        messages: [{ role: "system", content: systemPrompt }, ...messages],
        // 必须由上游真实流式生成；Route 不会把一次性 JSON 伪装成 SSE。
        stream: true,
        stream_options: { include_usage: true },
        thinking: { type: settings.thinkingMode },
        temperature: 0.45,
        max_tokens: 1_800,
      }),
      cache: "no-store",
      signal: upstreamAbort.signal,
    });

    if (!response.ok) {
      const code = await parseSafeErrorCode(response);
      cleanup();
      throw new DoubaoUpstreamError(response.status, code, response.headers.get("retry-after"));
    }
    if (!response.body) {
      cleanup();
      throw new DoubaoUpstreamError(502, "EMPTY_RESPONSE_BODY", null);
    }
    if (!response.headers.get("content-type")?.toLowerCase().includes("text/event-stream")) {
      await response.body.cancel();
      cleanup();
      throw new DoubaoUpstreamError(502, "UNEXPECTED_CONTENT_TYPE", null);
    }
    return {
      body: response.body,
      cleanup,
      upstreamAbort,
      wasClientAborted: () => clientAborted,
      wasTimedOut: () => timedOut,
    };
  } catch (error) {
    cleanup();
    if (error instanceof DoubaoUpstreamError) throw error;
    if (timedOut) throw new DoubaoTimeoutError();
    if (clientAborted) throw new DoubaoRequestAbortedError();
    throw new DoubaoUpstreamError(502, "UPSTREAM_UNREACHABLE", null);
  }
}

function encodeSse(value: AiChatStreamDelta | AiChatStreamError | "[DONE]"): Uint8Array {
  // 对上游事件重新编码，只向浏览器暴露项目定义的最小 SSE 契约。
  const encoder = new TextEncoder();
  return encoder.encode(`data: ${value === "[DONE]" ? value : JSON.stringify(value)}\n\n`);
}

function extractDelta(payload: unknown): { delta?: string; hasError?: boolean } {
  // usage、finish_reason 和供应商元数据均不透传，只读取回答文本增量。
  if (!payload || typeof payload !== "object") return {};
  const record = payload as Record<string, unknown>;
  if (record.error) return { hasError: true };
  if (!Array.isArray(record.choices) || !record.choices.length) return {};
  const first = record.choices[0];
  if (!first || typeof first !== "object") return {};
  const delta = (first as Record<string, unknown>).delta;
  if (!delta || typeof delta !== "object") return {};
  const content = (delta as Record<string, unknown>).content;
  return typeof content === "string" && content ? { delta: content } : {};
}

function takeSseEvent(buffer: string): { event: string; rest: string } | null {
  // SSE 事件以空行分隔，同时兼容 LF 与 CRLF。
  const match = /\r?\n\r?\n/.exec(buffer);
  if (!match || match.index === undefined) return null;
  const end = match.index + match[0].length;
  return { event: buffer.slice(0, match.index), rest: buffer.slice(end) };
}

function getEventData(event: string): string | null {
  const data = event
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");
  return data || null;
}

export function createSafeDoubaoSseStream(opened: OpenedDoubaoStream): ReadableStream<Uint8Array> {
  const reader = opened.body.getReader();
  const decoder = new TextDecoder();
  let finished = false;
  let sawDone = false;

  const finish = (controller: ReadableStreamDefaultController<Uint8Array>) => {
    if (finished) return;
    finished = true;
    opened.cleanup();
    controller.close();
  };

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let buffer = "";
      try {
        // chunk 边界不等于 SSE 事件边界，因此先累计 buffer，再逐个取完整事件。
        while (!finished) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let parsed = takeSseEvent(buffer);
          while (parsed) {
            buffer = parsed.rest;
            const data = getEventData(parsed.event);
            if (data === "[DONE]") {
              sawDone = true;
              controller.enqueue(encodeSse("[DONE]"));
              try {
                await reader.cancel();
              } catch {
                // 上游可能在最终事件后已经主动关闭 reader。
              }
              finish(controller);
              return;
            }
            if (data) {
              try {
                const extracted = extractDelta(JSON.parse(data) as unknown);
                if (extracted.hasError) throw new Error("upstream stream error");
                if (extracted.delta) controller.enqueue(encodeSse({ delta: extracted.delta }));
              } catch (error) {
                if (error instanceof SyntaxError) {
                  // 丢弃畸形事件，不能把无法验证的原始内容转发到浏览器。
                } else {
                  throw error;
                }
              }
            }
            parsed = takeSseEvent(buffer);
          }
        }

        if (!sawDone && !finished) controller.enqueue(encodeSse("[DONE]"));
        finish(controller);
      } catch {
        if (!finished && !opened.wasClientAborted()) {
          const timeout = opened.wasTimedOut();
          controller.enqueue(encodeSse({
            error: timeout ? "AI 回答生成超时，请重试" : "回答生成中断，请重试",
            code: timeout ? "DOUBAO_TIMEOUT" : "DOUBAO_STREAM_INTERRUPTED",
          }));
          controller.enqueue(encodeSse("[DONE]"));
        }
        finish(controller);
      }
    },
    async cancel() {
      if (finished) return;
      finished = true;
      opened.upstreamAbort.abort();
      opened.cleanup();
      try {
        await reader.cancel();
      } catch {
        // 上游请求可能已经关闭，无需把二次取消当成用户可见错误。
      }
    },
  });
}
