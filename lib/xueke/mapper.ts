import type { Difficulty, Question } from "@/types/knowledge";
import type { XuekeQuestion } from "./raw-types";

const ENTITY_MAP: Record<string, string> = {
  amp: "&",
  apos: "'",
  gt: ">",
  hellip: "…",
  lt: "<",
  middot: "·",
  nbsp: " ",
  quot: '"',
};

function decodeEntities(value: string): string {
  const decodeCodePoint = (raw: string, radix: number) => {
    const codePoint = Number.parseInt(raw, radix);
    return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff && !(codePoint >= 0xd800 && codePoint <= 0xdfff)
      ? String.fromCodePoint(codePoint)
      : "";
  };

  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => decodeCodePoint(code, 16))
    .replace(/&#(\d+);/g, (_, code: string) => decodeCodePoint(code, 10))
    .replace(/&([a-z]+);/gi, (entity, name: string) => ENTITY_MAP[name.toLowerCase()] ?? entity);
}

export function xuekeHtmlToText(html: string | undefined): string {
  if (!html) return "";

  // 在进入 React 前移除可执行/布局 HTML，并设置输入和输出上限防止异常题目放大内存。
  return decodeEntities(
    html
      .slice(0, 300_000)
      .replace(/<(script|style|iframe)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<span\b[^>]*class=["'][^"']*\bqml-bk\b[^"']*["'][^>]*>[\s\S]*?<\/span>/gi, " ____ ")
      .replace(/<img\b[^>]*>/gi, " [配图] ")
      .replace(/<br\s*\/?\s*>/gi, "\n")
      .replace(/<\/(p|div|li|td|tr|table|h[1-6])\s*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[\t\f\v\u00a0 ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 6_000);
}

export function extractXuekeImages(html: string | undefined): string[] {
  if (!html) return [];
  const urls = new Set<string>();
  const pattern = /<img\b[^>]*\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;

  for (const match of html.slice(0, 300_000).matchAll(pattern)) {
    const raw = match[1] || match[2] || match[3];
    try {
      const url = new URL(decodeEntities(raw));
      // 不允许 data/http/第三方图片，降低混合内容、追踪和任意资源加载风险。
      if (url.protocol === "https:" && (url.hostname === "xkw.com" || url.hostname.endsWith(".xkw.com"))) urls.add(url.toString());
    } catch {
      // 忽略上游 HTML 中格式错误或非 HTTP 的图片地址。
    }
  }

  return [...urls].slice(0, 8);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function parseRawQuestion(value: unknown): XuekeQuestion | null {
  const record = asRecord(value);
  if (!record || (typeof record.id !== "string" && typeof record.id !== "number")) return null;
  const type = asRecord(record.type);

  return {
    id: record.id,
    course_id: typeof record.course_id === "number" ? record.course_id : undefined,
    type_id: typeof record.type_id === "string" || typeof record.type_id === "number" ? record.type_id : undefined,
    difficulty: typeof record.difficulty === "number" ? record.difficulty : undefined,
    difficulty_level: typeof record.difficulty_level === "number" ? record.difficulty_level : undefined,
    stem: typeof record.stem === "string" ? record.stem : undefined,
    answer: typeof record.answer === "string" ? record.answer : undefined,
    explanation: typeof record.explanation === "string" ? record.explanation : undefined,
    type: type ? {
      id: typeof type.id === "string" || typeof type.id === "number" ? type.id : undefined,
      name: typeof type.name === "string" ? type.name : undefined,
    } : undefined,
  };
}

function mapDifficulty(value: number | undefined, level: number | undefined): Difficulty {
  if (level !== undefined) {
    if (level <= 18) return "基础";
    if (level === 19) return "进阶";
    return "挑战";
  }
  if (value === undefined) return "进阶";
  if (value >= 0.8) return "基础";
  if (value >= 0.5) return "进阶";
  return "挑战";
}

function mapQuestionType(question: XuekeQuestion): Question["type"] {
  const name = question.type?.name ?? "";
  if (/综合|阅读|材料|完形/.test(name)) return "阅读题";
  if (/选择/.test(name)) return "单选题";
  if (/填空/.test(name)) return "填空题";
  // 当上游题型名称缺失时，再根据题目编辑器标记和长度做保守推断。
  const subquestionCount = question.stem?.match(/class=["'][^"']*\bqml-sq\b/gi)?.length ?? 0;
  if (subquestionCount > 1 || (question.stem?.length ?? 0) > 1_200) return "阅读题";
  if (/qml-og/.test(question.stem ?? "")) return "单选题";
  if (/qml-bk/.test(question.stem ?? "")) return "填空题";
  return "解答题";
}

function extractOptions(html: string | undefined, prompt: string): string[] | undefined {
  const tableOptions = [...(html ?? "").matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)]
    .map((match) => xuekeHtmlToText(match[1]).trim())
    .filter((line) => /^[A-H][.．、]\s*/.test(line));
  const textOptions = prompt
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /^[A-H][.．、]\s*/.test(line));
  const options = [...new Set([...tableOptions, ...textOptions])].slice(0, 8);
  return options.length >= 2 ? options : undefined;
}

export function mapXuekeQuestions(data: unknown): Question[] {
  if (!Array.isArray(data)) return [];

  return data.flatMap((value) => {
    const question = parseRawQuestion(value);
    if (!question) return [];
    const prompt = xuekeHtmlToText(question.stem);
    if (!prompt) return [];

    return [{
      id: `xueke-question:${question.id}`,
      type: mapQuestionType(question),
      difficulty: mapDifficulty(question.difficulty, question.difficulty_level),
      prompt,
      options: extractOptions(question.stem, prompt),
      answer: xuekeHtmlToText(question.answer) || "答案以学科网原始题目为准",
      analysis: xuekeHtmlToText(question.explanation) || "本题暂无独立解析。",
      images: extractXuekeImages(question.stem),
      answerImages: extractXuekeImages(`${question.answer ?? ""}${question.explanation ?? ""}`),
      source: "xueke",
    } satisfies Question];
  });
}
