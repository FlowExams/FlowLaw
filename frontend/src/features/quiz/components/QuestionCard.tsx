import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import { cn } from '@/lib/utils';

interface QuestionCardProps {
  questionText: string;
  className?: string; // 支持外部传入 className
}

export function QuestionCard({ questionText, className }: QuestionCardProps) {
  return (
    <div className={cn("py-4 px-6", className)}>
      <div className="text-base md:text-lg leading-relaxed tracking-tight prose prose-neutral max-w-none dark:prose-invert">
        <ReactMarkdown disallowedElements={["a","img","input"]} unwrapDisallowed remarkPlugins={[remarkGfm]}>
          {questionText}
        </ReactMarkdown>
      </div>
    </div>
  );
}