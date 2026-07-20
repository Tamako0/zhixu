"use client";

import { GRADE_NAMES } from "@/data/meta";
import { useKnowledgeTree } from "@/hooks/useKnowledgeTree";
import type { KnowledgePoint, SubjectId, SubjectMeta } from "@/types/knowledge";
import { BookIcon, ChevronIcon, SearchIcon } from "./icons";

interface KnowledgeListProps {
  subjectId: SubjectId;
  subject: SubjectMeta;
  grade: number;
  selectedId: string | null;
  onSelect: (point: KnowledgePoint) => void;
  onPointCountChange?: (count: number | null) => void;
}

export function KnowledgeList({ subjectId, subject, grade, selectedId, onSelect, onPointCountChange }: KnowledgeListProps) {
  const tree = useKnowledgeTree({ subjectId, grade, onPointCountChange });
  const { payload, status, errorMessage, query, expandedIds, searching, rows, pointCounts } = tree;

  return (
    <section className="knowledge-list-stage relative flex min-h-0 min-w-0 flex-col overflow-hidden bg-[#f3f1ea]" aria-labelledby="knowledge-list-title">
      <header className="border-b border-[#ddd9cf] bg-[#faf9f5]/95 px-6 pb-5 pt-6 backdrop-blur">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="m-0 text-[10px] font-semibold tracking-[0.16em]" style={{ color: subject.color }}>{GRADE_NAMES[grade - 1]} · {subject.name}</p>
            <h1 className="mb-1 mt-2 font-serif text-[28px] font-semibold tracking-[0.04em] text-[#1c2a34]" id="knowledge-list-title">完整知识清单</h1>
            <p className="m-0 text-[12px] leading-6 text-[#788287]">按学科网知识体系浏览本教材映射的全部知识点，点击知识点可查看推荐练习。</p>
          </div>
          {payload ? (
            <div className="rounded-xl border border-[#ddd9cf] bg-white px-4 py-3 text-right shadow-[0_8px_28px_rgba(28,42,52,0.05)]">
              <strong className="block font-serif text-[24px] leading-none text-[#1c2a34]">{payload.pointCount}</strong>
              <span className="mt-1 block text-[9px] tracking-[0.12em] text-[#8d9698]">可学习知识点</span>
            </div>
          ) : null}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <label className="relative min-w-[220px] flex-1">
            <SearchIcon aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a9496]" />
            <span className="sr-only">搜索当前知识树</span>
            <input
              className="h-10 w-full rounded-lg border border-[#dcd9d0] bg-white pl-9 pr-3 text-[13px] text-[#1c2a34] outline-none transition focus:border-[var(--subject-color)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--subject-color)_14%,transparent)]"
              value={query}
              onChange={(event) => tree.setQuery(event.target.value)}
              placeholder="搜索当前年级全部知识点"
              disabled={status !== "ready"}
            />
          </label>
          <button
            className="h-10 rounded-lg border border-[#dcd9d0] bg-white px-3 text-[11px] text-[#5f6b70] transition hover:border-[#bfc2bc] hover:text-[#1c2a34] disabled:opacity-40"
            type="button"
            onClick={tree.expandAll}
            disabled={!payload || searching}
          >展开全部</button>
          <button
            className="h-10 rounded-lg border border-[#dcd9d0] bg-white px-3 text-[11px] text-[#5f6b70] transition hover:border-[#bfc2bc] hover:text-[#1c2a34] disabled:opacity-40"
            type="button"
            onClick={tree.collapseAll}
            disabled={!payload || searching}
          >收起全部</button>
        </div>

        {payload ? (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-[#8a9395]">
            <span className="inline-flex items-center gap-1.5"><i className="h-1.5 w-1.5 rounded-full" style={{ background: subject.color }} />{payload.sourceLabel}</span>
            {payload.versionName ? <span>{payload.versionName}</span> : null}
            {payload.textbookNames.length ? <span className="truncate">{payload.textbookNames.join(" · ")}</span> : null}
          </div>
        ) : null}
      </header>

      <div className="knowledge-list-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6" role="tree" aria-label={`${GRADE_NAMES[grade - 1]}${subject.name}知识树`}>
        {status === "loading" ? (
          <div className="grid min-h-[300px] place-content-center justify-items-center gap-4 text-[12px] text-[#7b868a]" aria-live="polite">
            <span className="loading-core" />
            <p className="m-0">正在从学科网整理完整知识体系…</p>
          </div>
        ) : status === "error" ? (
          <div className="mx-auto mt-16 max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm" role="alert">
            <BookIcon className="mx-auto h-8 w-8 text-rose-400" aria-hidden="true" />
            <h2 className="mb-2 mt-4 font-serif text-xl text-[#1c2a34]">知识清单暂不可用</h2>
            <p className="m-0 text-[12px] leading-6 text-[#748087]">{errorMessage}</p>
            <button className="mt-4 rounded-lg px-4 py-2 text-[12px] text-white" style={{ background: subject.color }} onClick={tree.retry}>重新加载</button>
          </div>
        ) : rows.length === 0 ? (
          <div className="grid min-h-[260px] place-content-center justify-items-center text-center text-[#7c878b]">
            <SearchIcon className="h-8 w-8 opacity-40" aria-hidden="true" />
            <h2 className="mb-1 mt-4 font-serif text-xl text-[#1c2a34]">没有找到“{query.trim()}”</h2>
            <p className="m-0 text-[12px]">换一个更短的知识点名称试试。</p>
          </div>
        ) : (
          <div className="mx-auto max-w-4xl overflow-hidden rounded-xl border border-[#dfdbd1] bg-[#fbfaf7] shadow-[0_14px_50px_rgba(28,42,52,0.06)]">
            {rows.map(({ node, depth }) => {
              const selected = node.kind === "point" && node.id === selectedId;
              const expanded = searching || expandedIds.has(node.id);
              const hasChildren = node.children.length > 0;
              return (
                <div
                  className={`knowledge-tree-row group flex min-h-[48px] items-stretch border-b border-[#ebe8e0] last:border-b-0 ${selected ? "bg-white" : "hover:bg-white/80"}`}
                  key={node.id}
                  role="treeitem"
                  aria-level={depth + 1}
                  aria-selected={selected}
                  {...(hasChildren ? { "aria-expanded": expanded } : {})}
                  style={{ paddingLeft: `${Math.min(depth, 9) * 18 + 8}px`, boxShadow: selected ? `inset 3px 0 ${subject.color}` : undefined }}
                >
                  {hasChildren ? (
                    <button
                      className="grid w-9 shrink-0 place-items-center border-0 bg-transparent text-[#92999a] hover:text-[#1c2a34] disabled:opacity-40"
                      type="button"
                      onClick={() => tree.toggleNode(node.id)}
                      aria-label={`${expanded ? "收起" : "展开"}${node.title}`}
                      disabled={searching}
                    >
                      <ChevronIcon aria-hidden="true" className={`h-4 w-4 transition-transform ${expanded ? "rotate-90" : ""}`} />
                    </button>
                  ) : <span className="w-9 shrink-0" aria-hidden="true" />}

                  <button
                    className="flex min-w-0 flex-1 items-center gap-3 border-0 bg-transparent py-2.5 pr-3 text-left"
                    type="button"
                    onClick={() => node.kind === "point" && node.point ? onSelect(node.point) : tree.toggleNode(node.id)}
                  >
                    <span
                      className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border text-[10px] font-semibold ${node.kind === "point" ? "bg-white" : "border-[#dedbd2] bg-[#f1efe8] text-[#7f888a]"}`}
                      style={node.kind === "point" ? { color: subject.color, borderColor: `${subject.color}45`, background: subject.softColor } : undefined}
                    >{node.kind === "point" ? "点" : "类"}</span>
                    <span className="min-w-0 flex-1">
                      <strong className={`block truncate text-[13px] font-medium ${selected ? "text-[#15232d]" : "text-[#344249]"}`}>{node.title}</strong>
                      {node.kind === "group" ? <small className="mt-0.5 block text-[9px] text-[#969c9c]">{pointCounts.get(node.id) ?? 0} 个下级知识点</small> : null}
                    </span>
                    {node.kind === "point" ? <span className="shrink-0 text-[9px] tracking-[0.08em] text-[#9aa0a0] group-hover:text-[var(--subject-color)]">查看练习</span> : null}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
