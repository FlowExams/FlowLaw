import { useEffect, useState } from "react";
import { ArrowRight, LibraryBig } from "lucide-react";
import { api } from "@/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type Pack = {
  id: string;
  name: string;
  track: string;
} & (
  | { version: string; count: number; installed: boolean; error?: never }
  | { error: string; version?: never; count?: never; installed?: never }
);

const number = (value: number) => value.toLocaleString("zh-CN");

export function PackInstaller({ done }: { done: () => void }) {
  const [packs, setPacks] = useState<Pack[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{
    added: number;
    updated?: number;
    retired?: number;
    skipped: number;
  }>();

  async function refresh() {
    setBusy(true);
    setError("");
    try {
      const items = await api<Pack[]>("catalog");
      setPacks(items);
      setSelected(
        new Set(
          items.filter((p) => p.version && !p.installed).map((p) => p.id),
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);

  const chosen = packs.filter((p) => selected.has(p.id));
  const total = chosen.reduce((n, p) => n + (p.count || 0), 0);

  function toggle(group: Pack[], check: boolean) {
    const next = new Set(selected);
    for (const p of group) {
      if (check) next.add(p.id);
      else next.delete(p.id);
    }
    setSelected(next);
  }
  async function install() {
    if (busy || !total) return;
    setBusy(true);
    setError("");
    try {
      const selection = Object.fromEntries(
        chosen.map((p) => [p.id, p.version]),
      );
      setResult(await api("install", { selection }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (result)
    return (
      <Card className="panel stack-sm">
        <h2>题库安装完成</h2>
        <p role="status">
          新增 {number(result.added)} 题，
          {result.updated ? `更新 ${number(result.updated)} 题，` : ""}
          {result.retired ? `移除 ${number(result.retired)} 道旧题，` : ""}
          跳过 {number(result.skipped)} 条重复记录。
        </p>
        <Button className="justify-self-start" onClick={done}>
          开始学习 <ArrowRight />
        </Button>
      </Card>
    );
  if (!packs.length && !error && !busy) return null;
  return (
    <Card className="panel stack-sm">
      <div className="row justify-between">
        <h2 className="row">
          <LibraryBig size={20} />
          法考与法硕题库
        </h2>
        <Button variant="ghost" size="sm" disabled={busy} onClick={refresh}>
          刷新列表
        </Button>
      </div>
      <p className="hint">
        勾选要安装的科目。更新后，新练习和考试只使用新版题目，已有试卷和作答记录仍可查看。
      </p>
      {[...new Set(packs.map((p) => p.track))].map((track) => {
        const group = packs.filter((p) => p.track === track);
        const available = group.filter((p) => p.version && !p.installed);
        const all = available.every((p) => selected.has(p.id));
        return (
          <fieldset
            key={track}
            disabled={busy}
            className="min-w-0 border-t pt-3"
          >
            <div className="row justify-between mb-2">
              <h3>
                {track} · {group.length} 科 ·{" "}
                {number(group.reduce((n, p) => n + (p.count || 0), 0))} 条
              </h3>
              {!!available.length && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => toggle(available, !all)}
                >
                  {all ? "取消全选" : "全选"}
                  {track}
                </Button>
              )}
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {group.map((p) => (
                <label key={p.id} className="pack-option">
                  <input
                    type="checkbox"
                    checked={p.installed || selected.has(p.id)}
                    disabled={!p.version || p.installed}
                    onChange={(e) => toggle([p], e.target.checked)}
                  />
                  <span>{p.name}</span>
                  <span className="hint">
                    {p.error ||
                      (p.installed ? "已安装" : number(p.count || 0) + " 题")}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}
      {error && <p role="alert">{error}</p>}
      {busy && (
        <p role="status">
          {packs.length ? "正在校验和安装，请稍候…" : "正在读取题库目录…"}
        </p>
      )}
      {!!packs.length && (
        <div className="row justify-between border-t pt-4">
          <span className="hint">
            已选 {chosen.length} 科 · {number(total)} 条记录
          </span>
          <Button disabled={busy || !total} onClick={install}>
            安装所选科目
          </Button>
        </div>
      )}
    </Card>
  );
}
