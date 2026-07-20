import { createHash } from "node:crypto";

export interface XuekeSettings {
  appId: string;
  appSecret: string;
  baseUrl: string;
  requestTimeoutMs: number;
  maxPointsPerGrade: number;
  versionIds: Record<string, number>;
}

export type XuekeDataMode = "xueke" | "demo";

export function getXuekeDataMode(): XuekeDataMode {
  return process.env.XKW_DATA_MODE?.trim().toLowerCase() === "demo" ? "demo" : "xueke";
}

function parsePositiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function parseVersionIds(value: string | undefined): Record<string, number> {
  if (!value) return {};

  try {
    const raw = JSON.parse(value) as unknown;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};

    // 只接受 courseId 或 courseId:grade 作用域，忽略格式错误和非正整数版本。
    return Object.fromEntries(
      Object.entries(raw)
        .map(([scope, versionId]) => [scope, Number(versionId)] as const)
        .filter(([scope, versionId]) => /^\d+(?::[1-9])?$/.test(scope) && Number.isInteger(versionId) && versionId > 0),
    );
  } catch {
    return {};
  }
}

export function getXuekeSettings(): XuekeSettings | null {
  const appId = process.env.XKW_APP_ID?.trim();
  const appSecret = process.env.XKW_APP_SECRET?.trim();
  if (!appId || !appSecret) return null;

  return {
    appId,
    appSecret,
    baseUrl: (process.env.XKW_API_BASE_URL?.trim() || "https://openapi.xkw.com").replace(/\/$/, ""),
    requestTimeoutMs: parsePositiveInteger(process.env.XKW_REQUEST_TIMEOUT_MS, 12_000),
    maxPointsPerGrade: Math.min(parsePositiveInteger(process.env.XKW_MAX_POINTS_PER_GRADE, 24), 60),
    versionIds: parseVersionIds(process.env.XKW_VERSION_IDS),
  };
}

export function isXuekeConfigured(): boolean {
  return getXuekeSettings() !== null;
}

export function getXuekeCacheScope(): string {
  const settings = getXuekeSettings();
  if (!settings) return "unconfigured";
  const versionConfig = Object.entries(settings.versionIds).sort(([left], [right]) => left.localeCompare(right));
  // 缓存作用域包含所有会改变结果的非敏感配置；Secret 不进入缓存键和日志。
  return createHash("sha256")
    .update(JSON.stringify(["schema-v3", settings.appId, settings.baseUrl, settings.maxPointsPerGrade, versionConfig]))
    .digest("hex")
    .slice(0, 16);
}
