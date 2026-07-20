"use client";

import type { RefObject } from "react";
import { GRADE_NAMES } from "@/data/meta";
import type { KnowledgePoint, SubjectMeta } from "@/types/knowledge";
import { ArrowIcon, CloseIcon } from "../icons";

interface AiComposerProps {
  input: string;
  prompts: string[];
  showPrompts: boolean;
  generating: boolean;
  configured: boolean | null;
  errorMessage: string;
  subject: SubjectMeta;
  grade: number;
  selectedPoint: KnowledgePoint | null;
  textareaRef: RefObject<HTMLTextAreaElement>;
  onInputChange: (value: string) => void;
  onSend: (preset?: string) => void;
  onStop: () => void;
  onClearPoint: () => void;
}

export function AiComposer({
  input,
  prompts,
  showPrompts,
  generating,
  configured,
  errorMessage,
  subject,
  grade,
  selectedPoint,
  textareaRef,
  onInputChange,
  onSend,
  onStop,
  onClearPoint,
}: AiComposerProps) {
  return (
    <footer className="border-t border-[#ddd9cf] bg-[#faf9f5] px-4 pb-4 pt-4 sm:px-7 sm:pb-5">
      <div className="mx-auto max-w-3xl">
        {showPrompts ? (
          <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
            {prompts.map((prompt) => (
              <button className="shrink-0 rounded-full border border-[#ddd9cf] bg-white px-3 py-2 text-[10px] text-[#657176] transition hover:border-[var(--subject-color)] hover:text-[var(--subject-color)]" type="button" onClick={() => onSend(prompt)} key={prompt}>{prompt}</button>
            ))}
          </div>
        ) : null}

        {selectedPoint ? (
          <div className="mb-2 flex items-center gap-2 text-[10px] text-[#6e797d]">
            <span className="rounded-full px-2.5 py-1" style={{ color: subject.color, background: subject.softColor }}>本次关联：{selectedPoint.title}</span>
            <button className="grid h-6 w-6 place-items-center rounded-full border-0 bg-transparent text-[#8d9596] hover:bg-[#eceae3]" type="button" onClick={onClearPoint} aria-label="取消关联知识点"><CloseIcon className="h-3.5 w-3.5" /></button>
          </div>
        ) : null}

        {configured === false ? (
          <p className="mb-2 mt-0 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800" role="alert">AI 服务尚未配置，请在服务端设置 DOUBAO_API_KEY 和模型环境变量。</p>
        ) : null}
        {errorMessage ? <p className="mb-2 mt-0 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-700" role="alert">{errorMessage}</p> : null}

        <div className="ai-composer-shell flex items-end gap-3 rounded-[20px] border border-[#d8d5cc] bg-white px-4 pb-3 pt-3">
          <div className="min-w-0 flex-1">
            <textarea
              ref={textareaRef}
              rows={2}
              className="ai-composer-textarea block max-h-36 min-h-[52px] w-full resize-none border-0 bg-transparent px-0 py-1 text-[15px] leading-6 text-[#1c2a34] placeholder:text-[#a0a6a6] disabled:cursor-not-allowed disabled:opacity-55"
              value={input}
              onChange={(event) => onInputChange(event.target.value.slice(0, 2000))}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  onSend();
                }
              }}
              placeholder={selectedPoint ? `围绕“${selectedPoint.title}”提问…` : `向豆包提问 ${GRADE_NAMES[grade - 1]}${subject.name}…`}
              disabled={generating || configured === false}
              aria-label="输入学习问题"
            />
            <div className="flex items-center justify-between gap-3 text-[9px] leading-none text-[#9aa0a0]">
              <span>Enter 发送 · Shift + Enter 换行</span>
              <span className="shrink-0 tabular-nums" aria-label={`已输入 ${input.length} 个字符`}>{input.length}/2000</span>
            </div>
          </div>
          {generating ? (
            <button className="ai-composer-action grid h-11 w-11 shrink-0 place-items-center rounded-[14px] border-0 bg-[#25343e] text-white" type="button" onClick={onStop} aria-label="停止生成"><span className="h-3 w-3 rounded-[2px] bg-white" /></button>
          ) : (
            <button className="ai-composer-action grid h-11 w-11 shrink-0 place-items-center rounded-[14px] border-0 text-white disabled:cursor-not-allowed disabled:opacity-30" style={{ background: subject.color }} type="button" onClick={() => onSend()} disabled={!input.trim() || configured === false} aria-label="发送问题"><ArrowIcon className="h-[18px] w-[18px]" /></button>
          )}
        </div>
        <p className="mb-0 mt-2 text-center text-[9px] text-[#a1a6a5]">AI 内容仅供学习参考</p>
      </div>
    </footer>
  );
}
