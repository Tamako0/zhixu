import type { SubjectId } from "./knowledge";

export type AiChatRole = "user" | "assistant";

export interface AiChatMessage {
  role: AiChatRole;
  content: string;
}

export interface AiChatContext {
  subjectId: SubjectId;
  grade: number;
  knowledgePointId?: string;
}

export interface AiChatRequest {
  messages: AiChatMessage[];
  context: AiChatContext;
}

export interface AiChatStreamDelta {
  delta: string;
}

export interface AiChatStreamError {
  error: string;
  code: string;
}
