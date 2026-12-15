import { describe, expect, it } from "vitest";

import {
  isMultipleAnswerQuestion,
  questionTypeLabel,
  toggleQuestionChoice,
} from "./question-type";

describe("server question type contract", () => {
  it("uses the server labels for codes 1 through 6", () => {
    expect(questionTypeLabel(1)).toBe("单选题");
    expect(questionTypeLabel(2)).toBe("多选题");
    expect(questionTypeLabel(3)).toBe("不定项选择题");
    expect(questionTypeLabel(4)).toBe("判断题");
    expect(questionTypeLabel(5)).toBe("填空题");
    expect(questionTypeLabel(6)).toBe("简答题");
  });

  it("toggles only multi and indefinite choice answers", () => {
    expect(isMultipleAnswerQuestion(1)).toBe(false);
    expect(isMultipleAnswerQuestion(2)).toBe(true);
    expect(isMultipleAnswerQuestion(3)).toBe(true);
    expect(isMultipleAnswerQuestion(4)).toBe(false);

    expect(toggleQuestionChoice(1, "A", "B")).toBe("B");
    expect(toggleQuestionChoice(2, "A", "B")).toBe("AB");
    expect(toggleQuestionChoice(3, "BD", "B")).toBe("D");
    expect(toggleQuestionChoice(4, "A", "B")).toBe("B");
  });
});
