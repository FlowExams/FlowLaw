const QUESTION_TYPE_LABELS: Record<number, string> = {
  1: "单选题",
  2: "多选题",
  3: "不定项选择题",
  4: "判断题",
  5: "填空题",
  6: "简答题",
};

export function questionTypeLabel(questionType: number): string {
  return QUESTION_TYPE_LABELS[questionType] ?? "其他题型";
}

export function isMultipleAnswerQuestion(questionType: number): boolean {
  return questionType === 2 || questionType === 3;
}

export function isSingleChoiceQuestion(questionType: number): boolean {
  return questionType === 1;
}

export function isJudgmentQuestion(questionType: number): boolean {
  return questionType === 4;
}

export function toggleQuestionChoice(
  questionType: number,
  current: string,
  label: string,
): string {
  if (!isMultipleAnswerQuestion(questionType)) return label;
  const values = new Set(current.split("").filter(Boolean));
  if (values.has(label)) values.delete(label);
  else values.add(label);
  return [...values].sort().join("");
}
