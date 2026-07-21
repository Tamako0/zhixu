import { unstable_cache } from "next/cache";
import type { KnowledgePoint, KnowledgeTreeNode, KnowledgeTreePayload, SubjectId } from "@/types/knowledge";
import { GRADE_NAMES } from "@/data/meta";
import { xuekeRequest } from "./client";
import { getXuekeCacheScope, getXuekeSettings } from "./config";
import { getXuekeCourseId } from "./course-config";
import { mapXuekeQuestions } from "./mapper";
import type { XuekeCatalog, XuekeKnowledgeNode, XuekeTextbook, XuekeTextbookVersion } from "./raw-types";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function toNumber(value: unknown): number | null {
  const number = typeof value === "number" ? value : typeof value === "string" && /^\d+$/.test(value) ? Number(value) : Number.NaN;
  return Number.isSafeInteger(number) ? number : null;
}

function readItems(value: unknown): unknown[] {
  // 学科网不同接口可能直接返回数组，也可能返回带 items 的分页对象。
  if (Array.isArray(value)) return value;
  const record = asRecord(value);
  return Array.isArray(record?.items) ? record.items : [];
}

const cachedCourseTreeData = unstable_cache(
  async (courseId: number, cacheScope: string) => {
    void cacheScope;
    return xuekeRequest("/xopqbm/courses/knowledge-points", { query: { course_id: courseId } });
  },
  ["xueke-course-tree-v1"],
  { revalidate: 21_600 },
);

const cachedVersionData = unstable_cache(
  async (courseId: number, cacheScope: string) => {
    void cacheScope;
    return xuekeRequest("/xopqbm/courses/textbook-versions", { query: { course_id: courseId } });
  },
  ["xueke-textbook-versions-v1"],
  { revalidate: 21_600 },
);

const cachedTextbookData = unstable_cache(
  async (courseId: number, grade: number, versionId: number | "", cacheScope: string) => {
    void cacheScope;
    return xuekeRequest("/xopqbm/textbooks", {
      query: { course_id: courseId, grade_id: grade, page_index: 1, page_size: 100, version_id: versionId },
    });
  },
  ["xueke-textbooks-v1"],
  { revalidate: 21_600 },
);

const cachedCatalogData = unstable_cache(
  async (textbookId: number, cacheScope: string) => {
    void cacheScope;
    return xuekeRequest("/xopqbm/textbooks/catalog", { query: { textbook_id: textbookId } });
  },
  ["xueke-textbook-catalog-v1"],
  { revalidate: 21_600 },
);

const cachedCatalogMapData = unstable_cache(
  async (textbookId: number, versionId: number, catalogIds: string, cacheScope: string) => {
    void cacheScope;
    return xuekeRequest("/xopqbm/textbooks/catalog-kpoint-map", {
      query: { catalog_ids: catalogIds, textbook_id: textbookId, version_id: versionId },
    });
  },
  ["xueke-catalog-kpoint-map-v1"],
  { revalidate: 21_600 },
);

function parseKnowledgeNodes(value: unknown): XuekeKnowledgeNode[] {
  return readItems(value).flatMap((item) => {
    const record = asRecord(item);
    const id = toNumber(record?.id);
    const courseId = toNumber(record?.course_id);
    const parentId = toNumber(record?.parent_id);
    if (!record || id === null || courseId === null || parentId === null || typeof record.name !== "string" || typeof record.type !== "string") return [];
    return [{
      id,
      name: record.name,
      course_id: courseId,
      type: record.type,
      parent_id: parentId,
      ordinal: toNumber(record.ordinal) ?? 0,
      depth: toNumber(record.depth) ?? undefined,
      root_id: toNumber(record.root_id) ?? undefined,
    }];
  });
}

function parseVersions(value: unknown): XuekeTextbookVersion[] {
  return readItems(value).flatMap((item) => {
    const record = asRecord(item);
    const id = toNumber(record?.id);
    const courseId = toNumber(record?.course_id);
    if (!record || id === null || courseId === null || typeof record.name !== "string") return [];
    return [{ id, name: record.name, course_id: courseId, ordinal: toNumber(record.ordinal) ?? undefined }];
  });
}

function parseTextbooks(value: unknown): XuekeTextbook[] {
  return readItems(value).flatMap((item) => {
    const record = asRecord(item);
    const id = toNumber(record?.id);
    const courseId = toNumber(record?.course_id);
    const versionId = toNumber(record?.version_id);
    const gradeId = toNumber(record?.grade_id);
    if (!record || id === null || courseId === null || versionId === null || gradeId === null || typeof record.name !== "string") return [];
    return [{
      id,
      name: record.name,
      volume: typeof record.volume === "string" ? record.volume : undefined,
      course_id: courseId,
      version_id: versionId,
      grade_id: gradeId,
      term: typeof record.term === "string" ? record.term : undefined,
      ordinal: toNumber(record.ordinal) ?? undefined,
    }];
  });
}

