import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface QuizFooterProps {
  showAnalysis: boolean;
  overallAnalysis: string;
}

export function QuizFooter({
  showAnalysis,
  overallAnalysis,
}: QuizFooterProps) {
  if (!showAnalysis) return null;

  return (
    <div className="px-1 pt-0 space-y-2">
      {/* 整体解析 */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-medium flex items-center gap-2">
            整体解析
          </p>
        </div>

        <div className="prose prose-sm prose-neutral max-w-none dark:prose-invert text-muted-foreground">
          <ReactMarkdown disallowedElements={["a","img","input"]} unwrapDisallowed remarkPlugins={[remarkGfm]}>
            {overallAnalysis}
          </ReactMarkdown>
        </div>
      </div>
    </div>
  );
}