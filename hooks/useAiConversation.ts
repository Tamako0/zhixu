"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ChatMessage } from "@/components/ai/types";
import { GRADE_NAMES } from "@/data/meta";
import { fetchAiStatus, openAiChatStream, parseAiStreamData } from "@/lib/api/ai";
import { getApiErrorMessage } from "@/lib/api/http";
import type { KnowledgePoint, SubjectId, SubjectMeta } from "@/types/knowledge";

// 会话仅保存在当前页面内存中，并按学科/年级隔离；不代表用户持久学习记录。
const sessionCache = new Map<string, ChatMessage[]>();

function createGreeting(subject: SubjectMeta, grade: number): ChatMessage {
  return {
    id: `greeting:${subject.id}:${grade}`,
    role: "assistant",
    localGreeting: true,
    content: `你好，我是你的 ${GRADE_NAMES[grade - 1]}${subject.name}学习助教。你可以让我解释概念、梳理解题思路，或者根据当前知识点出一道练习。`,
  };
}

function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return `${prefix}:${crypto.randomUUID()}`;
  return `${prefix}:${Date.now()}:${Math.random().toString(16).slice(2)}`;
}

interface UseAiConversationOptions {
  subjectId: SubjectId;
  subject: SubjectMeta;
  grade: number;
  selectedPoint: KnowledgePoint | null;
}

