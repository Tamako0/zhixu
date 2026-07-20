"use client";

import { useState } from "react";
import { GRADE_NAMES } from "@/data/meta";
import { useRecommendedQuestions } from "@/hooks/useRecommendedQuestions";
import type { Difficulty, KnowledgePoint, SubjectMeta } from "@/types/knowledge";
import { ArrowIcon, CloseIcon, RouteIcon, SparkIcon } from "./icons";

interface QuestionPanelProps {
  point: KnowledgePoint | null;
  subject: SubjectMeta;
  totalPoints: number;
  mobileOpen?: boolean;
  onClose: () => void;
}

const DIFFICULTY_CLASS: Record<Difficulty, string> = {
  基础: "difficulty-0",
  进阶: "difficulty-1",
  挑战: "difficulty-2",
};

export function QuestionPanel({ point, subject, totalPoints, mobileOpen = false, onClose }: QuestionPanelProps) {
  const [expandedQuestion, setExpandedQuestion] = useState<string | null>(null);
  const { questions, status, errorMessage, retry } = useRecommendedQuestions(point);

  if (!point) {
    return (
      <aside className="detail-panel empty-detail grid min-h-0 grid-rows-[minmax(0,1fr)_auto] border-l border-line bg-panel">
        <div className="empty-orbit" aria-hidden="true"><span /><span /><span /></div>
        <p className="empty-number">{totalPoints}</p>
        <h2>从一个知识点开始</h2>
        <p>从星图或知识清单选择一个节点，查看知识讲解、前置关系与推荐练习。</p>
        <div className="gesture-hint"><RouteIcon /> 星图探索 · 清单浏览 · 点击学习</div>
      </aside>
    );
  }

  return (
    <aside className={`detail-panel${mobileOpen ? " mobile-open" : ""} grid min-h-0 grid-rows-[minmax(0,1fr)_auto] border-l border-line bg-panel`} aria-label={`${point.title}知识点详情`}>
      <div className="detail-scroll overflow-y-auto px-7 pb-5 pt-[26px]">
        <div className="detail-heading flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="subject-mark" style={{ background: subject.softColor, color: subject.color }}>{subject.shortName}</div>
            <span className="rounded-full border border-stone-200 bg-stone-50 px-2 py-1 text-[8px] text-stone-500">{point.source === "xueke" ? "学科网 OpenAPI" : "演示数据"}</span>
          </div>
          <button className="icon-button mobile-close" onClick={onClose} aria-label="关闭详情"><CloseIcon /></button>
        </div>
        <p className="detail-path">{GRADE_NAMES[point.grade - 1]} · {subject.name}</p>
        <h2>{point.title}</h2>
        <p className="description">{point.description}</p>

        <section className="mastery-section">
          {point.mastery === null ? (
            <>
              <div className="section-line"><span>当前掌握度</span><strong className="!font-sans !text-[11px]">尚无学习记录</strong></div>
              <p className="mt-2">学科网提供内容数据；掌握度需后续接入用户学习记录。</p>
            </>
          ) : (
            <>
              <div className="section-line"><span>当前掌握度</span><strong>{point.mastery}%</strong></div>
              <div className="progress-track"><span style={{ width: `${point.mastery}%`, background: subject.color }} /></div>
              <p>{point.mastery >= 80 ? "状态很好，试试挑战题巩固迁移。" : "再完成 2 组练习即可进入熟练区。"}</p>
            </>
          )}
        </section>

        <section className="prerequisite-section">
          <h3><RouteIcon /> 知识路径</h3>
          <div className="prerequisites">{point.prerequisites.map((item) => <span key={item}>{item}</span>)}</div>
        </section>

        <section className="questions-section">
          <div className="section-title-row"><h3><SparkIcon /> 推荐练习</h3><span>{status === "loading" ? "加载中" : `${questions.length} 题`}</span></div>
          {status === "loading" ? (
            <div className="grid gap-2 border-t border-line py-4" aria-live="polite">
              {[0, 1, 2].map((item) => <span className="h-10 animate-pulse rounded-md bg-stone-100" key={item} />)}
            </div>
          ) : status === "error" ? (
            <div className="rounded-lg border border-rose-100 bg-rose-50 p-3 text-[10px] leading-5 text-rose-700" role="alert">
              <p className="m-0">{errorMessage}</p>
              <button className="mt-2 rounded border border-rose-200 bg-white px-2 py-1" onClick={retry}>重新加载</button>
            </div>
          ) : questions.length === 0 ? (
            <p className="border-t border-line py-4 text-[10px] text-stone-500">该知识点暂未返回推荐题。</p>
          ) : (
            <div className="question-list">
              {questions.map((question) => {
                const expanded = question.id === expandedQuestion;
                return (
                  <article className={`question-item${expanded ? " is-expanded" : ""}`} key={question.id}>
                    <button className="question-summary" onClick={() => setExpandedQuestion(expanded ? null : question.id)} aria-expanded={expanded}>
                      <span className={`difficulty ${DIFFICULTY_CLASS[question.difficulty]}`}>{question.difficulty}</span>
                      <span className="question-copy whitespace-pre-line"><small>{question.type}</small>{question.prompt}</span>
                      <ArrowIcon className="question-arrow" />
                    </button>
                    {expanded ? (
                      <div className="answer-block">
                        {question.images?.length ? <div className="mb-3 grid gap-2">{question.images.map((src) => <img className="max-h-56 max-w-full rounded border border-stone-200 bg-white object-contain" src={src} alt="题目配图" loading="lazy" referrerPolicy="no-referrer" key={src} />)}</div> : null}
                        {question.options ? <ul>{question.options.map((option) => <li key={option}>{option}</li>)}</ul> : null}
                        <strong className="whitespace-pre-line">答案：{question.answer}</strong>
                        {question.answerImages?.length ? <div className="my-2 grid gap-2">{question.answerImages.map((src) => <img className="max-h-56 max-w-full rounded border border-stone-200 bg-white object-contain" src={src} alt="答案配图" loading="lazy" referrerPolicy="no-referrer" key={src} />)}</div> : null}
                        <p className="whitespace-pre-line">{question.analysis}</p>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
      <div className="detail-action"><button className="disabled:cursor-not-allowed disabled:opacity-40" disabled={!questions.length || status !== "ready"} style={{ background: subject.color }} onClick={() => setExpandedQuestion(questions[0]?.id ?? null)}>开始作答 <ArrowIcon /></button></div>
    </aside>
  );
}
