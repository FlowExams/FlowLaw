import { ChevronDown, ChevronUp } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

interface QuestionOptionProps {
  optionKey: string;
  optionText: string;
  analysisText: string;
  isSelected: boolean;
  isCorrect: boolean;
  showAnalysis: boolean;
  isExpanded: boolean;
  onOptionClick: () => void;
  onToggleAnalysis: () => void;
}

export function QuestionOption({
  optionKey,
  optionText,
  analysisText,
  isSelected,
  isCorrect,
  showAnalysis,
  isExpanded,
  onOptionClick,
  onToggleAnalysis,
}: QuestionOptionProps) {
  // 确定选项状态的样式
  // 确定选项状态的样式
  const getOptionStyle = () => {
    if (showAnalysis) {
      // 1. 选中 + 正确：绿色细框 + 浅绿色背景
      if (isSelected && isCorrect) {
        return "border-emerald-700 bg-emerald-700/5 dark:border-emerald-400 dark:bg-emerald-400/5";
      }
      // 2. 选中 + 错误：主题色细框 + 浅主题色背景（与物语选中态一致）
      if (isSelected && !isCorrect) {
        return "border-primary bg-primary/5";
      }
      // 3. 没选 + 正确：绿色细框 + 浅绿色背景
      if (!isSelected && isCorrect) {
        return "border-emerald-700 bg-emerald-700/5 dark:border-emerald-400 dark:bg-emerald-400/5";
      }
      // 4. 没选 + 错误：灰色 (默认)
      return isExpanded ? "border-border" : "border-border opacity-50";
    }
    if (isSelected) {
      // 选中状态（未提交）：黑色系细框 + 浅中性色背景
      return "border-foreground bg-foreground/5";
    }
    return "border-border hover:border-muted-foreground";
  };

  // 确定选项标识的样式
  // 确定选项标识的样式
  const getOptionKeyStyle = () => {
    if (showAnalysis) {
      // 1. 选中 + 正确
      if (isSelected && isCorrect) {
        return "bg-emerald-700 text-white dark:bg-emerald-400 dark:text-emerald-950 font-bold";
      }
      // 2. 选中 + 错误
      if (isSelected && !isCorrect) {
        return "bg-primary text-primary-foreground font-bold";
      }
      // 3. 没选 + 正确
      if (!isSelected && isCorrect) {
        return "bg-emerald-700 text-white dark:bg-emerald-400 dark:text-emerald-950";
      }
      // 4. 没选 + 错误
      return "bg-muted text-muted-foreground";
    }
    if (isSelected) {
      // 选中状态（未提交）：黑色系实心圆，暗色主题使用对应前景色
      return "bg-foreground text-background font-bold";
    }
    return "bg-muted text-muted-foreground";
  };

  return (
    <motion.div
      className={cn(
        "rounded-xl border transition-colors duration-300", // Ensure CSS transition matches
        getOptionStyle(),
        "cursor-pointer",
        !showAnalysis && !isSelected && "hover:bg-muted/30",
      )}
    >
      {/* 选项主体 */}
      <div
        className="flex min-h-12 items-center gap-3 p-3 rounded-xl"
        role="button"
        tabIndex={0}
        aria-pressed={showAnalysis ? undefined : isSelected}
        aria-expanded={showAnalysis ? isExpanded : undefined}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (!e.repeat) e.currentTarget.click();
          }
        }}
        onClick={!showAnalysis ? onOptionClick : onToggleAnalysis}
      >
        {/* 选项标识 (A/B/C/D) */}
        <span
          className={cn(
            "flex-shrink-0 w-6 h-6 md:w-7 md:h-7 rounded-full flex items-center justify-center text-xs md:text-sm font-medium transition-colors",
            getOptionKeyStyle(),
          )}
        >
          {optionKey}
        </span>

        {/* 选项文本 */}
        <div className="flex-1 prose prose-sm md:prose-base leading-relaxed tracking-tight prose-neutral max-w-none dark:prose-invert [&>p]:m-0">
          <ReactMarkdown
            disallowedElements={["a", "img", "input"]}
            unwrapDisallowed
            remarkPlugins={[remarkGfm]}
          >
            {optionText}
          </ReactMarkdown>
        </div>

        {/* 状态图标 + 展开按钮 */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {showAnalysis && (
            <span aria-hidden="true" className="text-muted-foreground p-1">
              {isExpanded ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </span>
          )}
        </div>
      </div>

      {/* 解析内容（内嵌在选项内，不是单独的卡片） */}
      <AnimatePresence>
        {showAnalysis && isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <div className="px-2 pb-4 pt-0">
              <div className="text-sm text-muted-foreground">
                <div className="prose prose-sm md:prose-base prose-neutral max-w-none dark:prose-invert">
                  <ReactMarkdown
                    disallowedElements={["a", "img", "input"]}
                    unwrapDisallowed
                    remarkPlugins={[remarkGfm]}
                  >
                    {analysisText}
                  </ReactMarkdown>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
