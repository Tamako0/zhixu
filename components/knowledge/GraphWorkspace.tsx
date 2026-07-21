"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { GRADE_NAMES } from "@/data/meta";
import type { DataSource, KnowledgeLoadStatus, KnowledgePoint, SubjectMeta } from "@/types/knowledge";
import { OrbitIcon } from "../icons";

const KnowledgeGraph = dynamic(() => import("../KnowledgeGraph"), {
  ssr: false,
  loading: () => (
    <div className="graph-loading absolute inset-0 grid place-content-center justify-items-center gap-4 text-[11px] text-[#7c8c96]">
      <span className="loading-core" />
      <p className="m-0">正在建立知识空间…</p>
    </div>
  ),
});

interface GraphWorkspaceProps {
  points: KnowledgePoint[];
  subject: SubjectMeta;
  grade: number;
  selectedId: string | null;
  sourceLabel: string;
  statusLabel: string;
  notice: string;
  dataSource: DataSource;
  loadStatus: KnowledgeLoadStatus;
  loading: boolean;
  resetSignal: number;
  onRetry: () => void;
  onReset: () => void;
  onSelectPoint: (pointId: string) => void;
  onSelectGrade: (grade: number) => void;
}

export function GraphWorkspace({
  points,
  subject,
  grade,
  selectedId,
  sourceLabel,
  statusLabel,
  notice,
  dataSource,
  loadStatus,
  loading,
  resetSignal,
  onRetry,
  onReset,
  onSelectPoint,
  onSelectGrade,
}: GraphWorkspaceProps) {
  const [expandedGrades, setExpandedGrades] = useState<Set<number>>(() => new Set([grade]));
  const expansionSubjectRef = useRef(subject.id);
  const activePointCount = points.filter((point) => point.grade === grade).length;

  useEffect(() => {
    setExpandedGrades((current) => {
      // 学科切换后不沿用另一学科的展开状态；同一学科从顶部切换年级则保留已有分支。
      if (expansionSubjectRef.current !== subject.id) {
        expansionSubjectRef.current = subject.id;
        return new Set([grade]);
      }
      if (current.has(grade)) return current;
      const next = new Set(current);
      next.add(grade);
      return next;
    });
  }, [grade, subject.id]);

  const handleGradeSelect = (nextGrade: number) => {
    if (nextGrade === grade) {
      // 再次点击当前年级只切换本分支显隐，不触发重复请求，也不改变相机。
      setExpandedGrades((current) => {
        const next = new Set(current);
        if (next.has(nextGrade)) next.delete(nextGrade);
        else next.add(nextGrade);
        return next;
      });
      return;
    }

    setExpandedGrades((current) => {
      if (current.has(nextGrade)) return current;
      const next = new Set(current);
      next.add(nextGrade);
      return next;
    });
    onSelectGrade(nextGrade);
  };

  const showOnlyActiveGrade = () => setExpandedGrades(new Set([grade]));

  return (
    <div className="graph-stage relative min-h-0 min-w-0 overflow-hidden bg-navy">
      <div className="graph-copy">
        <p>{GRADE_NAMES[grade - 1]} · {subject.name}</p>
        <h1>探索知识之间的联系</h1>
        <span>点击年级查看分类 · 点击分类展开知识点 · 拖动旋转 · 滚轮缩放 · 数据源：{sourceLabel}（{statusLabel}）</span>
      </div>
      {notice ? (
        <div className="absolute left-7 right-20 top-[108px] z-[7] flex items-center justify-between gap-4 rounded-lg border border-amber-300/20 bg-amber-950/60 px-3 py-2 text-[10px] text-amber-100 backdrop-blur">
          <span>{notice}</span>
          {dataSource === "xueke" ? <button className="shrink-0 rounded border border-amber-200/30 bg-white/10 px-2 py-1 hover:bg-white/20" onClick={onRetry}>重新获取</button> : null}
        </div>
      ) : null}
      {loading ? <div className="absolute inset-0 z-[6] grid place-content-center justify-items-center gap-3 bg-[#07111d]/70 text-[11px] text-slate-300 backdrop-blur-sm"><span className="loading-core" /><span>正在从学科网整理本年级知识点…</span></div> : null}
      {!loading && activePointCount === 0 ? (
        <div className="pointer-events-none absolute inset-0 z-[4] grid place-items-center px-8 pt-20 text-center">
          <div className="max-w-sm rounded-2xl border border-white/10 bg-[#0b1927]/85 px-7 py-6 text-slate-200 shadow-2xl backdrop-blur">
            <p className="m-0 text-[10px] uppercase tracking-[0.18em] text-amber-300">{statusLabel}</p>
            <h2 className="mb-2 mt-3 font-serif text-xl font-medium">暂未取得学科网知识点</h2>
            <p className="m-0 text-[11px] leading-6 text-slate-400">
              {loadStatus === "unconfigured"
                ? "当前页面不会使用本地知识点替代。完成服务端凭据配置后，点击上方“重新获取”。"
                : "当前页面不会使用本地知识点替代。请检查接口权限、额度或服务端日志后，点击上方“重新获取”。"}
            </p>
          </div>
        </div>
      ) : null}
      <div className="graph-legend"><span><i className="root-dot" /> 年级主干</span><span><i className="category-dot" style={{ borderColor: subject.color }} /> 知识分类</span><span><i className="node-dot" style={{ background: subject.color }} /> 知识点</span><span>已展开 {expandedGrades.size} 个年级</span><span className="mobile-point-limit">移动端最多显示 24 个知识点</span></div>
      <div className="graph-actions">
        {expandedGrades.size !== 1 || !expandedGrades.has(grade) ? <button type="button" onClick={showOnlyActiveGrade}>仅看当前</button> : null}
        <button type="button" onClick={onReset}><OrbitIcon aria-hidden="true" /> 重置视角</button>
      </div>
      <div className="canvas-wrap absolute inset-0">
        <KnowledgeGraph
          points={points}
          subject={subject}
          activeGrade={grade}
          expandedGrades={expandedGrades}
          selectedId={selectedId}
          onSelect={onSelectPoint}
          onGradeSelect={handleGradeSelect}
          resetSignal={resetSignal}
        />
      </div>
      <div className="canvas-vignette" aria-hidden="true" />
    </div>
  );
}
