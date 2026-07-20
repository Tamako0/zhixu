"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SUBJECTS } from "@/data/meta";
import { getApiErrorMessage, getApiErrorPayload } from "@/lib/api/http";
import { fetchKnowledgePoints } from "@/lib/api/knowledge";
import type {
  DataSource,
  KnowledgeLoadStatus,
  KnowledgePayload,
  KnowledgePoint,
  SubjectId,
} from "@/types/knowledge";

function replaceContextPoints(
  current: KnowledgePoint[],
  incoming: KnowledgePoint[],
  subject: SubjectId,
  grade: number,
): KnowledgePoint[] {
  // 只替换目标学科年级，保留会话中已加载的其他上下文供快速切回。
  return [
    ...current.filter((point) => point.subject !== subject || point.grade !== grade),
    ...incoming,
  ];
}

export function useKnowledgeWorkspace(initialPayload: KnowledgePayload) {
  const initialPoint = initialPayload.points.find((point) => point.subject === "math" && point.grade === 8)
    ?? initialPayload.points[0]
    ?? null;
  const [points, setPoints] = useState(initialPayload.points);
  const [subjectId, setSubjectId] = useState<SubjectId>("math");
  const [grade, setGrade] = useState(8);
  const [selectedPoint, setSelectedPoint] = useState<KnowledgePoint | null>(initialPoint);
  const [knowledgeLoading, setKnowledgeLoading] = useState(false);
  const [notice, setNotice] = useState(initialPayload.notice ?? "");
  const [dataSource, setDataSource] = useState<DataSource>(initialPayload.source);
  const [sourceLabel, setSourceLabel] = useState(initialPayload.sourceLabel);
  const [loadStatus, setLoadStatus] = useState<KnowledgeLoadStatus>(initialPayload.status);
  const requestRef = useRef<AbortController | null>(null);

  const subject = SUBJECTS.find((item) => item.id === subjectId) ?? SUBJECTS[1];
  const subjectPoints = useMemo(
    () => points.filter((point) => point.subject === subjectId),
    [points, subjectId],
  );
  const activePoints = useMemo(
    () => subjectPoints.filter((point) => point.grade === grade),
    [grade, subjectPoints],
  );
  const statusLabel = loadStatus === "ready"
    ? dataSource === "xueke" ? "已连接" : "演示模式"
    : loadStatus === "unconfigured" ? "未配置" : "连接失败";

  useEffect(() => () => requestRef.current?.abort(), []);

  const selectContext = async (nextSubject: SubjectId, nextGrade: number, force = false) => {
    // 先中止旧请求，防止较慢的旧响应覆盖用户刚选择的新学科/年级。
    requestRef.current?.abort();
    setSubjectId(nextSubject);
    setGrade(nextGrade);
    setNotice("");

    const existing = points.find((point) => point.subject === nextSubject && point.grade === nextGrade);
    // 同来源且状态正常时复用内存数据；force 用于显式“重新获取”。
    if (!force && existing && existing.source === dataSource && loadStatus === "ready") {
      setSelectedPoint(existing);
      setDataSource(existing.source);
      setSourceLabel(existing.source === "xueke" ? "学科网 OpenAPI" : "本地演示数据");
      setLoadStatus("ready");
      setNotice(existing.source === "demo" ? initialPayload.notice ?? "" : "");
      setKnowledgeLoading(false);
      return;
    }

    const controller = new AbortController();
    requestRef.current = controller;
    setSelectedPoint(null);
    setKnowledgeLoading(true);

    try {
      const payload = await fetchKnowledgePoints(nextSubject, nextGrade, { signal: controller.signal });
      if (controller.signal.aborted) return;
      setDataSource(payload.source);
      setSourceLabel(payload.sourceLabel);
      setLoadStatus(payload.status);
      setPoints((current) => replaceContextPoints(current, payload.points, nextSubject, nextGrade));
      setSelectedPoint(payload.points[0] ?? null);
      setNotice(payload.notice ?? "");
    } catch (error) {
      if (controller.signal.aborted) return;
      const failure = getApiErrorPayload<Partial<KnowledgePayload>>(error);
      setPoints((current) => replaceContextPoints(current, [], nextSubject, nextGrade));
      setSelectedPoint(null);
      setDataSource(failure?.source ?? "xueke");
      setSourceLabel(failure?.sourceLabel ?? "学科网 OpenAPI");
      setLoadStatus(failure?.status ?? "error");
      setNotice(getApiErrorMessage(error, "学科网知识点加载失败，请稍后重试。"));
    } finally {
      if (!controller.signal.aborted) setKnowledgeLoading(false);
    }
  };

  const choosePoint = (point: KnowledgePoint) => {
    // 星图、清单和搜索共用此入口，保证选中节点与课程上下文始终一致。
    setSubjectId(point.subject);
    setGrade(point.grade);
    setSelectedPoint(point);
    setDataSource(point.source);
    setSourceLabel(point.source === "xueke" ? "学科网 OpenAPI" : "本地演示数据");
    setLoadStatus("ready");
    setNotice(point.source === "demo" ? initialPayload.notice ?? "" : "");
  };

  const clearSelectedPoint = () => setSelectedPoint(null);

  return {
    points,
    subjectId,
    subject,
    grade,
    selectedPoint,
    selectedId: selectedPoint?.id ?? null,
    subjectPoints,
    activePoints,
    knowledgeLoading,
    notice,
    dataSource,
    sourceLabel,
    loadStatus,
    statusLabel,
    selectContext,
    choosePoint,
    clearSelectedPoint,
  };
}
