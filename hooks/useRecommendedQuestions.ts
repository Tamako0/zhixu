"use client";

import { useEffect, useState } from "react";
import { getApiErrorMessage } from "@/lib/api/http";
import { fetchRecommendedQuestions } from "@/lib/api/knowledge";
import type { KnowledgePoint, Question } from "@/types/knowledge";

export type QuestionStatus = "idle" | "loading" | "ready" | "error";

export function useRecommendedQuestions(point: KnowledgePoint | null) {
  const [questions, setQuestions] = useState<Question[]>(point?.questions ?? []);
  const [status, setStatus] = useState<QuestionStatus>(point?.source === "xueke" ? "loading" : "ready");
  const [errorMessage, setErrorMessage] = useState("");
  const [retrySignal, setRetrySignal] = useState(0);

  useEffect(() => {
    if (!point || point.source !== "xueke") {
      setQuestions(point?.questions ?? []);
      setStatus("ready");
      return;
    }

    // 知识点切换或组件卸载会取消旧请求，避免旧题目短暂显示在新节点下。
    const controller = new AbortController();
    setStatus("loading");
    setErrorMessage("");

    void fetchRecommendedQuestions(point.id, { signal: controller.signal })
      .then((nextQuestions) => {
        setQuestions(nextQuestions);
        setStatus("ready");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setQuestions([]);
        setStatus("error");
        setErrorMessage(getApiErrorMessage(error, "推荐题加载失败"));
      });

    return () => controller.abort();
  }, [point, retrySignal]);

  return {
    questions,
    status,
    errorMessage,
    retry: () => setRetrySignal((value) => value + 1),
  };
}
