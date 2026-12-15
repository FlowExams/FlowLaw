import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  FilePlus2,
  Shuffle,
  Star,
  Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FlowSubjectActionCard } from "@/features/flow/components/FlowSubjectActionCard";
import { KnowledgeHeatmapLegend } from "./KnowledgeHeatmapLegend";
import { getKnowledgeHeatmapNodeColor } from "./knowledge-heatmap";
import {
  labels,
  type HistoryRow,
  type Home,
  type Mode,
  type Stats,
  type Subject,
} from "@/api";

export type Start = (
  subject: Subject,
  mode: Mode,
  count?: number,
  minutes?: number,
  topic?: string,
) => void;

export function Records({
  rows,
  resume,
}: {
  rows: HistoryRow[];
  resume: (id: string) => void;
}) {
  if (!rows.length)
    return (
      <p className="hint">完成一次练习或开始考试后，就能在这里查看记录。</p>
    );
  return (
    <Card className="divide-y">
      {rows.map((r) => (
        <button key={r.id} className="record" onClick={() => resume(r.id)}>
          <div className="flex-1 text-left">
            <strong>
              {r.name} · {labels[r.mode]}
            </strong>
            <div className="hint">
              {new Date(r.started * 1000).toLocaleString("zh-CN", {
                month: "long",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </div>
          </div>
          <div className="text-right text-sm">
            {r.finished
              ? "答对 " + r.right + " / " + r.total
              : "已答 " + r.answered + " / " + r.total}
            <div className="text-primary">
              {r.finished ? "查看复盘" : "继续作答"}
            </div>
          </div>
          <ChevronRight size={16} />
        </button>
      ))}
    </Card>
  );
}

function tile(t: Stats) {
  if (!t.done) return { state: "unpracticed", name: "未练习" } as const;
  const ratio = t.right / t.done;
  if (ratio >= 0.8) return { state: "high", name: "高" } as const;
  if (ratio >= 0.5) return { state: "medium", name: "中" } as const;
  return { state: "low", name: "低" } as const;
}

export function Analysis({ s, start }: { s: Subject; start: Start }) {
  return (
    <div className="stack">
      <section>
        <h2>{s.name}</h2>
        <p className="hint">
          已练 {s.done} / {s.total} 题 · 每题按最近一次提交统计
        </p>
      </section>
      <div className="row">
        <Button onClick={() => start(s, "system")}>
          <BookOpen />
          系统学习
        </Button>
        <Button variant="outline" onClick={() => start(s, "random")}>
          <Shuffle />
          随机练习
        </Button>
        <Button variant="outline" onClick={() => start(s, "focus")}>
          <Target />
          重点复习
        </Button>
        <Button
          variant="outline"
          disabled={s.done === s.right}
          onClick={() => start(s, "wrong")}
        >
          错题重练 · {s.done - s.right}
        </Button>
        <Button
          variant="outline"
          disabled={!s.stars}
          onClick={() => start(s, "stars")}
        >
          <Star />
          收藏 · {s.stars}
        </Button>
      </div>
      <Card className="panel stack">
        <div>
          <h2>知识热力图</h2>
          <p className="hint">
            选择知识点开始专项练习。颜色取决于已练题目的正确率。
          </p>
        </div>
        <KnowledgeHeatmapLegend />
        <div className="grid gap-2 sm:grid-cols-2">
          {s.topics.map((t) => {
            const level = tile(t);
            return (
              <button
                key={t.name}
                className="topic"
                onClick={() => start(s, "focus", 10, undefined, t.name)}
              >
                <span
                  className="swatch"
                  style={{
                    background: getKnowledgeHeatmapNodeColor({
                      level: "P",
                      mastery_state: level.state,
                    }),
                  }}
                />
                <div className="flex-1 text-left">
                  <b>{t.name}</b>
                  <p className="hint">
                    答对 {t.right} / 已练 {t.done} · 共 {t.total} 题
                  </p>
                </div>
                <span className="hint">{level.name}</span>
                <ChevronRight size={15} />
              </button>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

export function Library({
  home,
  start,
  analyze,
  navigate,
  resume,
}: {
  home: Home;
  start: Start;
  analyze: (s: Subject) => void;
  navigate: (page: "import" | "history" | "exam") => void;
  resume: (id: string) => void;
}) {
  const sum = (key: "done" | "total" | "stars" | "right") =>
    home.subjects.reduce((n, s) => n + s[key], 0);
  return (
    <div className="stack">
      <header className="row justify-between">
        <h1>学习主页</h1>
        <Button variant="outline" onClick={() => navigate("import")}>
          <FilePlus2 />
          导入题库
        </Button>
      </header>
      <Card className="metrics">
        {[
          ["已练题目", sum("done") + " / " + sum("total")],
          ["待复习错题", sum("done") - sum("right")],
          ["收藏题目", sum("stars")],
        ].map(([name, value]) => (
          <div key={name}>
            <p className="hint">{name}</p>
            <strong>{value}</strong>
          </div>
        ))}
      </Card>
      <section className="stack-sm">
        <div>
          <h2>心流模式</h2>
          <p className="hint">
            提交后查看解析。点击科目可重练错题或查看收藏。
          </p>
        </div>
        <div className="subjects">
          {home.subjects.map((s) => (
            <FlowSubjectActionCard
              key={s.id}
              name={s.name}
              onHub={() => analyze(s)}
              onAnalysis={() => analyze(s)}
              onSystem={() => start(s, "system")}
              onFocus={() => start(s, "focus")}
            />
          ))}
          <button className="add" onClick={() => navigate("import")}>
            <FilePlus2 size={23} />
            添加科目
          </button>
        </div>
      </section>
      <section className="stack-sm">
        <h2>物语模式</h2>
        <Card className="row justify-between panel">
          <div>
            <h3>模拟考试</h3>
            <p className="hint">自选科目与时长，交卷后逐题复盘。</p>
          </div>
          <Button onClick={() => navigate("exam")}>
            设置试卷
            <ArrowRight />
          </Button>
        </Card>
      </section>
      {home.runs.length > 0 && (
        <section className="stack-sm">
          <div className="row justify-between">
            <h2>最近学习</h2>
            <Button variant="ghost" onClick={() => navigate("history")}>
              全部记录
              <ChevronRight />
            </Button>
          </div>
          <Records rows={home.runs.slice(0, 3)} resume={resume} />
        </section>
      )}
    </div>
  );
}

export function ExamSetup({
  subjects,
  start,
}: {
  subjects: Subject[];
  start: Start;
}) {
  const [index, setIndex] = useState(0);
  const s = subjects[index];
  const [count, setCount] = useState(String(Math.min(10, s?.total || 1)));
  const [minutes, setMinutes] = useState("15");
  if (!s) return <p>请先导入题目。</p>;
  return (
    <div className="stack">
      <h1>模拟考试</h1>
      <Card className="panel">
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            start(s, "exam", Number(count), Number(minutes));
          }}
        >
          <label>
            考试科目
            <select
              value={index}
              onChange={(e) => {
                const i = Number(e.target.value);
                setIndex(i);
                setCount(String(Math.min(10, subjects[i].total)));
              }}
            >
              {subjects.map((v, i) => (
                <option key={v.id} value={i}>
                  {v.name}（{v.total} 题）
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              题目数量
              <input
                required
                type="number"
                min={1}
                max={Math.min(100, s.total)}
                value={count}
                onChange={(e) => setCount(e.target.value)}
              />
            </label>
            <label>
              考试时长（分钟）
              <input
                required
                type="number"
                min={1}
                max={240}
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              />
            </label>
          </div>
          <p className="hint">
            随机抽题，每题 1
            分，多选题须全部选对。选择后自动保存，离开页面仍会计时，到时自动交卷。
          </p>
          <Button className="justify-self-start">
            开始考试
            <ArrowRight />
          </Button>
        </form>
      </Card>
    </div>
  );
}
