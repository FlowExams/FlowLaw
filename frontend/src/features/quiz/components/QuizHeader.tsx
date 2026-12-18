import { Badge } from '@/components/ui/badge';

interface QuizHeaderProps {
  isFirstTime: boolean;
  knowledgePointName: string;
  currentQuestionIndex: number;
  totalQuestions: number;
}

export function QuizHeader({
  isFirstTime,
  knowledgePointName,
  currentQuestionIndex,
  totalQuestions,
}: QuizHeaderProps) {
  return (
    <div className="space-y-3">
      {/* 新知识点提示 */}
      {isFirstTime && (
        <div className="flex items-center gap-2 text-sm text-primary">
          <span className="inline-block w-2 h-2 rounded-full bg-primary animate-pulse" />
          首次学习此知识点
        </div>
      )}

      {/* 进度信息 */}
      <div className="flex items-center justify-between text-sm">
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">
            题目 {currentQuestionIndex + 1}/{totalQuestions}
          </span>
        </div>
        {knowledgePointName && (
          <Badge variant="secondary" className="font-normal text-xs">
            {knowledgePointName}
          </Badge>
        )}
      </div>
    </div>
  );
}