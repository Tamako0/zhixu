"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { getApiErrorMessage } from "@/lib/api/http";
import { fetchKnowledgeTree } from "@/lib/api/knowledge";
import type { KnowledgeTreeNode, KnowledgeTreePayload, SubjectId } from "@/types/knowledge";

type TreeStatus = "loading" | "ready" | "error";

export interface VisibleKnowledgeRow {
  node: KnowledgeTreeNode;
  depth: number;
}

// 完整树体积较大，仅在当前页面会话中按学科/年级复用，不做持久化。
const treeCache = new Map<string, KnowledgeTreePayload>();

function collectExpandableIds(nodes: KnowledgeTreeNode[], depthLimit = Number.POSITIVE_INFINITY): Set<string> {
  const ids = new Set<string>();
  const visit = (items: KnowledgeTreeNode[], depth: number) => {
    for (const node of items) {
      if (node.children.length) {
        if (depth < depthLimit) ids.add(node.id);
        visit(node.children, depth + 1);
      }
    }
  };
  visit(nodes, 0);
  return ids;
}

function filterTree(nodes: KnowledgeTreeNode[], rawQuery: string): KnowledgeTreeNode[] {
  const query = rawQuery.trim().toLocaleLowerCase("zh-CN");
  if (!query) return nodes;

  return nodes.flatMap((node) => {
    const matches = node.title.toLocaleLowerCase("zh-CN").includes(query);
    if (matches) return [node];
    // 子节点命中时保留祖先副本，从而在搜索结果中展示完整路径。
    const children = filterTree(node.children, query);
    return children.length ? [{ ...node, children }] : [];
  });
}

function flattenTree(nodes: KnowledgeTreeNode[], expandedIds: Set<string>, forceExpanded: boolean): VisibleKnowledgeRow[] {
  // UI 使用扁平行渲染树；搜索时忽略折叠状态，确保所有匹配路径可见。
  const rows: VisibleKnowledgeRow[] = [];
  const visit = (items: KnowledgeTreeNode[], depth: number) => {
    for (const node of items) {
      rows.push({ node, depth });
      if (node.children.length && (forceExpanded || expandedIds.has(node.id))) visit(node.children, depth + 1);
    }
  };
  visit(nodes, 0);
  return rows;
}

function countPoints(nodes: KnowledgeTreeNode[]): Map<string, number> {
  // 自底向上缓存每个分组的全部后代知识点数量，渲染行时可 O(1) 查询。
  const counts = new Map<string, number>();
  const visit = (node: KnowledgeTreeNode): number => {
    const count = (node.kind === "point" ? 1 : 0) + node.children.reduce((sum, child) => sum + visit(child), 0);
    counts.set(node.id, count);
    return count;
  };
  nodes.forEach(visit);
  return counts;
}

interface UseKnowledgeTreeOptions {
  subjectId: SubjectId;
  grade: number;
  enabled?: boolean;
}

interface TreeSnapshot {
  cacheKey: string;
  payload: KnowledgeTreePayload | null;
  status: TreeStatus;
  errorMessage: string;
}

export function useKnowledgeTree({ subjectId, grade, enabled = true }: UseKnowledgeTreeOptions) {
  const cacheKey = `${subjectId}:${grade}`;
  const [snapshot, setSnapshot] = useState<TreeSnapshot>(() => {
    const cached = treeCache.get(cacheKey) ?? null;
    return {
      cacheKey,
      payload: cached,
      status: cached ? "ready" : "loading",
      errorMessage: "",
    };
  });
  const [retrySignal, setRetrySignal] = useState(0);
  const [query, setQuery] = useState("");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const deferredQuery = useDeferredValue(query);
  // 课程上下文切换后先屏蔽旧快照，避免完整树和顶部搜索短暂显示上一年级的数据。
  const payload = snapshot.cacheKey === cacheKey ? snapshot.payload : null;
  const status: TreeStatus = snapshot.cacheKey === cacheKey ? snapshot.status : "loading";
  const errorMessage = snapshot.cacheKey === cacheKey ? snapshot.errorMessage : "";

  useEffect(() => {
    setQuery("");
    // 完整树只在知识清单视图启用，保留原有按需加载策略。
    if (!enabled) return;

    const cached = treeCache.get(cacheKey);
    if (cached) {
      setSnapshot({ cacheKey, payload: cached, status: "ready", errorMessage: "" });
      return;
    }

    const controller = new AbortController();
    setSnapshot({ cacheKey, payload: null, status: "loading", errorMessage: "" });

    void fetchKnowledgeTree(subjectId, grade, { signal: controller.signal }).then((nextPayload) => {
      treeCache.set(cacheKey, nextPayload);
      setSnapshot({ cacheKey, payload: nextPayload, status: "ready", errorMessage: "" });
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      setSnapshot({
        cacheKey,
        payload: null,
        status: "error",
        errorMessage: getApiErrorMessage(error, "完整知识树加载失败"),
      });
    });

    return () => controller.abort();
  }, [cacheKey, enabled, grade, retrySignal, subjectId]);

  useEffect(() => {
    if (!payload) {
      setExpandedIds(new Set());
      return;
    }
    // 初次只展开前两层，在“可浏览”与一次性 DOM 数量之间取平衡。
    setExpandedIds(collectExpandableIds(payload.roots, 2));
  }, [cacheKey, payload]);

  const filteredRoots = useMemo(() => payload ? filterTree(payload.roots, deferredQuery) : [], [deferredQuery, payload]);
  const allExpandableIds = useMemo(() => payload ? collectExpandableIds(payload.roots) : new Set<string>(), [payload]);
  const pointCounts = useMemo(() => payload ? countPoints(payload.roots) : new Map<string, number>(), [payload]);
  const searching = deferredQuery.trim().length > 0;
  const rows = useMemo(
    () => flattenTree(filteredRoots, expandedIds, searching),
    [expandedIds, filteredRoots, searching],
  );

  const toggleNode = (nodeId: string) => {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  return {
    payload,
    status,
    errorMessage,
    query,
    setQuery,
    expandedIds,
    searching,
    rows,
    pointCounts,
    retry: () => setRetrySignal((value) => value + 1),
    expandAll: () => setExpandedIds(new Set(allExpandableIds)),
    collapseAll: () => setExpandedIds(new Set()),
    toggleNode,
  };
}

export type KnowledgeTreeController = ReturnType<typeof useKnowledgeTree>;
