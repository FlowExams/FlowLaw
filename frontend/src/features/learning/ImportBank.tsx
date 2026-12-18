import { useState } from "react";
import { ArrowRight, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api } from "@/api";
import { PackInstaller } from "./PackInstaller";

const headers = "subject,topic,type,text,A,B,C,D,answer,analysis";
export function ImportBank({ done }: { done: () => void }) {
  const [file, setFile] = useState<File>();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<{ added: number; skipped: number }>();
  async function submit() {
    if (!file || loading) return;
    setLoading(true);
    setMessage("");
    setResult(undefined);
    try {
      if (file.size > 2 * 1024 * 1024)
        throw new Error("文件超过 2 MiB，请分批导入。");
      const raw = new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
      const format = file.name.split(".").pop()?.toLowerCase();
      setResult(await api("import", { raw, format }));
    } catch (e) {
      setMessage(
        e instanceof TypeError ? "请使用 UTF-8 编码。" : (e as Error).message,
      );
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="stack">
      <h1>导入题库</h1>
      <PackInstaller done={done} />
      <Card className="stack panel">
        <h2>自建题库</h2>
        <label>
          选择 UTF-8 编码的 CSV 或 JSON 文件
          <input
            type="file"
            accept=".csv,.json"
            disabled={loading}
            onChange={(e) => {
              setFile(e.target.files?.[0]);
              setMessage("");
              setResult(undefined);
            }}
          />
        </label>
        <p className="hint">
          一次最多 2,000 题、2
          MiB。重复题目自动跳过，任意一题格式有误时整批取消。
        </p>
        {message && <p role="alert">{message}</p>}
        {result && (
          <p role="status">
            新增 {result.added} 题，跳过 {result.skipped} 题。
          </p>
        )}
        <div className="row">
          {result ? (
            <Button onClick={done}>
              返回学习主页
              <ArrowRight />
            </Button>
          ) : (
            <Button disabled={!file || loading} onClick={submit}>
              {loading ? "正在导入…" : "确认导入"}
            </Button>
          )}
          <Button variant="outline" asChild>
            <a
              href={
                "data:text/csv;charset=utf-8," +
                encodeURIComponent("\ufeff" + headers + "\r\n")
              }
              download="FlowLaw.csv"
            >
              <Download />
              下载 CSV 表头
            </a>
          </Button>
        </div>
      </Card>
      <Card className="panel stack-sm">
        <h2>题目格式</h2>
        <code className="break-all">{headers}</code>
        <p>
          依次填写科目、知识点、题型、题干、选项、答案字母和解析。JSON
          请使用相同字段组成的对象数组。
        </p>
        <p className="hint">
          1 单选 · 2 多选 · 3 不定项 · 4 判断。选项从 A 连续填写，最多到
          D。多选答案字母连写，解析可留空。
        </p>
      </Card>
    </div>
  );
}
