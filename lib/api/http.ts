interface ApiErrorBody {
  error?: unknown;
  code?: unknown;
}

export class ApiClientError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly payload?: unknown,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

async function readResponseBody(response: Response): Promise<unknown> {
  // 先按文本读取，使成功和失败响应都只消费一次 body，并兼容非 JSON 错误页。
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function errorMessage(payload: unknown, fallback: string): string {
  if (!isRecord(payload)) return fallback;
  const body = payload as ApiErrorBody;
  return typeof body.error === "string" && body.error.trim() ? body.error : fallback;
}

function errorCode(payload: unknown): string | undefined {
  if (!isRecord(payload)) return undefined;
  const code = (payload as ApiErrorBody).code;
  return typeof code === "string" && code.trim() ? code : undefined;
}

export function buildApiUrl(path: `/api/${string}`, query?: Record<string, string | number | boolean | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) params.set(key, String(value));
  }
  const queryString = params.toString();
  return queryString ? `${path}?${queryString}` : path;
}

export async function requestApi(input: `/api/${string}` | string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has("Accept")) headers.set("Accept", "application/json");

  let response: Response;
  try {
    // 浏览器不缓存 BFF 响应；服务端 Provider 仍负责受控的供应商数据缓存。
    response = await fetch(input, { cache: "no-store", ...init, headers });
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw new ApiClientError("网络连接失败，请检查网络后重试", 0, "NETWORK_ERROR", error);
  }

  if (response.ok) return response;
  const payload = await readResponseBody(response);
  throw new ApiClientError(
    errorMessage(payload, `接口请求失败（${response.status}）`),
    response.status,
    errorCode(payload),
    payload,
  );
}

export async function requestJson<T>(input: `/api/${string}` | string, init: RequestInit = {}): Promise<T> {
  const response = await requestApi(input, init);
  const payload = await readResponseBody(response);
  if (payload === null || typeof payload === "string") {
    throw new ApiClientError("接口返回了无法解析的数据", response.status, "INVALID_API_RESPONSE", payload);
  }
  return payload as T;
}

export function getApiErrorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiClientError ? error.message : error instanceof Error ? error.message : fallback;
}

export function getApiErrorPayload<T>(error: unknown): T | null {
  return error instanceof ApiClientError && isRecord(error.payload) ? error.payload as T : null;
}
