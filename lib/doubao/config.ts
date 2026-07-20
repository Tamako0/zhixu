export const DEFAULT_DOUBAO_API_BASE_URL = "https://ark.cn-beijing.volces.com/api/v3";
export const DEFAULT_DOUBAO_MODEL = "doubao-seed-evolving";

export interface DoubaoSettings {
  apiKey: string;
  baseUrl: string;
  modelOrEndpoint: string;
  requestTimeoutMs: number;
  thinkingMode: "disabled" | "enabled";
}

function parseTimeout(value: string | undefined): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) return 60_000;
  // 避免误配置为过短导致必然超时，或过长占用服务端连接资源。
  return Math.min(Math.max(parsed, 5_000), 120_000);
}

export function getDoubaoSettings(): DoubaoSettings | null {
  const apiKey = process.env.DOUBAO_API_KEY?.trim() || process.env.ARK_API_KEY?.trim();
  if (!apiKey) return null;

  return {
    apiKey,
    baseUrl: (process.env.DOUBAO_API_BASE_URL?.trim() || DEFAULT_DOUBAO_API_BASE_URL).replace(/\/+$/, ""),
    modelOrEndpoint: process.env.DOUBAO_MODEL_OR_ENDPOINT?.trim() || DEFAULT_DOUBAO_MODEL,
    requestTimeoutMs: parseTimeout(process.env.DOUBAO_REQUEST_TIMEOUT_MS),
    thinkingMode: process.env.DOUBAO_THINKING_MODE?.trim() === "enabled" ? "enabled" : "disabled",
  };
}

export function getDoubaoPublicModelName(settings: DoubaoSettings | null): string {
  // 自定义接入点可能包含内部 ID，UI 只显示不敏感的通用名称。
  const model = settings?.modelOrEndpoint || DEFAULT_DOUBAO_MODEL;
  if (model === DEFAULT_DOUBAO_MODEL) return "豆包 Seed Evolving";
  return model.startsWith("doubao-") ? model : "豆包自定义接入点";
}