function parseCatalogs(value: unknown): XuekeCatalog[] {
  return readItems(value).flatMap((item) => {
    const record = asRecord(item);
    const id = toNumber(record?.id);
    const textbookId = toNumber(record?.textbook_id);
    const parentId = toNumber(record?.parent_id);
    if (!record || id === null || textbookId === null || parentId === null || typeof record.name !== "string") return [];
    return [{
      id,
      name: record.name,
      textbook_id: textbookId,
      parent_id: parentId,
      ordinal: toNumber(record.ordinal) ?? undefined,
      type: typeof record.type === "string" ? record.type : undefined,
    }];
  });
}

function versionScore(version: XuekeTextbookVersion, subject: SubjectId): number {
  // 未固定版本时只做可解释的启发式排序；生产环境应优先配置 XKW_VERSION_IDS。
  const name = version.name;
  let score = -(version.ordinal ?? 999);
  if (/五四|上海|地方|听说/.test(name)) score -= 500;
  if (subject === "chinese" && /部编|统编/.test(name)) score += 1_000;
  if (/人教/.test(name)) score += 700;
  return score;
}

async function loadTextbooks(courseId: number, grade: number, versionId: number | "", cacheScope: string): Promise<XuekeTextbook[]> {
  const data = await cachedTextbookData(courseId, grade, versionId, cacheScope);
  return parseTextbooks(data).filter((book) => book.course_id === courseId && book.grade_id === grade && (versionId === "" || book.version_id === versionId));
}

async function resolveVersionAndTextbooks(courseId: number, subject: SubjectId, grade: number, cacheScope: string): Promise<{ version: XuekeTextbookVersion; textbooks: XuekeTextbook[] }> {
  const settings = getXuekeSettings();
  if (!settings) throw new Error("学科网 OpenAPI 尚未配置");
  const overrideId = settings.versionIds[`${courseId}:${grade}`] ?? settings.versionIds[String(courseId)];

  if (overrideId) {
    // 明确配置的版本具有最高优先级，但仍验证它确实包含当前年级教材。
    const textbooks = chooseTextbooks(await loadTextbooks(courseId, grade, overrideId, cacheScope));
    if (!textbooks.length) throw new Error(`固定教材版本 ${overrideId} 没有该年级教材`);
    return { version: { id: overrideId, name: `版本 ${overrideId}`, course_id: courseId }, textbooks };
  }

  const [versionData, allTextbooks] = await Promise.all([
    cachedVersionData(courseId, cacheScope),
    loadTextbooks(courseId, grade, "", cacheScope),
  ]);
  if (!allTextbooks.length) throw new Error("学科网未返回该年级教材");

  const versions = parseVersions(versionData);
  const availableVersionIds = new Set(allTextbooks.map((book) => book.version_id));
  const selected = versions
    .filter((version) => availableVersionIds.has(version.id))
    .sort((left, right) => versionScore(right, subject) - versionScore(left, subject))[0]
    ?? { id: allTextbooks[0].version_id, name: `版本 ${allTextbooks[0].version_id}`, course_id: courseId };
  const textbooks = chooseTextbooks(allTextbooks.filter((book) => book.version_id === selected.id));
  if (!textbooks.length) throw new Error("学科网未返回可用教材版本");
  return { version: selected, textbooks };
}

function chooseTextbooks(textbooks: XuekeTextbook[]): XuekeTextbook[] {
  const sorted = [...textbooks].sort((left, right) => (left.ordinal ?? 999) - (right.ordinal ?? 999));
  const preferred = sorted.filter((book) => !/五四|听说|教师|练习册/.test(book.name));
  const candidates = preferred.length ? preferred : sorted;
  // 同一学期/册别只取排序最靠前的一本，通常最多保留上下两册。
  const selected = new Map<string, XuekeTextbook>();

  for (const textbook of candidates) {
    const key = textbook.term || textbook.volume || String(textbook.id);
    if (!selected.has(key)) selected.set(key, textbook);
    if (selected.size === 2) break;
  }
  return [...selected.values()];
}

function chunks<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));
}

