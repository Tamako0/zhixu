import { GRADE_NAMES } from "@/data/meta";
import type { KnowledgePoint, SubjectMeta } from "@/types/knowledge";
import { SparkIcon } from "../icons";

interface AiContextPanelProps {
  subject: SubjectMeta;
  grade: number;
  selectedPoint: KnowledgePoint | null;
  modelLabel: string;
}

export function AiContextPanel({ subject, grade, selectedPoint, modelLabel }: AiContextPanelProps) {
  return (
    <aside className="ai-context hidden min-h-0 overflow-y-auto border-l border-[#ddd9cf] bg-[#faf9f5] p-6 lg:block" aria-label="AI 学习上下文">
      <p className="m-0 text-[9px] font-semibold tracking-[0.18em] text-[#92999a]">LEARNING CONTEXT</p>
      <h2 className="mb-1 mt-3 font-serif text-[24px] text-[#1c2a34]">带着上下文提问</h2>
      <p className="m-0 text-[11px] leading-6 text-[#778286]">当前学科、年级和可选知识点会由服务端整理成学习背景，API Key 不会发送到浏览器。</p>

      <dl className="mt-6 overflow-hidden rounded-xl border border-[#e0ddd4] bg-white">
        <div className="flex items-center justify-between border-b border-[#ebe8e0] px-4 py-3"><dt className="text-[10px] text-[#8b9394]">学科</dt><dd className="m-0 text-[12px] font-semibold" style={{ color: subject.color }}>{subject.name}</dd></div>
        <div className="flex items-center justify-between border-b border-[#ebe8e0] px-4 py-3"><dt className="text-[10px] text-[#8b9394]">年级</dt><dd className="m-0 text-[12px] font-semibold text-[#344249]">{GRADE_NAMES[grade - 1]}</dd></div>
        <div className="px-4 py-3"><dt className="text-[10px] text-[#8b9394]">关联知识点</dt><dd className="mb-0 mt-2 text-[12px] leading-5 text-[#344249]">{selectedPoint?.title ?? "未选择，可进行通用问答"}</dd></div>
      </dl>

      <div className="mt-6 rounded-xl p-4" style={{ background: subject.softColor }}>
        <SparkIcon className="h-5 w-5" style={{ color: subject.color }} aria-hidden="true" />
        <h3 className="mb-2 mt-3 text-[12px] font-semibold text-[#344249]">更好的提问方式</h3>
        <ul className="m-0 grid list-none gap-2 p-0 text-[10px] leading-5 text-[#667277]">
          <li>说明你卡住的具体一步</li>
          <li>让 AI 先提示思路，再展示答案</li>
          <li>要求用适合当前年级的例子</li>
        </ul>
      </div>

      <p className="mt-6 text-[9px] leading-5 text-[#9aa0a0]">回答由 {modelLabel} 生成。涉及考试结论时，请结合教材和老师讲解复核。</p>
    </aside>
  );
}
