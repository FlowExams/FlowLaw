"""Validate questions, append manual imports and replace bundled subjects."""

import csv
import hashlib
import io
import json
import re
import unicodedata

from .answering import normalize_choice_answer


class Problem(ValueError):
    """Messages safe to display in the client."""


FIELDS = {"subject", "topic", "type", "text", "A", "B", "C", "D", "answer", "analysis"}
REQUIRED = FIELDS - {"C", "D", "analysis"}


def field(row, key, limit, optional=False):
    value = row.get(key, "")
    if (
        not isinstance(value, str)
        or len(value) > limit
        or (not optional and not value.strip())
    ):
        raise Problem(f"{key} 字段缺失或长度不合要求（最多 {limit} 字）")
    return value.strip()


def choice(value, kind, options, *, draft=False):
    if not isinstance(value, str):
        raise Problem("请使用选项字母")
    normalized = unicodedata.normalize("NFKC", value).upper().strip()
    if draft and not normalized:
        return ""
    if not re.fullmatch("[A-D]{1,4}", normalized) or set(normalized) - options.keys():
        raise Problem("请核对选项字母")
    multiple = kind in (2, 3)
    result = normalize_choice_answer(normalized, multiple=multiple)
    if len(result) != len(normalized) or (not draft and kind == 2 and len(result) < 2):
        raise Problem("选项数量与题型不符，或存在重复选项")
    return result


def validate(row, *, packaged=False):
    allowed = FIELDS | {"option_analysis"} if packaged else FIELDS
    if not isinstance(row, dict) or row.keys() - allowed:
        raise Problem("存在未知字段或多余的列")
    kind = str(row.get("type"))
    if kind not in ("1", "2", "3", "4"):
        raise Problem("题型应为 1、2、3 或 4")
    kind = int(kind)
    opts = {k: field(row, k, 1500, k in "CD") for k in "ABCD"}
    opts = {k: v for k, v in opts.items() if v}
    if ("D" in opts and "C" not in opts) or (kind == 4 and len(opts) != 2):
        raise Problem("请按字母顺序填写选项，判断题仅使用 A、B")
    notes = row.get("option_analysis", {})
    if not isinstance(notes, dict) or notes.keys() - opts.keys():
        raise Problem("选项解析应按选项字母填写")
    notes = {key: field(notes, key, 6000) for key in sorted(notes)}
    return (
        field(row, "subject", 40),
        field(row, "topic", 80, packaged),
        kind,
        field(row, "text", 5000),
        json.dumps(opts, ensure_ascii=False),
        choice(row.get("answer"), kind, opts),
        field(row, "analysis", 6000, True),
        json.dumps(notes, ensure_ascii=False),
    )


def parse(raw, fmt):
    if not isinstance(raw, str) or fmt not in ("json", "csv"):
        raise Problem("请选择 JSON 或 CSV 文件")
    if len(raw.encode("utf-8")) > 2 * 1024 * 1024:
        raise Problem("文件超过 2 MiB，请分批导入")
    raw = raw.lstrip("\ufeff")
    try:
        if fmt == "json":
            rows = json.loads(raw)
        else:
            reader = csv.DictReader(io.StringIO(raw), strict=True)
            keys = reader.fieldnames or []
            if not REQUIRED <= set(keys) or len(set(keys)) != len(keys):
                raise Problem("请检查 CSV 表头是否完整且没有重名")
            rows = []
            for row in reader:
                rows.append(row)
                if len(rows) > 2000:
                    raise Problem("每次最多导入 2000 道题")
    except (json.JSONDecodeError, csv.Error, RecursionError, OverflowError) as exc:
        raise Problem("文件格式有误，请使用 UTF-8 编码") from exc
    if not isinstance(rows, list) or not 1 <= len(rows) <= 2000:
        raise Problem("每次请导入 1 至 2000 道题")
    return rows


def retire(db, ids):
    # Keep only historical copies still needed by existing runs or favorites.
    db.executemany(
        """DELETE FROM questions WHERE id=?
           AND NOT EXISTS (SELECT 1 FROM slots WHERE question=questions.id)
           AND NOT EXISTS (SELECT 1 FROM stars WHERE question=questions.id)""",
        ((qid,) for qid in ids),
    )
    db.executemany(
        "UPDATE questions SET active=0 WHERE id=?", ((qid,) for qid in ids)
    )


def add(db, rows, *, packaged=False):
    count = updated = total = 0
    subjects = {}
    previous = {}
    reserved = (
        set()
        if packaged
        else {
            r[0]
            for r in db.execute(
                "SELECT name FROM subjects JOIN packs ON subjects.id=packs.subject"
            )
        }
    )
    for index, row in enumerate(rows, 1):
        total = index
        try:
            values = validate(row, packaged=packaged)
            if values[0] in reserved:
                raise Problem("请为自建科目使用其他名称")
        except Problem as exc:
            raise Problem(f"第 {index} 条记录：{exc}") from exc
        # Legacy packs hashed an empty analysis. Keep that identity across updates.
        identity = (*values[:6], "") if packaged else values[:7]
        digest = hashlib.sha256(json.dumps(identity).encode()).hexdigest()
        name = values[0]
        if name not in subjects:
            db.execute("INSERT OR IGNORE INTO subjects(name) VALUES (?)", (name,))
            subjects[name] = db.execute(
                "SELECT id FROM subjects WHERE name=?", (name,)
            ).fetchone()[0]
            if packaged:
                previous.update(
                    db.execute(
                        "SELECT digest,id FROM active_questions WHERE subject=?",
                        (subjects[name],),
                    )
                )
        record = db.execute(
            """INSERT OR IGNORE INTO questions(subject,topic,kind,body,options,solution,analysis,option_analysis,digest)
               VALUES(?,?,?,?,?,?,?,?,?)""",
            (subjects[name], *values[1:], digest),
        )
        count += record.rowcount
        if packaged and not record.rowcount:
            previous.pop(digest, None)
            updated += db.execute(
                """UPDATE questions SET active=1,analysis=?,option_analysis=?
                   WHERE digest=? AND (active=0 OR analysis<>? OR option_analysis<>?)""",
                (*values[6:], digest, *values[6:]),
            ).rowcount
    result = {"added": count, "skipped": total - count - updated}
    if previous:
        retire(db, previous.values())
        result["retired"] = len(previous)
    if updated:
        result["updated"] = updated
    return result


def sample():
    """Create small, reproducible examples without a network connection."""
    rows = []
    for i in range(12):
        a, b = i + 2, i % 5 + 2
        topic, expr, value = [
            ("四则运算", f"{a} + {b} × 3", a + b * 3),
            ("数列求和", f"从 1 到 {a} 的整数之和", a * (a + 1) // 2),
            ("余数", f"{a * 11} 除以 {b + 1} 的余数", a * 11 % (b + 1)),
        ][i % 3]
        picks = [value + 1, value + 2, value + 3]
        picks.insert((i * 7 + 1) % 4, value)
        rows.append(
            dict(
                subject="数字推理",
                topic=topic,
                type=1,
                text=f"{expr} 是多少？",
                answer="ABCD"[picks.index(value)],
                analysis=f"{expr} 为 {value}。",
                **dict(zip("ABCD", map(str, picks))),
            )
        )
    return rows
