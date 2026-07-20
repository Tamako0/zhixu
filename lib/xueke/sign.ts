import { createHash } from "node:crypto";

export type XuekeQueryValue = string | number | boolean | null | undefined;

interface SignatureInput {
  appId: string;
  appSecret: string;
  nonce: string;
  timestamp: string;
  path: string;
  query?: Record<string, XuekeQueryValue>;
  bodyText?: string;
}

function valueToString(value: Exclude<XuekeQueryValue, undefined>): string {
  return value === null ? "" : String(value);
}

/** 按学科网 OpenAPI 规范构造有序签名串，再执行 Base64 + SHA-1。 */
export function createXuekeSignature(input: SignatureInput): string {
  const parts = [
    `Xop-App-Id=${input.appId}`,
    `Xop-Nonce=${input.nonce}`,
    `Xop-Timestamp=${input.timestamp}`,
  ];

  if (input.query) {
    // 签名使用原始值并按键名排序；URL 编码只发生在真正构造请求地址时。
    for (const key of Object.keys(input.query).sort()) {
      const value = input.query[key];
      if (value !== undefined) parts.push(`${key}=${valueToString(value)}`);
    }
  }

  if (input.bodyText !== undefined) parts.push(`xop_body=${input.bodyText}`);
  parts.push(`xop_url=${input.path}`, `secret=${input.appSecret}`);

  const canonicalBase64 = Buffer.from(parts.join("&"), "utf8").toString("base64");
  return createHash("sha1").update(canonicalBase64, "utf8").digest("hex");
}
