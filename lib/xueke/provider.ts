import { unstable_cache } from "next/cache";
import { knowledgePoints } from "@/data/knowledge";
import type { KnowledgePayload, KnowledgeTreeNode, KnowledgeTreePayload, Question, SubjectId } from "@/types/knowledge";
import { XuekeApiError } from "./client";
import { getXuekeCacheScope, getXuekeDataMode, isXuekeConfigured } from "./config";
import { parseXuekeNodeId } from "./course-config";
import { loadXuekeKnowledgePoints, loadXuekeKnowledgeTree, loadXuekeQuestions } from "./loader";

const cachedKnowledgePoints = unstable_cache(
  async (subject: SubjectId, grade: number, cacheScope: string) => {
    // cacheScope 作为函数参数参与缓存键，函数体无需直接读取。
    void cacheScope;
    return loadXuekeKnowledgePoints(subject, grade);
  },
  ["xueke-knowledge-v2"],
  { revalidate: 21_600 },
);

const cachedQuestions = unstable_cache(
  async (courseId: number, externalId: number, cacheScope: string) => {
    void cacheScope;
    return loadXuekeQuestions(externalId, 3, courseId);
  },
  ["xueke-questions-v2"],
  { revalidate: 1_800 },
);

const cachedKnowledgeTree = unstable_cache(
  async (subject: SubjectId, grade: number, cacheScope: string) => {
    void cacheScope;
    return loadXuekeKnowledgeTree(subject, grade);
  },
  ["xueke-full-knowledge-tree-v1"],
  { revalidate: 21_600 },
);

// 短暂记录上游失败，避免同一学科年级在故障窗口内持续冲击供应商。
const failureStore = (globalThis as typeof globalThis & { __point3dKnowledgeFailures?: Map<string, number> });
failureStore.__point3dKnowledgeFailures ??= new Map();

export class XuekeNodeNotAllowedError extends Error {
  constructor() {
    super("该知识点不在当前教材授权映射中");
    this.name = "XuekeNodeNotAllowedError";
  }
}

export class XuekeConfigurationError extends Error {
  constructor() {
    super("学科网 OpenAPI 尚未配置");
    this.name = "XuekeConfigurationError";
  }
}

export class XuekeDemoModeError extends Error {
  constructor() {
    super("当前处于本地演示模式");
    this.name = "XuekeDemoModeError";
  }
}

export class XuekeUnavailableError extends Error {
  constructor() {
    super("学科网数据暂时不可用，请稍后重试");
    this.name = "XuekeUnavailableError";
  }
}

function fallbackPoints(subject: SubjectId, grade: number) {
  return knowledgePoints.filter((point) => point.subject === subject && point.grade === grade);
}

function buildDemoTree(subject: SubjectId, grade: number): KnowledgeTreePayload {
  const points = fallbackPoints(subject, grade);
  const groups = new Map<string, typeof points>();
  // demo 数据没有真实章节树，使用首个前置知识仅构造可交互的示例分组。
  for (const point of points) {
    const groupName = point.prerequisites[0] || "核心知识点";
    const groupPoints = groups.get(groupName) ?? [];
    groupPoints.push(point);
    groups.set(groupName, groupPoints);
  }

  return {
    roots: [...groups.entries()].map(([title, groupPoints], index) => ({
      id: `demo-group:${subject}:${grade}:${index}`,
      title,
      kind: "group",
      children: groupPoints.map((point) => ({ id: point.id, title: point.title, kind: "point", children: [], point })),
    })),
    pointCount: points.length,
    textbookNames: [],
    source: "demo",
    sourceLabel: "本地演示数据",
    liveConfigured: false,
    status: "ready",
    notice: "当前为显式演示模式；知识清单仅展示本地样例。",
  };
}

function logSafeFailure(scope: string, error: unknown): void {
  if (error instanceof XuekeApiError) {
    console.warn(`[Xueke OpenAPI] ${scope} failed`, { status: error.status, code: error.code, message: error.message });
    return;
  }
  console.warn(`[Xueke OpenAPI] ${scope} failed`, error instanceof Error ? error.message : "unknown error");
}

export async function getKnowledgePayload(subject: SubjectId, grade: number): Promise<KnowledgePayload> {
  // demo 必须显式开启；实时模式的配置或上游错误不能静默回退到本地数据。
  if (getXuekeDataMode() === "demo") {
    return {
      points: fallbackPoints(subject, grade),
      source: "demo",
      sourceLabel: "本地演示数据",
      liveConfigured: false,
      status: "ready",
      notice: "当前为显式演示模式；设置 XKW_DATA_MODE=xueke 后启用学科网 OpenAPI。",
    };
  }
  if (!isXuekeConfigured()) throw new XuekeConfigurationError();

  const cacheScope = getXuekeCacheScope();
  const failureKey = `${cacheScope}:${subject}:${grade}`;
  const retryAt = failureStore.__point3dKnowledgeFailures!.get(failureKey) ?? 0;
  if (retryAt > Date.now()) {
    throw new XuekeUnavailableError();
  }

  try {
    const points = await cachedKnowledgePoints(subject, grade, cacheScope);
    if (!points.length) throw new Error("知识点为空");
    failureStore.__point3dKnowledgeFailures!.delete(failureKey);
    return {
      points,
      source: "xueke",
      sourceLabel: "学科网 OpenAPI",
      liveConfigured: true,
      status: "ready",
    };
  } catch (error) {
    // 冷却时间短于正常缓存，只用于削峰，不把一次失败长期固化。
    failureStore.__point3dKnowledgeFailures!.set(failureKey, Date.now() + 30_000);
    logSafeFailure("knowledge", error);
    throw new XuekeUnavailableError();
  }
}

