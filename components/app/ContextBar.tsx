import { GRADE_NAMES, SUBJECTS } from "@/data/meta";
import type { SubjectId } from "@/types/knowledge";

interface ContextBarProps {
  subjectId: SubjectId;
  grade: number;
  onChange: (subjectId: SubjectId, grade: number) => void;
}

export function ContextBar({ subjectId, grade, onChange }: ContextBarProps) {
  return (
    <section className="context-bar relative z-10 flex items-center gap-[30px] border-b border-line bg-panel px-7" id="top">
      <div className="subject-tabs" aria-label="选择学科">
        {SUBJECTS.map((item) => <button key={item.id} aria-pressed={subjectId === item.id} className={subjectId === item.id ? "active" : ""} style={{ "--tab-color": item.color } as React.CSSProperties} onClick={() => onChange(item.id, grade)}><span>{item.shortName}</span>{item.name}</button>)}
      </div>
      <div className="grade-tabs" aria-label="选择年级">
        {GRADE_NAMES.map((name, index) => <button key={name} aria-pressed={grade === index + 1} className={grade === index + 1 ? "active" : ""} onClick={() => onChange(subjectId, index + 1)}>{name}</button>)}
      </div>
    </section>
  );
}
