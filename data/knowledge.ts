import type { KnowledgePoint, Question, SubjectId } from "@/types/knowledge";
import { GRADE_NAMES } from "./meta";

export { GRADE_NAMES, SUBJECTS } from "./meta";

const catalog: Record<SubjectId, string[][]> = {
  chinese: [
    ["汉语拼音", "基础汉字", "看图说话", "古诗启蒙"],
    ["形近字辨析", "词语搭配", "句子仿写", "寓言阅读"],
    ["关联词语", "段落概括", "修辞初识", "习作起步"],
    ["成语运用", "说明方法", "古诗理解", "写景作文"],
    ["句式转换", "人物描写", "非连续文本", "缩写与扩写"],
    ["病句修改", "文言启蒙", "文章主旨", "材料作文"],
    ["记叙文阅读", "古诗词鉴赏", "文言实词", "语言综合运用"],
    ["说明文阅读", "议论文要素", "文言句式", "名著阅读"],
    ["论证方法", "文学类文本", "古诗文综合", "中考作文"],
  ],
  math: [
    ["20以内加减法", "认识图形", "比较大小", "认识钟表"],
    ["表内乘除法", "长度单位", "角的初步认识", "数据收集"],
    ["万以内数", "多位数乘法", "分数初步", "长方形周长"],
    ["大数认识", "运算定律", "小数意义", "平行与垂直"],
    ["小数乘除法", "简易方程", "多边形面积", "可能性"],
    ["分数运算", "比和比例", "圆的认识", "统计图"],
    ["有理数", "整式运算", "一元一次方程", "相交线与平行线"],
    ["全等三角形", "一次函数", "勾股定理", "数据分析"],
    ["一元二次方程", "二次函数", "圆的性质", "锐角三角函数"],
  ],
  english: [
    ["字母与自然拼读", "基础问候", "颜色与数字", "课堂用语"],
    ["家庭成员", "名词单复数", "一般疑问句", "时间表达"],
    ["一般现在时", "方位介词", "日常活动", "短文阅读"],
    ["可数与不可数名词", "频度副词", "现在进行时", "情景对话"],
    ["一般过去时", "比较级", "一般将来时", "邮件写作"],
    ["情态动词", "最高级", "特殊疑问句", "篇章理解"],
    ["代词与冠词", "时态综合", "宾语从句初识", "完形填空"],
    ["现在完成时", "被动语态", "条件状语从句", "阅读策略"],
    ["定语从句", "非谓语动词", "复合句综合", "中考写作"],
  ],
};

const subjectDescriptions: Record<SubjectId, string> = {
  chinese: "在真实语境中理解语言规律，连接阅读积累与清晰表达。",
  math: "从数量关系与图形结构出发，建立可迁移的推理与建模能力。",
  english: "在听、说、读、写的任务中掌握语言形式与沟通策略。",
};

function makeQuestions(subject: SubjectId, title: string, id: string): Question[] {
  if (title === "一次函数") {
    return [
      { id: `${id}-q1`, type: "单选题", difficulty: "基础", prompt: "下列函数中，y 是 x 的一次函数的是（ ）。", options: ["y = 3/x", "y = 2x - 1", "y = x² + 2", "y = 5"], answer: "B", analysis: "一次函数的一般形式为 y = kx + b，其中 k ≠ 0。", source: "demo" },
      { id: `${id}-q2`, type: "填空题", difficulty: "进阶", prompt: "已知一次函数 y = kx + 3 经过点（2，7），则 k = ____。", answer: "2", analysis: "将点（2，7）代入，得到 7 = 2k + 3，所以 k = 2。", source: "demo" },
      { id: `${id}-q3`, type: "解答题", difficulty: "挑战", prompt: "某水箱原有水 24 L，以每分钟 3 L 的速度放水。写出剩余水量 y（L）与时间 x（分钟）的函数关系，并说明自变量取值范围。", answer: "y = 24 - 3x，0 ≤ x ≤ 8", analysis: "初始量是 24，变化率是每分钟减少 3；水量不能为负。", source: "demo" },
    ];
  }
  const samples: Record<SubjectId, [string, string, string]> = {
    chinese: [`下面关于“${title}”的表述，最恰当的一项是（ ）。`, `结合语境，简要分析材料中“${title}”的表达作用。`, `运用“${title}”的方法，完成一段 80 字左右的表达。`],
    math: [`下列问题中，运用了“${title}”知识的是（ ）。`, `根据已知条件，运用“${title}”求出未知量。`, `请用“${title}”建立模型并说明解题步骤。`],
    english: [`Choose the correct answer about “${title}”.`, `Complete the sentence using the rule of “${title}”.`, `Write a short response that correctly uses “${title}”.`],
  };
  const prompts = samples[subject];
  return prompts.map((prompt, index) => ({
    id: `${id}-q${index + 1}`,
    type: index === 0 ? "单选题" : index === 1 ? "填空题" : "解答题",
    difficulty: index === 0 ? "基础" : index === 1 ? "进阶" : "挑战",
    prompt,
    options: index === 0 ? ["A. 选项一", "B. 选项二", "C. 选项三", "D. 选项四"] : undefined,
    answer: index === 0 ? "B" : "参考答案见解析",
    analysis: `本题考查对“${title}”核心方法的理解与迁移，请先识别条件，再选择对应规则。`,
    source: "demo",
  }));
}

export const knowledgePoints: KnowledgePoint[] = Object.entries(catalog).flatMap(([subjectKey, grades]) => {
  // 该集合只服务显式 demo 模式；实时 xueke 模式不会把它当作失败兜底。
  const subject = subjectKey as SubjectId;
  return grades.flatMap((titles, gradeIndex) =>
    titles.map((title, titleIndex) => {
      const id = `${subject}-${gradeIndex + 1}-${titleIndex + 1}`;
      const previous = gradeIndex > 0 ? catalog[subject][gradeIndex - 1][titleIndex] : undefined;
      return {
        id,
        subject,
        grade: gradeIndex + 1,
        title,
        description: `${subjectDescriptions[subject]}“${title}”是${GRADE_NAMES[gradeIndex]}阶段的重要知识节点。`,
        mastery: 42 + ((gradeIndex * 13 + titleIndex * 9) % 49),
        prerequisites: previous ? [previous, titles[Math.max(0, titleIndex - 1)]] : ["学科基础"],
        questions: makeQuestions(subject, title, id),
        source: "demo",
      } satisfies KnowledgePoint;
    }),
  );
});

export function getKnowledgePoint(id: string): KnowledgePoint | undefined {
  return knowledgePoints.find((point) => point.id === id);
}