export function getKnowledgeFailurePayload(error: unknown): { payload: KnowledgePayload; httpStatus: 502 | 503; code: string } {
  if (error instanceof XuekeConfigurationError) {
    return {
      payload: {
        points: [],
        source: "xueke",
        sourceLabel: "学科网 OpenAPI",
        liveConfigured: false,
        status: "unconfigured",
        notice: "尚未连接学科网：请在服务端配置 XKW_APP_ID 和 XKW_APP_SECRET，然后重启应用。",
      },
      httpStatus: 503,
      code: "XUEKE_NOT_CONFIGURED",
    };
  }

  return {
    payload: {
      points: [],
      source: "xueke",
      sourceLabel: "学科网 OpenAPI",
      liveConfigured: true,
      status: "error",
      notice: "学科网 OpenAPI 请求失败，未使用本地数据替代。请检查接口权限、额度和服务端日志后重试。",
    },
    httpStatus: 502,
    code: "XUEKE_UPSTREAM_ERROR",
  };
}

export function getKnowledgeTreeFailurePayload(error: unknown): { payload: KnowledgeTreePayload; httpStatus: 502 | 503; code: string } {
  const failure = getKnowledgeFailurePayload(error);
  return {
    payload: {
      roots: [],
      pointCount: 0,
      textbookNames: [],
      source: failure.payload.source,
      sourceLabel: failure.payload.sourceLabel,
      liveConfigured: failure.payload.liveConfigured,
      status: failure.payload.status,
      notice: failure.payload.notice,
    },
    httpStatus: failure.httpStatus,
    code: failure.code,
  };
}

export async function getKnowledgeTreePayload(subject: SubjectId, grade: number): Promise<KnowledgeTreePayload> {
  if (getXuekeDataMode() === "demo") return buildDemoTree(subject, grade);
  if (!isXuekeConfigured()) throw new XuekeConfigurationError();

  const cacheScope = getXuekeCacheScope();
  const failureKey = `${cacheScope}:tree:${subject}:${grade}`;
  const retryAt = failureStore.__point3dKnowledgeFailures!.get(failureKey) ?? 0;
  if (retryAt > Date.now()) throw new XuekeUnavailableError();

  try {
    const payload = await cachedKnowledgeTree(subject, grade, cacheScope);
    if (!payload.roots.length || payload.pointCount === 0) throw new Error("完整知识树为空");
    failureStore.__point3dKnowledgeFailures!.delete(failureKey);
    return payload;
  } catch (error) {
    failureStore.__point3dKnowledgeFailures!.set(failureKey, Date.now() + 30_000);
    logSafeFailure("knowledge-tree", error);
    throw new XuekeUnavailableError();
  }
}

export async function getInitialKnowledgePayload(): Promise<KnowledgePayload> {
  if (getXuekeDataMode() === "demo") {
    return {
      points: knowledgePoints,
      source: "demo",
      sourceLabel: "本地演示数据",
      liveConfigured: false,
      status: "ready",
      notice: "当前为显式演示模式；设置 XKW_DATA_MODE=xueke 后启用学科网 OpenAPI。",
    };
  }

  try {
    // 产品默认入口为八年级数学；失败也返回可 SSR 的明确状态载荷。
    return await getKnowledgePayload("math", 8);
  } catch (error) {
    return getKnowledgeFailurePayload(error).payload;
  }
}

export async function getQuestionsForNode(nodeId: string): Promise<Question[]> {
  const parsed = parseXuekeNodeId(nodeId);
  if (!parsed) throw new Error("知识点 ID 无效");
  if (getXuekeDataMode() === "demo") throw new XuekeDemoModeError();
  if (!isXuekeConfigured()) throw new XuekeConfigurationError();
  const cacheScope = getXuekeCacheScope();
  const tree = await cachedKnowledgeTree(parsed.subject, parsed.grade, cacheScope);
  // 重新遍历当前教材树做授权校验，不能因为复合 ID 格式合法就信任 externalId。
  const pending: KnowledgeTreeNode[] = [...tree.roots];
  let allowed = false;
  while (pending.length) {
    const node = pending.pop()!;
    if (node.point?.externalId === parsed.externalId && node.point.courseId === parsed.courseId) {
      allowed = true;
      break;
    }
    pending.push(...node.children);
  }
  if (!allowed) {
    throw new XuekeNodeNotAllowedError();
  }
  return cachedQuestions(parsed.courseId, parsed.externalId, cacheScope);
}