export function useAiConversation({ subjectId, subject, grade, selectedPoint }: UseAiConversationOptions) {
  const sessionKey = `${subjectId}:${grade}`;
  const [messages, setMessages] = useState<ChatMessage[]>(() => sessionCache.get(sessionKey) ?? [createGreeting(subject, grade)]);
  const [input, setInput] = useState("");
  const [generating, setGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [modelLabel, setModelLabel] = useState("豆包在线模型");
  const abortRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const logRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // 切换课程上下文时停止旧流，并恢复对应学科年级的会话。
    abortRef.current?.abort();
    const nextMessages = sessionCache.get(sessionKey) ?? [createGreeting(subject, grade)];
    setMessages(nextMessages);
    setInput("");
    setGenerating(false);
    setErrorMessage("");
  }, [grade, sessionKey, subject]);

  useEffect(() => {
    sessionCache.set(sessionKey, messages);
  }, [messages, sessionKey]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchAiStatus(controller.signal)
      .then((payload) => {
        setConfigured(Boolean(payload.configured));
        if (payload.model) setModelLabel(payload.model);
      })
      .catch(() => {
        if (!controller.signal.aborted) setConfigured(null);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTo({ top: log.scrollHeight, behavior: generating ? "auto" : "smooth" });
  }, [generating, messages]);

  const prompts = useMemo(() => {
    if (selectedPoint) {
      return [
        `用生活中的例子解释“${selectedPoint.title}”`,
        `梳理“${selectedPoint.title}”的解题步骤`,
        `围绕“${selectedPoint.title}”出一道基础题`,
      ];
    }
    if (subjectId === "math") return ["帮我总结本年级易错点", "用图景解释一个数学概念", "出一道循序渐进的练习"];
    if (subjectId === "english") return ["帮我讲一个核心语法点", "设计一组单词记忆练习", "陪我练习一段英语对话"];
    return ["帮我梳理一篇课文的结构", "讲解一个阅读答题方法", "出一道古诗文理解题"];
  }, [selectedPoint, subjectId]);

  const updateAssistant = (assistantId: string, content: string) => {
    setMessages((current) => current.map((message) => message.id === assistantId ? { ...message, content } : message));
  };

  const sendMessage = async (preset?: string) => {
    const content = (preset ?? input).trim();
    if (!content || generating || configured === false) return;

    const userMessage: ChatMessage = {
      id: createId("user"),
      role: "user",
      content,
      pointTitle: selectedPoint?.title,
    };
    const assistantId = createId("assistant");
    const assistantMessage: ChatMessage = { id: assistantId, role: "assistant", content: "" };
    // 本地欢迎语只用于 UI；模型只接收最近的真实 user/assistant 历史。
    const history = [...messages, userMessage]
      .filter((message) => !message.localGreeting)
      .slice(-12)
      .map(({ role, content: messageContent }) => ({ role, content: messageContent }));

    setMessages((current) => [...current, userMessage, assistantMessage]);
    setInput("");
    setErrorMessage("");
    setGenerating(true);
    const controller = new AbortController();
    abortRef.current = controller;
    let pendingRender: number | null = null;
    let pendingAnswer = "";
    const renderAssistant = (nextAnswer: string, flush = false) => {
      // SSE delta 可能非常碎，用每帧最多一次 setState 限制 Markdown 重解析频率。
      pendingAnswer = nextAnswer;
      if (flush) {
        if (pendingRender !== null) cancelAnimationFrame(pendingRender);
        pendingRender = null;
        updateAssistant(assistantId, pendingAnswer);
        return;
      }
      if (pendingRender !== null) return;
      pendingRender = requestAnimationFrame(() => {
        pendingRender = null;
        updateAssistant(assistantId, pendingAnswer);
      });
    };

    try {
      const opened = await openAiChatStream({
        messages: history,
        context: {
          subjectId,
          grade,
          ...(selectedPoint ? { knowledgePointId: selectedPoint.id } : {}),
        },
      }, controller.signal);

      const reader = opened.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let answer = "";
      let streamDone = false;

      while (!streamDone) {
        const chunk = await reader.read();
        if (chunk.done) break;
        const decoded = decoder.decode(chunk.value, { stream: true });

        if (!opened.isSse) {
          answer += decoded;
          renderAssistant(answer);
          continue;
        }

        // 网络 chunk 可能截断在任意字符处，必须按 SSE 空行边界累计解析。
        buffer += decoded.replace(/\r\n/g, "\n");
        let boundary = buffer.indexOf("\n\n");
        while (boundary >= 0) {
          const event = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const data = event.split("\n")
            .filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5).trimStart())
            .join("\n");
          if (data) {
            const parsed = parseAiStreamData(data);
            if (parsed.error) throw new Error(parsed.error);
            answer += parsed.delta;
            streamDone = parsed.done;
            if (parsed.delta) renderAssistant(answer);
          }
          if (streamDone) break;
          boundary = buffer.indexOf("\n\n");
        }
      }

      renderAssistant(answer, true);
      if (!answer.trim()) throw new Error("AI 未返回有效内容，请重试。");
    } catch (error) {
      if (pendingRender !== null) cancelAnimationFrame(pendingRender);
      pendingRender = null;
      if (controller.signal.aborted) {
        // 主动停止时保留已经生成的答案；尚无内容则显示明确停止状态。
        if (pendingAnswer.trim()) {
          updateAssistant(assistantId, pendingAnswer);
        } else {
          setMessages((current) => current.map((message) => message.id === assistantId && !message.content.trim()
            ? { ...message, content: "已停止生成。" }
            : message));
        }
      } else {
        setMessages((current) => current.filter((message) => message.id !== assistantId && message.id !== userMessage.id));
        setInput(content);
        setErrorMessage(getApiErrorMessage(error, "AI 服务暂时无法回答，请稍后重试。"));
      }
    } finally {
      if (pendingRender !== null) cancelAnimationFrame(pendingRender);
      if (abortRef.current === controller) abortRef.current = null;
      setGenerating(false);
      requestAnimationFrame(() => textareaRef.current?.focus());
    }
  };

  const clearConversation = () => {
    abortRef.current?.abort();
    const greeting = [createGreeting(subject, grade)];
    setMessages(greeting);
    sessionCache.set(sessionKey, greeting);
    setGenerating(false);
    setErrorMessage("");
  };

  return {
    messages,
    input,
    setInput,
    generating,
    errorMessage,
    configured,
    modelLabel,
    prompts,
    textareaRef,
    logRef,
    sendMessage,
    stopGenerating: () => abortRef.current?.abort(),
    clearConversation,
  };
}
