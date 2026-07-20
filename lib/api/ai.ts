import type { AiChatRequest } from "@/types/ai";
import { ApiClientError, requestApi, requestJson } from "./http";

export interface AiStatusPayload {
  configured?: boolean;
  model?: string;
}

export interface OpenedAiChatStream {
  body: ReadableStream<Uint8Array>;
  isSse: boolean;
}

export interface ParsedAiStreamData {
  delta: string;
  done: boolean;
  error?: string;
}

export function fetchAiStatus(signal?: AbortSignal): Promise<AiStatusPayload> {
  return requestJson<AiStatusPayload>("/api/ai/chat", { signal });
}

export async function openAiChatStream(payload: AiChatRequest, signal?: AbortSignal): Promise<OpenedAiChatStream> {
  const response = await requestApi("/api/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(payload),
    signal,
  });
  if (!response.body) throw new ApiClientError("AI 服务没有返回可读取的数据流", 502, "EMPTY_AI_STREAM");
  return {
    body: response.body,
    isSse: response.headers.get("content-type")?.includes("text/event-stream") ?? false,
  };
}

export function parseAiStreamData(rawData: string): ParsedAiStreamData {
  if (rawData === "[DONE]") return { delta: "", done: true };
  try {
    const payload = JSON.parse(rawData) as {
      delta?: string;
      error?: string;
      choices?: Array<{ delta?: { content?: string } }>;
    };
    if (payload.error) return { delta: "", done: false, error: payload.error };
    return {
      delta: typeof payload.delta === "string" ? payload.delta : payload.choices?.[0]?.delta?.content ?? "",
      done: false,
    };
  } catch {
    return { delta: "", done: false };
  }
}
