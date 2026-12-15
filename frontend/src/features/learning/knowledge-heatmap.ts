export const KNOWLEDGE_HEATMAP_COLORS = {
  unpracticed: "hsl(var(--muted))",
  low: "#ef4444",
  medium: "#fbbf24",
  high: "#30a14e",
} as const;

export const KNOWLEDGE_HEATMAP_LEGEND = [
  {
    state: "high",
    color: KNOWLEDGE_HEATMAP_COLORS.high,
  },
  {
    state: "medium",
    color: KNOWLEDGE_HEATMAP_COLORS.medium,
  },
  {
    state: "low",
    color: KNOWLEDGE_HEATMAP_COLORS.low,
  },
] as const;

export type MasteryState = keyof typeof KNOWLEDGE_HEATMAP_COLORS;

export interface KnowledgeHeatmapNode {
  level: string;
  mastery_state?: MasteryState | null;
  mastery_label?: string | null;
  children?: KnowledgeHeatmapNode[];
}

export function getKnowledgeHeatmapNodeColor(
  node: KnowledgeHeatmapNode,
): string {
  const state = node.mastery_state ?? "unpracticed";
  return KNOWLEDGE_HEATMAP_COLORS[state];
}
