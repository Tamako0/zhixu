import { isK9Grade, isSubjectId } from "@/lib/domain/knowledge";
import type { KnowledgePayload, KnowledgeTreePayload, Question, SubjectId } from "@/types/knowledge";
import { ApiClientError, buildApiUrl, requestJson } from "./http";

interface ApiRequestOptions {
  signal?: AbortSignal;
}

interface QuestionPayload {
  questions?: Question[];
  source?: string;
}

function assertKnowledgeContext(subjectId: SubjectId, grade: number): void {
  if (!isSubjectId(subjectId) || !isK9Grade(grade)) throw new ApiClientError("学科或年级参数无效", 400, "INVALID_KNOWLEDGE_CONTEXT");
}

export async function fetchKnowledgePoints(subjectId: SubjectId, grade: number, options: ApiRequestOptions = {}): Promise<KnowledgePayload> {
  assertKnowledgeContext(subjectId, grade);
  const payload = await requestJson<KnowledgePayload>(buildApiUrl("/api/knowledge", { subject: subjectId, grade }), { signal: options.signal });
  if (!Array.isArray(payload.points)) throw new ApiClientError("知识点响应结构无效", 502, "INVALID_KNOWLEDGE_RESPONSE", payload);
  return payload;
}

export async function fetchKnowledgeTree(subjectId: SubjectId, grade: number, options: ApiRequestOptions = {}): Promise<KnowledgeTreePayload> {
  assertKnowledgeContext(subjectId, grade);
  const payload = await requestJson<KnowledgeTreePayload>(buildApiUrl("/api/knowledge/tree", { subject: subjectId, grade }), { signal: options.signal });
  if (!Array.isArray(payload.roots) || !Number.isInteger(payload.pointCount)) {
    throw new ApiClientError("完整知识树响应结构无效", 502, "INVALID_KNOWLEDGE_TREE_RESPONSE", payload);
  }
  return payload;
}

export async function fetchRecommendedQuestions(nodeId: string, options: ApiRequestOptions = {}): Promise<Question[]> {
  if (!nodeId) throw new ApiClientError("知识点 ID 无效", 400, "INVALID_KNOWLEDGE_NODE_ID");
  const payload = await requestJson<QuestionPayload>(`/api/questions/${encodeURIComponent(nodeId)}`, { signal: options.signal });
  if (!Array.isArray(payload.questions)) throw new ApiClientError("推荐题响应结构无效", 502, "INVALID_QUESTION_RESPONSE", payload);
  return payload.questions;
}
