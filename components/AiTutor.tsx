"use client";

import { GRADE_NAMES } from "@/data/meta";
import { useAiConversation } from "@/hooks/useAiConversation";
import type { KnowledgePoint, SubjectId, SubjectMeta } from "@/types/knowledge";
import { AiChatMessage } from "./ai/AiChatMessage";
import { AiComposer } from "./ai/AiComposer";
import { AiContextPanel } from "./ai/AiContextPanel";
import { ChatIcon } from "./icons";

interface AiTutorProps {
  subjectId: SubjectId;
  subject: SubjectMeta;
  grade: number;
  selectedPoint: KnowledgePoint | null;
  onClearPoint: () => void;
}

export function AiTutor({ subjectId, subject, grade, selectedPoint, onClearPoint }: AiTutorProps) {
  const conversation = useAiConversation({ subjectId, subject, grade, selectedPoint });

  return (
    <section className="ai-tutor col-span-2 grid min-h-0 min-w-0 bg-[#f3f1ea] lg:grid-cols-[minmax(0,1fr)_340px]" aria-labelledby="ai-tutor-title">
      <div className="flex min-h-0 min-w-0 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ddd9cf] bg-[#faf9f5] px-5 py-4 sm:px-7">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl text-white shadow-lg" style={{ background: subject.color, boxShadow: `0 10px 24px ${subject.color}30` }}>
              <ChatIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="m-0 font-serif text-[22px] font-semibold tracking-[0.04em] text-[#1c2a34]" id="ai-tutor-title">AI 学习问答</h1>
              <p className="m-0 mt-1 text-[10px] text-[#879092]">{GRADE_NAMES[grade - 1]} · {subject.name} · {conversation.modelLabel}</p>
            </div>
          </div>
          <button className="rounded-lg border border-[#ddd9cf] bg-white px-3 py-2 text-[10px] text-[#657176] hover:text-[#1c2a34]" type="button" onClick={conversation.clearConversation}>清空对话</button>
        </header>

        <div className="ai-message-log min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-7" ref={conversation.logRef} role="log" aria-label="AI 对话记录" aria-live={conversation.generating ? "off" : "polite"}>
          <div className="mx-auto flex max-w-3xl flex-col gap-5">
            {conversation.messages.map((message, index) => (
              <AiChatMessage
                key={message.id}
                message={message}
                subjectColor={subject.color}
                streaming={conversation.generating && index === conversation.messages.length - 1 && message.role === "assistant"}
              />
            ))}
          </div>
        </div>

        <AiComposer
          input={conversation.input}
          prompts={conversation.prompts}
          showPrompts={conversation.messages.length <= 1}
          generating={conversation.generating}
          configured={conversation.configured}
          errorMessage={conversation.errorMessage}
          subject={subject}
          grade={grade}
          selectedPoint={selectedPoint}
          textareaRef={conversation.textareaRef}
          onInputChange={conversation.setInput}
          onSend={(preset) => void conversation.sendMessage(preset)}
          onStop={conversation.stopGenerating}
          onClearPoint={onClearPoint}
        />
      </div>

      <AiContextPanel
        subject={subject}
        grade={grade}
        selectedPoint={selectedPoint}
        modelLabel={conversation.modelLabel}
      />
    </section>
  );
}
