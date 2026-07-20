import { randomUUID } from "node:crypto";
import { getXuekeSettings } from "./config";
import { createXuekeSignature, type XuekeQueryValue } from "./sign";

interface XuekeRequestOptions {
  method?: "GET" | "POST";
  query?: Record<string, XuekeQueryValue>;
  body?: unknown;
}

interface XuekeEnvelope {
  code?: unknown;
  msg?: unknown;
  data?: unknown;
}

export class XuekeApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly code?: number,
  ) {
    super(message);
    this.name = "XuekeApiError";
  }
}

function isEnvelope(value: unknown): value is XuekeEnvelope {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export async function xuekeRequest(path: string, options: XuekeRequestOptions = {}): Promise<unknown> {
  const settings = getXuekeSettings();
  if (!settings) throw new XuekeApiError("学科网 OpenAPI 尚未配置");
  // 禁止绝对地址、协议相对地址和内嵌查询串，避免调用方绕过受控 Base URL。
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("?") || path.includes("#")) throw new XuekeApiError("学科网接口路径无效");

  const method = options.method ?? "GET";
  const nonce = randomUUID().replaceAll("-", "");
  const timestamp = String(Math.floor(Date.now() / 1000));
  const bodyText = options.body === undefined ? undefined : JSON.stringify(options.body);
  const signature = createXuekeSignature({
    appId: settings.appId,
    appSecret: settings.appSecret,
    nonce,
    timestamp,
    path,
    query: options.query,
    bodyText,
  });

  const baseUrl = new URL(settings.baseUrl);
  const url = new URL(path, baseUrl);
  // 即使未来路径来自动态输入，也不允许解析结果越出配置的学科网 origin。
  if (url.origin !== baseUrl.origin) throw new XuekeApiError("学科网接口地址越界");
  for (const key of Object.keys(options.query ?? {}).sort()) {
    const value = options.query?.[key];
    if (value !== undefined) url.searchParams.set(key, value === null ? "" : String(value));
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), settings.requestTimeoutMs);

  try {
    const response = await fetch(url, {
      method,
      cache: "no-store",
      signal: controller.signal,
      headers: {
        "Xop-App-Id": settings.appId,
        "Xop-Nonce": nonce,
        "Xop-Timestamp": timestamp,
        "Xop-Sign": signature,
        ...(bodyText === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: bodyText,
    });

    // 统一先读取文本，便于将非 JSON 网关页映射为安全的领域错误。
    const responseText = await response.text();
    let envelope: unknown;
    try {
      envelope = JSON.parse(responseText);
    } catch {
      throw new XuekeApiError("学科网返回了无法解析的数据", response.status);
    }

    if (!isEnvelope(envelope)) throw new XuekeApiError("学科网响应结构无效", response.status);
    const code = typeof envelope.code === "number" ? envelope.code : undefined;
    const message = typeof envelope.msg === "string" ? envelope.msg : "学科网接口请求失败";
    // HTTP 2xx 仍可能包含学科网业务错误，二者必须同时成功。
    if (!response.ok || code !== 2_000_000) throw new XuekeApiError(message, response.status, code);

    return envelope.data;
  } catch (error) {
    if (error instanceof XuekeApiError) throw error;
    if (controller.signal.aborted) throw new XuekeApiError("学科网接口请求超时");
    throw new XuekeApiError(error instanceof Error ? error.message : "学科网接口请求失败");
  } finally {
    clearTimeout(timeout);
  }
}
