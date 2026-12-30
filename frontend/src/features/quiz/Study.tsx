import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Clock,
  Star,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { api, labels, type Action, type View } from "@/api";
import { formatClock } from "@/features/tale-paper/model";
import { questionTypeLabel, toggleQuestionChoice } from "./question-type";
import { FlowSwipeableContainer } from "./components/FlowSwipeableContainer";
import { QuestionCard } from "./components/QuestionCard";
import { QuestionOption } from "./components/QuestionOption";
import { QuizHeader } from "./components/QuizHeader";
import { QuizFooter } from "./components/QuizFooter";

function Ask({ v, host }: { v: View; host: string }) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [waiting, setWaiting] = useState(false);
  async function send() {
    if (waiting || !question.trim()) return;
    setWaiting(true);
    try {
      const reply = await api<{ text: string }>("ask", {
        id: v.run.id,
        pos: v.pos,
        question,
      });
      setAnswer(reply.text);
    } catch (e) {
      setAnswer((e as Error).message);
    } finally {
      setWaiting(false);
    }
  }
  return (
    <details>
      <summary>向模型提问</summary>
      <div className="stack-sm mt-3">
        <p className="hint">
          点击发送会把本题、选项、作答、答案、解析和问题发给 {host}
          ，可能产生费用。回复仅供参考。
        </p>
        <textarea
          aria-label="我的问题"
          placeholder="想弄清哪一步？"
          maxLength={800}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <Button
          className="justify-self-start"
          disabled={waiting || !question.trim()}
          onClick={send}
        >
          {waiting ? "等待回复…" : "发送问题"}
        </Button>
        {answer && (
          <p role="status" className="whitespace-pre-wrap">
            {answer}
          </p>
        )}
      </div>
    </details>
  );
}

function ClockFace({
  deadline,
  expired,
}: {
  deadline: number;
  expired: () => void;
}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, deadline - Math.floor(now / 1000));
  useEffect(() => {
    if (!left) expired();
  }, [left, expired]);
  return (
    <span className="row tabular-nums text-sm">
      <Clock size={16} />
      {formatClock(left)}
    </span>
  );
}

