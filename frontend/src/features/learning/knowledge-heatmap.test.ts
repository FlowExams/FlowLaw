import { describe, expect, it } from "vitest";

import {
  getKnowledgeHeatmapNodeColor,
  KNOWLEDGE_HEATMAP_COLORS,
} from "./knowledge-heatmap";

describe("mastery knowledge heatmap colors", () => {
  it.each([
    ["unpracticed", KNOWLEDGE_HEATMAP_COLORS.unpracticed],
    ["low", KNOWLEDGE_HEATMAP_COLORS.low],
    ["medium", KNOWLEDGE_HEATMAP_COLORS.medium],
    ["high", KNOWLEDGE_HEATMAP_COLORS.high],
  ] as const)("maps %s mastery to its confirmed color", (mastery, color) => {
    expect(
      getKnowledgeHeatmapNodeColor({
        level: "P",
        mastery_state: mastery,
      }),
    ).toBe(color);
  });

  it("uses the server-projected section mastery without recomputing scores", () => {
    expect(
      getKnowledgeHeatmapNodeColor({
        level: "S",
        mastery_state: "medium",
        children: [
          { level: "P", mastery_state: "low" },
          { level: "P", mastery_state: "high" },
        ],
      }),
    ).toBe(KNOWLEDGE_HEATMAP_COLORS.medium);
  });
});
