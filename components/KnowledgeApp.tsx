"use client";

import { useState } from "react";
import { useKnowledgeWorkspace } from "@/hooks/useKnowledgeWorkspace";
import type { KnowledgePayload, KnowledgePoint, SubjectId } from "@/types/knowledge";
import { AiTutor } from "./AiTutor";
import { AppHeader } from "./app/AppHeader";
import { ContextBar } from "./app/ContextBar";
import { WorkspaceNavigation, type WorkspaceView } from "./app/WorkspaceNavigation";
import { GraphWorkspace } from "./knowledge/GraphWorkspace";
import { KnowledgeList } from "./KnowledgeList";
import { QuestionPanel } from "./QuestionPanel";

interface KnowledgeAppProps {
  initialPayload: KnowledgePayload;
}

export function KnowledgeApp({ initialPayload }: KnowledgeAppProps) {
  // 页面容器只协调跨视图状态；请求、缓存和重型渲染分别下沉到 Hook/功能组件。
  const workspace = useKnowledgeWorkspace(initialPayload);
  const [detailOpen, setDetailOpen] = useState(false);
  const [activeView, setActiveView] = useState<WorkspaceView>("graph");
  const [listPointCount, setListPointCount] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [resetSignal, setResetSignal] = useState(0);

  const changeContext = (subjectId: SubjectId, grade: number, force = false) => {
    // 切换课程上下文时关闭旧详情并清空只针对旧节点的搜索条件。
    setListPointCount(null);
    setDetailOpen(false);
    setQuery("");
    void workspace.selectContext(subjectId, grade, force);
  };

  const choosePoint = (point: KnowledgePoint) => {
    workspace.choosePoint(point);
    setDetailOpen(true);
    setQuery("");
  };

  const chooseSearchResult = (point: KnowledgePoint) => {
    // 顶部搜索只索引星图精选点，选中后统一回到星图并打开详情。
    choosePoint(point);
    setActiveView("graph");
  };

  const changeView = (view: WorkspaceView) => {
    setActiveView(view);
    setDetailOpen(false);
  };

  return (
    <main
      className="app-shell grid h-dvh min-h-screen grid-rows-[70px_62px_minmax(0,1fr)] overflow-hidden"
      style={{ "--subject-color": workspace.subject.color } as React.CSSProperties}
    >
      <AppHeader
        subject={workspace.subject}
        grade={workspace.grade}
        activePoints={workspace.activePoints}
        loading={workspace.knowledgeLoading}
        query={query}
        onQueryChange={setQuery}
        onSelectPoint={chooseSearchResult}
        onSearchFocus={() => setDetailOpen(false)}
      />

      <ContextBar
        subjectId={workspace.subjectId}
        grade={workspace.grade}
        onChange={changeContext}
      />

      <section className="workspace grid min-h-0 grid-cols-[76px_minmax(440px,1fr)_minmax(320px,390px)]">
        <WorkspaceNavigation activeView={activeView} onChange={changeView} />

        {activeView === "graph" ? (
          <GraphWorkspace
            points={workspace.subjectPoints}
            subject={workspace.subject}
            grade={workspace.grade}
            selectedId={workspace.selectedId}
            sourceLabel={workspace.sourceLabel}
            statusLabel={workspace.statusLabel}
            notice={workspace.notice}
            dataSource={workspace.dataSource}
            loadStatus={workspace.loadStatus}
            loading={workspace.knowledgeLoading}
            resetSignal={resetSignal}
            onRetry={() => changeContext(workspace.subjectId, workspace.grade, true)}
            onReset={() => setResetSignal((value) => value + 1)}
            onSelectPoint={(pointId) => {
              const point = workspace.points.find((item) => item.id === pointId);
              if (point) choosePoint(point);
            }}
            onSelectGrade={(grade) => changeContext(workspace.subjectId, grade)}
          />
        ) : activeView === "list" ? (
          <KnowledgeList
            subjectId={workspace.subjectId}
            subject={workspace.subject}
            grade={workspace.grade}
            selectedId={workspace.selectedId}
            onSelect={choosePoint}
            onPointCountChange={setListPointCount}
          />
        ) : (
          <AiTutor
            subjectId={workspace.subjectId}
            subject={workspace.subject}
            grade={workspace.grade}
            selectedPoint={workspace.selectedPoint}
            onClearPoint={() => {
              workspace.clearSelectedPoint();
              setDetailOpen(false);
            }}
          />
        )}

        {activeView !== "ai" ? (
          <QuestionPanel
            key={workspace.selectedId ?? "empty"}
            point={workspace.selectedPoint}
            subject={workspace.subject}
            totalPoints={activeView === "list" ? listPointCount ?? workspace.activePoints.length : workspace.activePoints.length}
            mobileOpen={detailOpen}
            onClose={() => setDetailOpen(false)}
          />
        ) : null}
      </section>
    </main>
  );
}
