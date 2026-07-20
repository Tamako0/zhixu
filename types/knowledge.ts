export type SubjectId = "chinese" | "math" | "english";

export type Difficulty = "基础" | "进阶" | "挑战";

export type DataSource = "demo" | "xueke";

export type KnowledgeLoadStatus = "ready" | "unconfigured" | "error";

export interface Question {
  id: string;
  type: "单选题" | "填空题" | "阅读题" | "解答题";
  difficulty: Difficulty;
  prompt: string;
  options?: string[];
  answer: string;
  analysis: string;
  images?: string[];
  answerImages?: string[];
  source: DataSource;
}

export interface KnowledgePoint {
  id: string;
  subject: SubjectId;
  grade: number;
  title: string;
  description: string;
  mastery: number | null;
  prerequisites: string[];
  questions: Question[];
  source: DataSource;
  externalId?: number;
  courseId?: number;
}

export interface KnowledgePayload {
  points: KnowledgePoint[];
  source: DataSource;
  sourceLabel: string;
  liveConfigured: boolean;
  status: KnowledgeLoadStatus;
  notice?: string;
}

export type KnowledgeTreeNodeKind = "group" | "point";

export interface KnowledgeTreeNode {
  id: string;
  title: string;
  kind: KnowledgeTreeNodeKind;
  children: KnowledgeTreeNode[];
  point?: KnowledgePoint;
}

export interface KnowledgeTreePayload {
  roots: KnowledgeTreeNode[];
  pointCount: number;
  versionName?: string;
  textbookNames: string[];
  source: DataSource;
  sourceLabel: string;
  liveConfigured: boolean;
  status: KnowledgeLoadStatus;
  notice?: string;
}

export interface SubjectMeta {
  id: SubjectId;
  name: string;
  shortName: string;
  color: string;
  softColor: string;
}
