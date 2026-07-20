export interface XuekeKnowledgeNode {
  id: number;
  name: string;
  course_id: number;
  type: "NODE" | "KNOWLEDGE_POINT" | "TESTING_POINT" | string;
  parent_id: number;
  ordinal: number;
  depth?: number;
  root_id?: number;
}

export interface XuekeTextbookVersion {
  id: number;
  name: string;
  course_id: number;
  ordinal?: number;
}

export interface XuekeTextbook {
  id: number;
  name: string;
  volume?: string;
  course_id: number;
  version_id: number;
  grade_id: number;
  term?: string;
  ordinal?: number;
}

export interface XuekeCatalog {
  id: number;
  name: string;
  textbook_id: number;
  parent_id: number;
  ordinal?: number;
  type?: string;
}

export interface XuekeQuestion {
  id: string | number;
  course_id?: number;
  type_id?: string | number;
  difficulty?: number;
  difficulty_level?: number;
  stem?: string;
  answer?: string;
  explanation?: string;
  type?: { id?: string | number; name?: string };
}
