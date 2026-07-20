import type { SubjectId } from "@/types/knowledge";

export const XUEKE_COURSE_IDS = {
  chinese: { primary: 1, middle: 10 },
  math: { primary: 2, middle: 11 },
  english: { primary: 3, middle: 12 },
} as const;

export function getXuekeCourseId(subject: SubjectId, grade: number): number {
  // 学科网为小学和初中使用不同课程 ID，项目年级仍统一为 1–9。
  return grade <= 6 ? XUEKE_COURSE_IDS[subject].primary : XUEKE_COURSE_IDS[subject].middle;
}

export interface ParsedXuekeNodeId {
  courseId: number;
  grade: number;
  externalId: number;
  subject: SubjectId;
}

export function parseXuekeNodeId(nodeId: string): ParsedXuekeNodeId | null {
  // 复合 ID 同时绑定课程、年级和上游节点，供 Route 做第一层结构校验。
  const match = /^xueke:(\d+):([1-9]):(\d+)$/.exec(nodeId);
  if (!match) return null;

  const courseId = Number(match[1]);
  const grade = Number(match[2]);
  const externalId = Number(match[3]);
  const subject = (Object.keys(XUEKE_COURSE_IDS) as SubjectId[]).find((candidate) => getXuekeCourseId(candidate, grade) === courseId);

  if (!subject || !Number.isSafeInteger(externalId) || externalId <= 0) return null;
  return { courseId, grade, externalId, subject };
}