export function Study({
  v,
  provider,
  action,
  exit,
  busy,
}: {
  v: View;
  provider: string | null;
  action: Action;
  exit: () => void;
  busy: boolean;
}) {
  const { item, run, pos, states } = v;
  const [pick, setPick] = useState(item.choice);
  const [expanded, setExpanded] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [expired, setExpired] = useState(false);
  const id = run.id;
  const exam = run.mode === "exam";
  const feedback = item.feedback;
  const current = exam || feedback ? item.choice : pick;
  const open = (n: number) => action("open", { id, pos: n });
  const next = () => open(pos + 1);
  const remaining = states.filter((s) => s === "empty").length;
  const total = states.length;
  const canGoNext = pos < total - 1 && (exam || !!feedback);
  function choose(label: string) {
    if (feedback || busy) return;
    const choice = toggleQuestionChoice(item.kind, current, label);
    if (exam) action("answer", { id, pos, previous: current, choice });
    else setPick(choice);
  }
  return (
    <div className="stack">
      <header className="row justify-between">
        <Button variant="ghost" onClick={exit}>
          <ArrowLeft />
          {run.finished ? "学习记录" : exam ? "保存并退出" : "退出练习"}
        </Button>
        {run.deadline && !run.finished && (
          <ClockFace
            deadline={run.deadline}
            expired={() => {
              if (!expired && !busy) {
                setExpired(true);
                action("open", { id, pos });
              }
            }}
          />
        )}
      </header>
      <div className="row justify-between">
        <h1>
          {run.name} · {labels[run.mode]}
        </h1>
        {run.finished && (
          <Badge variant="success" className="px-3 py-2">
            答对 {states.filter((s) => s === "correct").length} / {total} 题
          </Badge>
        )}
      </div>
      <FlowSwipeableContainer
        showNavButton={false}
        canSwipeNext={!busy && canGoNext}
        onNext={next}
      >
        <Card className="panel stack">
          <QuizHeader
            isFirstTime={false}
            knowledgePointName={item.topic}
            currentQuestionIndex={pos}
            totalQuestions={total}
          />
          <div className="row justify-between">
            <Badge variant="outline">{questionTypeLabel(item.kind)}</Badge>
            <Button
              size="sm"
              variant="ghost"
              aria-label="收藏此题"
              aria-pressed={item.star}
              onClick={() => action("star", { id, pos, value: !item.star })}
            >
              <Star fill={item.star ? "currentColor" : "none"} />
              {item.star ? "已收藏" : "收藏"}
            </Button>
          </div>
          <QuestionCard
            className="px-0 py-0 font-medium"
            questionText={item.text}
          />
          <div className="grid gap-3">
            {Object.entries(item.options).map(([key, text]) => (
              <QuestionOption
                key={key}
                optionKey={key}
                optionText={text}
                isSelected={current.includes(key)}
                isCorrect={!!feedback?.solution.includes(key)}
                showAnalysis={!!feedback}
                isExpanded={expanded === key}
                analysisText={
                  feedback?.optionAnalysis[key] ||
                  ((feedback?.solution.includes(key)
                    ? "正确选项"
                    : "非正确选项") +
                    (current.includes(key) ? " · 已选" : " · 未选"))
                }
                onOptionClick={() => choose(key)}
                onToggleAnalysis={() =>
                  setExpanded(expanded === key ? "" : key)
                }
              />
            ))}
          </div>
          {feedback && (
            <div className="stack-sm border-t pt-4" role="status">
              <div className="row text-sm">
                {feedback.correct ? (
                  <CheckCircle className="text-emerald-600" size={20} />
                ) : (
                  <XCircle className="text-red-500" size={20} />
                )}
                <b>
                  {feedback.correct
                    ? "回答正确"
                    : current
                      ? "回答错误"
                      : "未作答"}
                </b>
                <span>
                  你的选择 {current || "—"} · 正确答案 {feedback.solution}
                </span>
              </div>
              {Object.keys(feedback.optionAnalysis).length > 0 && (
                <p className="hint">点击选项查看逐项解析。</p>
              )}
              {feedback.analysis && (
                <QuizFooter showAnalysis overallAnalysis={feedback.analysis} />
              )}
              {provider && <Ask v={v} host={provider} />}
            </div>
          )}
          {exam && !feedback && (
            <p className="hint" role="status">
              {busy ? "正在保存…" : current ? "已保存，可修改" : "请选择答案"} ·
              本卷尚有 {remaining} 题未作答
            </p>
          )}
          <div className="row justify-between">
            <Button
              variant="outline"
              disabled={pos === 0}
              onClick={() => open(pos - 1)}
            >
              <ArrowLeft />
              上一题
            </Button>
            {!exam && !feedback ? (
              <Button
                disabled={
                  !current || busy || (item.kind === 2 && current.length < 2)
                }
                onClick={() => action("answer", { id, pos, choice: current })}
              >
                提交答案
              </Button>
            ) : canGoNext ? (
              <Button onClick={next}>
                下一题
                <ArrowRight />
              </Button>
            ) : run.finished ? (
              <Button onClick={exit}>查看学习记录</Button>
            ) : (
              remaining > 0 && (
                <Button onClick={() => open(states.indexOf("empty"))}>
                  前往未答题
                </Button>
              )
            )}
          </div>
        </Card>
      </FlowSwipeableContainer>
      <Card className="panel stack-sm">
        <h3>答题卡</h3>
        <div className="row">
          {states.map((state, i) => (
            <button
              key={i}
              type="button"
              className={"slot " + state}
              aria-current={pos === i ? "step" : undefined}
              aria-label={
                "第 " +
                (i + 1) +
                " 题，" +
                {
                  saved: "已答",
                  empty: "未答",
                  correct: "正确",
                  wrong: "错误",
                }[state]
              }
              onClick={() => open(i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
        {exam &&
          !run.finished &&
          (confirm ? (
            <div className="row">
              <span>
                {remaining ? "还有 " + remaining + " 题未答。" : ""}
                交卷后不能修改。
              </span>
              <Button variant="outline" onClick={() => setConfirm(false)}>
                继续答题
              </Button>
              <Button onClick={() => action("submit", { id, pos })}>
                确认交卷
              </Button>
            </div>
          ) : (
            <Button
              className="justify-self-start"
              onClick={() => setConfirm(true)}
            >
              交卷
            </Button>
          ))}
      </Card>
    </div>
  );
}
