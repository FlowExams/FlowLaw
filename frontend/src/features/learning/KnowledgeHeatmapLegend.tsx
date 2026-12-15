import { cn } from "@/lib/utils";

import {
  KNOWLEDGE_HEATMAP_COLORS,
  KNOWLEDGE_HEATMAP_LEGEND,
} from "./knowledge-heatmap";

export function KnowledgeHeatmapLegend() {
  return (
    <div
      aria-label="知识热力图图例"
      className="flex flex-wrap items-center gap-x-2 gap-y-2 pb-2 text-xs text-muted-foreground"
    >
      <span>掌握度高</span>
      {KNOWLEDGE_HEATMAP_LEGEND.map((item) => (
        <span
          key={item.state}
          data-state={item.state}
          className="h-3 w-3 rounded-[2px]"
          style={{ background: item.color }}
          aria-hidden="true"
        />
      ))}
      <span>掌握度低</span>
      <span className="ml-4 flex items-center gap-2">
        <span
          className={cn(
            "h-3 w-3 rounded-[2px]",
            "border border-neutral-300 dark:border-neutral-500",
          )}
          style={{ background: KNOWLEDGE_HEATMAP_COLORS.unpracticed }}
          aria-hidden="true"
        />
        <span>未练习</span>
      </span>
    </div>
  );
}
