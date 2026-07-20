import type { SubjectId } from "@/types/knowledge";

export const SUBJECT_IDS = ["chinese", "math", "english"] as const satisfies readonly SubjectId[];

const SUBJECT_ID_SET = new Set<string>(SUBJECT_IDS);

export function isSubjectId(value: unknown): value is SubjectId {
  return typeof value === "string" && SUBJECT_ID_SET.has(value);
}

export function isK9Grade(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 9;
}
