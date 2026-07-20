"use client";

import dynamic from "next/dynamic";
import { memo, useEffect, useState } from "react";
import type { ChatMessage } from "./types";
import { SparkIcon } from "../icons";

const MarkdownMessage = dynamic(
  () => import("../MarkdownMessage").then((module) => module.MarkdownMessage),
  { loading: () => <span className="whitespace-pre-wrap">正在整理回答…</span> },
);

const FIRST_TOKEN_STAGES = [
  { after: 0, label: "正在连接豆包模型" },
  { after: 3, label: "正在理解你的问题" },
  { after: 8, label: "正在组织回答" },
  { after: 20, label: "模型仍在认真思考" },
] as const;

const FirstTokenWait = memo(function FirstTokenWait() {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    const startedAt = Date.now();
    const updateElapsed = () => setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    const timer = window.setInterval(updateElapsed, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // 等待提示随时间渐进更新，让首 token 延迟可感知但不伪造流式内容。
  const stage = FIRST_TOKEN_STAGES.reduce<string>(
    (current, item) => elapsedSeconds >= item.after ? item.label : current,
    FIRST_TOKEN_STAGES[0].label,
  );

  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#6f797c]" role="status" aria-label={`AI ${stage}，已等待 ${elapsedSeconds} 秒`}>
      <span className="ai-thinking inline-flex items-center gap-1" aria-hidden="true"><i /><i /><i /></span>
      <span>{stage}</span>
      <span className="rounded-full bg-[#f1f0eb] px-2 py-0.5 text-[10px] tabular-nums text-[#92999a]">已等待 {elapsedSeconds} 秒</span>
    </span>
  );
});

interface AiChatMessageProps {
  message: ChatMessage;
  subjectColor: string;
  streaming: boolean;
}

export const AiChatMessage = memo(function AiChatMessage({ message, subjectColor, streaming }: AiChatMessageProps) {
  const fromUser = message.role === "user";
  return (
    <article className={`flex gap-3 ${fromUser ? "justify-end" : "justify-start"}`}>
      {!fromUser ? (
        <span className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-white" style={{ background: subjectColor }} aria-hidden="true"><SparkIcon className="h-4 w-4" /></span>
      ) : null}
      <div className={`max-w-[82%] min-w-0 ${fromUser ? "order-first" : ""}`}>
        {message.pointTitle ? <p className="mb-1 mr-1 text-right text-[9px] text-[#8f9798]">关联知识点 · {message.pointTitle}</p> : null}
        <div
          className={`rounded-2xl px-4 py-3 text-[14px] leading-7 shadow-sm ${fromUser ? "whitespace-pre-wrap rounded-br-md text-white" : "rounded-bl-md border border-[#e1ded5] bg-white text-[#344249]"}`}
          style={fromUser ? { background: subjectColor } : undefined}
        >
          {message.content ? (
            fromUser ? message.content : <MarkdownMessage content={message.content} streaming={streaming} />
          ) : (
            streaming ? <FirstTokenWait /> : <span className="ai-thinking inline-flex items-center gap-1" aria-label="AI 正在思考"><i /><i /><i /></span>
          )}
        </div>
      </div>
    </article>
  );
});
