export const labels = {
  system: "系统学习",
  focus: "重点复习",
  random: "随机练习",
  wrong: "错题重练",
  stars: "我的收藏",
  exam: "模拟考试",
};
export type Mode = keyof typeof labels;
export type Stats = {
  name: string;
  done: number;
  right: number;
  total: number;
  stars: number;
};
export type Subject = Stats & {
  id: number;
  track: string | null;
  topics: Stats[];
  kinds: (Stats & { kind: number })[];
};
export type Run = {
  id: string;
  name: string;
  subject: number;
  started: number;
  deadline: number | null;
  finished: number | null;
  mode: Mode;
  position: number;
};
export type HistoryRow = Run & {
  total: number;
  right: number;
  answered: number;
};
export type Home = {
  available: number;
  subjects: Subject[];
  runs: HistoryRow[];
  provider: string | null;
  page: number;
  more: boolean;
};
export type View = {
  run: Run;
  pos: number;
  now: number;
  states: ("empty" | "saved" | "correct" | "wrong")[];
  item: {
    text: string;
    kind: number;
    topic: string;
    options: Record<string, string>;
    star: boolean;
    choice: string;
    feedback?: {
      correct: boolean;
      solution: string;
      analysis: string;
      optionAnalysis: Record<string, string>;
    };
  };
};
export type Action = (
  op: "open" | "start" | "answer" | "star" | "submit",
  data: Record<string, unknown>,
) => void;

export async function api<T>(
  op: string,
  data: Record<string, unknown> = {},
): Promise<T> {
  const response = await fetch("/api/" + op, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-FlowLaw": "1" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(op === "install" ? 120000 : 40000),
  }).catch(() => {
    throw new Error("连接中断，请确认本地服务正在运行。");
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "请求未完成，请刷新后重试。");
  return body;
}
