import { isK9Grade, isSubjectId } from "@/lib/domain/knowledge";
import type { SubjectId } from "@/types/knowledge";

export interface KnowledgeQuery {
  subjectId: SubjectId;
  grade: number;
}

export function parseKnowledgeQuery(request: Request): KnowledgeQuery | null {
  const url = new URL(request.url);
  const subjectId = url.searchParams.get("subject");
  const grade = Number(url.searchParams.get("grade"));
  if (!isSubjectId(subjectId) || !isK9Grade(grade)) return null;
  return { subjectId, grade };
}
