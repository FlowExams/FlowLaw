import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BookOpen,
  Clock3,
  ExternalLink,
  FilePlus2,
  GraduationCap,
  House,
  Moon,
  Sun,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, type Action, type Home, type View } from "@/api";
import {
  Library,
  ExamSetup,
  Analysis,
  Records,
  type Start,
} from "@/features/learning/Overview";
import { ImportBank } from "@/features/learning/ImportBank";
import "@/app/globals.css";
import "./layout.css";

const Study = lazy(() =>
  import("@/features/quiz/Study").then((module) => ({ default: module.Study })),
);

const tabs = [
  ["home", "学习主页", House],
  ["exam", "模拟考试", GraduationCap],
  ["history", "学习记录", Clock3],
  ["import", "导入题库", FilePlus2],
] as const;
type Page = (typeof tabs)[number][0] | "subject" | "study";

function App() {
  const [home, setHome] = useState<Home>();
  const [view, setView] = useState<View>();
  const [track, setTrack] = useState("全部");
  const [subjectId, setSubjectId] = useState(0);
  const [page, setPage] = useState<Page>("home");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dark, setDark] = useState(
    () => localStorage.getItem("theme") === "dark",
  );
  const lock = useRef(false);
  const retry = useRef<() => void>(() => {});
  const heading = useRef<HTMLElement>(null);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [page, view?.pos, view?.run.id]);

  async function request(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    retry.current = () => void request(fn);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
      window.scrollTo(0, 0);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function navigate(target: Page, offset = 0) {
    void request(async () => {
      const value = await api<Home>("home", { page: offset });
      setHome(value);
      setPage(target);
      setView(undefined);
      history.replaceState(null, "", location.pathname);
    });
  }
  const action: Action = (op, data) =>
    void request(async () => {
      const next = await api<View>(op, data);
      setView(next);
      setPage("study");
      history.replaceState(null, "", "#study/" + next.run.id + "/" + next.pos);
    });
  useEffect(() => {
    void request(async () => {
      const value = await api<Home>("home");
      setHome(value);
      const route = location.hash.match(/^#study\/([a-zA-Z0-9-]+)\/(\d+)$/);
      if (route) {
        setView(
          await api<View>("open", { id: route[1], pos: Number(route[2]) }),
        );
        setPage("study");
      }
    });
  }, []);
  const start: Start = (subject, mode, count = 10, minutes = 15, topic, kind) =>
    action("start", {
      id: crypto.randomUUID(),
      subject: subject.id,
      mode,
      count,
      minutes,
      topic,
      kind,
    });
  const resume = (id: string) => action("open", { id });
  const subject = home?.subjects.find((s) => s.id === subjectId);
  return (
    <>
      <aside>
        <div className="brand">
          <BookOpen aria-hidden size={26} />
          心流物语
        </div>
        <nav aria-label="主导航">
          {tabs.map(([value, label, Icon]) => (
            <button
              key={value}
              disabled={busy}
              aria-current={
                (page === "subject" ? "home" : page) === value
                  ? "page"
                  : undefined
              }
              onClick={() => navigate(value)}
            >
              <Icon size={19} />
              {label}
            </button>
          ))}
        </nav>
        <div className="tools">
          <button aria-label="切换深浅主题" onClick={() => setDark(!dark)}>
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <a
            href="https://lawexam.testa.plus"
            rel="noreferrer"
            target="_blank"
            title="lawexam.testa.plus"
          >
            官方网站 <ExternalLink size={14} />
          </a>
        </div>
      </aside>
      <main tabIndex={-1} ref={heading} aria-busy={busy}>
        {error && (
          <div role="alert" className="row mb-4">
            {error}
            <Button onClick={() => retry.current()}>重试</Button>
          </div>
        )}
        {!home && !error && <div role="status">正在读取学习记录…</div>}
        {home && (
          <fieldset disabled={busy} className="min-w-0">
            {page === "home" && (
              <Library
                home={home}
                track={track}
                setTrack={setTrack}
                start={start}
                resume={resume}
                navigate={navigate}
                analyze={(s) => {
                  setSubjectId(s.id);
                  setPage("subject");
                }}
              />
            )}
            {page === "exam" && (
              <ExamSetup subjects={home.subjects} track={track} start={start} />
            )}
            {page === "subject" && subject && (
              <Analysis s={subject} start={start} />
            )}
            {page === "import" && (
              <ImportBank
                done={() => {
                  setTrack("全部");
                  navigate("home");
                }}
              />
            )}
            {page === "history" && (
              <div className="stack">
                <h1>学习记录</h1>
                <Records rows={home.runs} resume={resume} />
                <div className="row">
                  {!!home.page && (
                    <Button
                      variant="outline"
                      onClick={() => navigate("history", home.page - 1)}
                    >
                      上一页
                    </Button>
                  )}
                  {home.more && (
                    <Button
                      variant="outline"
                      onClick={() => navigate("history", home.page + 1)}
                    >
                      下一页
                    </Button>
                  )}
                </div>
              </div>
            )}
            {page === "study" && view && (
              <Suspense fallback={<div role="status">正在加载答题页…</div>}>
                <Study
                  key={view.run.id + ":" + view.pos}
                  v={view}
                  provider={home.provider}
                  action={action}
                  busy={busy}
                  exit={() => navigate("history")}
                />
              </Suspense>
            )}
          </fieldset>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