function collectTreeIds(value: unknown, validIds: Set<number>, output: Set<number>, keyPath = "", depth = 0): void {
  // 映射接口的嵌套形态可能变化：只从语义明确的知识点 ID 字段递归取值。
  // 深度上限和 validIds 白名单共同防止错误字段被当成节点。
  if (depth > 12 || value === null || value === undefined) return;
  if (typeof value === "number" || typeof value === "string") {
    if (!/(?:kpoints?|knowledge(?:[_-]?points?)?|kp)[._-]?.*ids?$/i.test(keyPath)) return;
    const parts = typeof value === "string" && /^\d+(,\d+)+$/.test(value) ? value.split(",") : [value];
    for (const part of parts) {
      const id = toNumber(part);
      if (id !== null && validIds.has(id)) output.add(id);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectTreeIds(item, validIds, output, keyPath, depth + 1);
    return;
  }
  const record = asRecord(value);
  if (!record) return;
  for (const [key, item] of Object.entries(record)) {
    collectTreeIds(item, validIds, output, keyPath ? `${keyPath}.${key}` : key, depth + 1);
  }
}

async function loadMappedIds(textbook: XuekeTextbook, validIds: Set<number>, cacheScope: string): Promise<Set<number>> {
  const catalogData = await cachedCatalogData(textbook.id, cacheScope);
  const catalogs = parseCatalogs(catalogData).filter((catalog) => catalog.textbook_id === textbook.id);
  const mappedIds = new Set<number>();

  // catalog_ids 有请求长度限制，分批查询后再合并为去重集合。
  for (const catalogChunk of chunks(catalogs, 80)) {
    if (!catalogChunk.length) continue;
    const catalogIds = catalogChunk.map((catalog) => catalog.id).join(",");
    const mapData = await cachedCatalogMapData(textbook.id, textbook.version_id, catalogIds, cacheScope);
    collectTreeIds(mapData, validIds, mappedIds);
  }

  return mappedIds;
}

function ancestorNames(node: XuekeKnowledgeNode, byId: Map<number, XuekeKnowledgeNode>): string[] {
  const names: string[] = [];
  const visited = new Set<number>([node.id]);
  let parentId = node.parent_id;
  // visited 防御上游循环父子关系；说明文字最多保留四级祖先。
  while (parentId && !visited.has(parentId) && names.length < 4) {
    visited.add(parentId);
    const parent = byId.get(parentId);
    if (!parent) break;
    names.unshift(parent.name);
    parentId = parent.parent_id;
  }
  return names;
}

interface LoadedKnowledgeContext {
  subject: SubjectId;
  grade: number;
  courseId: number;
  version: XuekeTextbookVersion;
  textbooks: XuekeTextbook[];
  tree: XuekeKnowledgeNode[];
  byId: Map<number, XuekeKnowledgeNode>;
  mappedIds: Set<number>;
}

async function loadKnowledgeContext(subject: SubjectId, grade: number): Promise<LoadedKnowledgeContext> {
  if (!Number.isInteger(grade) || grade < 1 || grade > 9) throw new Error("年级参数无效");
  if (!getXuekeSettings()) throw new Error("学科网 OpenAPI 尚未配置");

  const courseId = getXuekeCourseId(subject, grade);
  const cacheScope = getXuekeCacheScope();
  // 课程知识树和教材选择彼此独立，并行加载以减少服务端瀑布等待。
  const [treeData, selection] = await Promise.all([
    cachedCourseTreeData(courseId, cacheScope),
    resolveVersionAndTextbooks(courseId, subject, grade, cacheScope),
  ]);
  const tree = parseKnowledgeNodes(treeData).filter((node) => node.course_id === courseId);
  if (!tree.length) throw new Error("学科网知识树为空");

  const validIds = new Set(tree.map((node) => node.id));
  const textbookMappings = await Promise.all(selection.textbooks.map((textbook) => loadMappedIds(textbook, validIds, cacheScope)));
  const mappedIds = new Set(textbookMappings.flatMap((ids) => [...ids]));
  if (!mappedIds.size) throw new Error("教材章节未映射到知识点");

  return {
    subject,
    grade,
    courseId,
    version: selection.version,
    textbooks: selection.textbooks,
    tree,
    byId: new Map(tree.map((node) => [node.id, node])),
    mappedIds,
  };
}

function includeAncestors(seedIds: Set<number>, byId: Map<number, XuekeKnowledgeNode>, includeGroups: boolean): Set<number> {
  // 教材映射只给出叶子或知识点 ID；补齐祖先才能恢复可浏览的树路径。
  const included = new Set(seedIds);
  for (const id of seedIds) {
    const visited = new Set<number>([id]);
    let node = byId.get(id);
    while (node?.parent_id && !visited.has(node.parent_id)) {
      visited.add(node.parent_id);
      const parent = byId.get(node.parent_id);
      if (!parent) break;
      if (parent.type === "NODE" && !includeGroups) break;
      included.add(parent.id);
      node = parent;
    }
  }
  return included;
}

function toKnowledgePoint(node: XuekeKnowledgeNode, context: LoadedKnowledgeContext): KnowledgePoint {
  const ancestors = ancestorNames(node, context.byId);
  const textbookLabel = context.textbooks.map((book) => book.volume || book.name).join("、");
  return {
    id: `xueke:${context.courseId}:${context.grade}:${node.id}`,
    subject: context.subject,
    grade: context.grade,
    title: node.name,
    description: `来自学科网 ${context.version.name}（${textbookLabel}）知识体系${ancestors.length ? `，归属 ${ancestors.join(" / ")}` : ""}。`,
    mastery: null,
    prerequisites: ancestors.slice(-2).length ? ancestors.slice(-2) : [`${GRADE_NAMES[context.grade - 1]}学科基础`],
    questions: [],
    source: "xueke",
    externalId: node.id,
    courseId: context.courseId,
  };
}

function nodeOrder(left: XuekeKnowledgeNode, right: XuekeKnowledgeNode): number {
  return (left.root_id ?? 0) - (right.root_id ?? 0)
    || (left.depth ?? 0) - (right.depth ?? 0)
    || left.ordinal - right.ordinal
    || left.id - right.id;
}

export async function loadXuekeKnowledgePoints(subject: SubjectId, grade: number): Promise<KnowledgePoint[]> {
  const settings = getXuekeSettings();
  if (!settings) throw new Error("学科网 OpenAPI 尚未配置");
  const context = await loadKnowledgeContext(subject, grade);
  const displayIds = includeAncestors(context.mappedIds, context.byId, false);

  // 星图只取有教材依据的非分组节点；客户端再按分类渐进展开，移动端另设更小的可见上限。
  const candidates = context.tree
    .filter((node) => displayIds.has(node.id) && node.type !== "NODE")
    .sort(nodeOrder)
    .slice(0, settings.maxPointsPerGrade);
  if (!candidates.length) throw new Error("教材章节未映射到可展示的知识点");

  return candidates.map((node) => toKnowledgePoint(node, context));
}

export async function loadXuekeKnowledgeTree(subject: SubjectId, grade: number): Promise<KnowledgeTreePayload> {
  const context = await loadKnowledgeContext(subject, grade);
  const includedIds = includeAncestors(context.mappedIds, context.byId, true);
  const selectableIds = includeAncestors(context.mappedIds, context.byId, false);
  const includedNodes = context.tree.filter((node) => includedIds.has(node.id)).sort(nodeOrder);
  const childrenByParent = new Map<number, XuekeKnowledgeNode[]>();

  for (const node of includedNodes) {
    const siblings = childrenByParent.get(node.parent_id) ?? [];
    siblings.push(node);
    childrenByParent.set(node.parent_id, siblings);
  }
  for (const siblings of childrenByParent.values()) siblings.sort(nodeOrder);

  // 从父子索引重建树，并用 ancestry 同时防御循环引用和异常深度。
  const buildNode = (node: XuekeKnowledgeNode, ancestry: Set<number>): KnowledgeTreeNode | null => {
    if (ancestry.has(node.id) || ancestry.size > 20) return null;
    const nextAncestry = new Set(ancestry).add(node.id);
    const children = (childrenByParent.get(node.id) ?? [])
      .map((child) => buildNode(child, nextAncestry))
      .filter((child): child is KnowledgeTreeNode => child !== null);
    const selectable = node.type !== "NODE" && selectableIds.has(node.id);
    return {
      id: selectable ? `xueke:${context.courseId}:${context.grade}:${node.id}` : `xueke-group:${context.courseId}:${context.grade}:${node.id}`,
      title: node.name,
      kind: selectable ? "point" : "group",
      children,
      ...(selectable ? { point: toKnowledgePoint(node, context) } : {}),
    };
  };

  const roots = includedNodes
    .filter((node) => !includedIds.has(node.parent_id))
    .map((node) => buildNode(node, new Set<number>()))
    .filter((node): node is KnowledgeTreeNode => node !== null);
  const pointCount = includedNodes.filter((node) => node.type !== "NODE" && selectableIds.has(node.id)).length;
  if (!roots.length || pointCount === 0) throw new Error("学科网完整知识树为空");

  return {
    roots,
    pointCount,
    versionName: context.version.name,
    textbookNames: context.textbooks.map((book) => book.name),
    source: "xueke",
    sourceLabel: "学科网 OpenAPI",
    liveConfigured: true,
    status: "ready",
  };
}

export async function loadXuekeQuestions(externalId: number, count = 3, courseId?: number) {
  const data = await xuekeRequest("/xopqbm/questions", {
    method: "POST",
    body: { kpoint_ids: [externalId], count: Math.min(Math.max(count, 1), 10) },
  });
  // 某些响应没有 course_id；有值时必须与请求节点课程一致，缺失时保留兼容。
  const courseQuestions = courseId === undefined || !Array.isArray(data)
    ? data
    : data.filter((value) => {
        const responseCourseId = toNumber(asRecord(value)?.course_id);
        return responseCourseId === null || responseCourseId === courseId;
      });
  return mapXuekeQuestions(courseQuestions);
}
