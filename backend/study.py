"""Local practice and mock exams. Each slot refers to an immutable question."""

import json
import re
import time

from . import bank, packs
from .bank import Problem

MODES = ("system", "random", "focus", "wrong", "stars", "exam")
PAGE_SIZE = 12


def integer(value, low, high):
    if type(value) is not int or not low <= value <= high:
        raise Problem(f"请输入 {low} 到 {high} 之间的整数")
    return value


def finish(db, rid, now):
    db.execute(
        """UPDATE slots SET graded=?, correct=(choice=(
        SELECT solution FROM questions WHERE id=slots.question))
        WHERE run=? AND graded IS NULL""",
        (now, rid),
    )
    db.execute("UPDATE runs SET finished=? WHERE id=? AND finished IS NULL", (now, rid))


def select_questions(db, subject, mode, total, data):
    filters = ["q.subject=?"]
    args = [subject]
    if data.get("topic") is not None:
        if not isinstance(data["topic"], str):
            raise Problem("知识点格式有误")
        filters.append("q.topic=?")
        args.append(data["topic"])
    if data.get("kind") is not None:
        filters.append("q.kind=?")
        args.append(integer(data["kind"], 1, 4))
    join = ""
    order = "q.id"
    if mode in ("exam", "random"):
        order = "random()"
    elif mode == "stars":
        join = "JOIN stars ON stars.question=q.id"
    else:
        join = """LEFT JOIN slots a ON a.rowid=(
            SELECT rowid FROM slots WHERE question=q.id AND graded IS NOT NULL
            ORDER BY graded DESC,rowid DESC LIMIT 1)"""
        if mode == "wrong":
            filters.append("a.correct=0")
        elif mode == "focus":
            order = (
                "CASE a.correct WHEN 0 THEN 0 WHEN 1 THEN 2 ELSE 1 END, a.graded, q.id"
            )
        else:
            order = "a.graded, q.id"
    # All SQL fragments are fixed here. Client values are bound parameters.
    return db.execute(
        f"SELECT q.id FROM active_questions q {join} WHERE {' AND '.join(filters)} ORDER BY {order} LIMIT ?",
        [*args, total],
    ).fetchall()


def empty_stats(name):
    return {"name": name, "total": 0, "done": 0, "right": 0, "stars": 0}


def summary(db, page):
    subjects = {}
    for row in db.execute("""
        SELECT s.id,s.name,p.track FROM subjects s LEFT JOIN packs p ON p.subject=s.id ORDER BY s.id
    """):
        subjects[row["id"]] = dict(
            empty_stats(row["name"]),
            id=row["id"],
            track=row["track"],
            topics={},
            kinds={},
        )
    # Aggregate from the compact index. Only look up grades for attempted questions.
    for row in db.execute("""
        SELECT subject,topic,kind,count(*) AS total,0 AS done,0 AS right,0 AS stars
        FROM active_questions GROUP BY subject,topic,kind
        UNION ALL
        SELECT q.subject,q.topic,q.kind,0,count(*),sum(a.correct),0
        FROM slots a JOIN active_questions q ON q.id=a.question
        WHERE a.graded IS NOT NULL AND a.rowid=(
            SELECT rowid FROM slots WHERE question=a.question AND graded IS NOT NULL
            ORDER BY graded DESC,rowid DESC LIMIT 1)
        GROUP BY q.subject,q.topic,q.kind
        UNION ALL
        SELECT q.subject,q.topic,q.kind,0,0,0,count(*)
        FROM stars JOIN active_questions q ON q.id=stars.question GROUP BY q.subject,q.topic,q.kind
    """):
        s = subjects[row["subject"]]
        groups = [
            s,
            s["kinds"].setdefault(row["kind"], dict(empty_stats(""), kind=row["kind"])),
        ]
        if row["topic"]:
            groups.append(
                s["topics"].setdefault(row["topic"], empty_stats(row["topic"]))
            )
        for group in groups:
            for key in ("total", "done", "right", "stars"):
                group[key] += row[key]
    for s in subjects.values():
        s["topics"] = list(s["topics"].values())
        s["kinds"] = [s["kinds"][k] for k in sorted(s["kinds"])]
    runs = [
        dict(row)
        for row in db.execute(
            """
        SELECT r.*,s.name, count(*) AS total, sum(a.choice!='') AS answered,
        coalesce(sum(a.correct),0) AS right FROM runs r JOIN subjects s ON s.id=r.subject
        JOIN slots a ON a.run=r.id GROUP BY r.id
        ORDER BY r.finished IS NULL DESC, r.started DESC,r.rowid DESC LIMIT ? OFFSET ?
        """,
            (PAGE_SIZE + 1, page * PAGE_SIZE),
        )
    ]
    return {
        "subjects": list(subjects.values()),
        "available": sum(1 for _ in packs.files()),
        "runs": runs[:PAGE_SIZE],
        "more": len(runs) > PAGE_SIZE,
        "page": page,
    }


def start(db, rid, data, now):
    mode = data.get("mode")
    if mode not in MODES:
        raise Problem("未识别的学习模式")
    subject = integer(data.get("subject"), 1, 2**31 - 1)
    total = integer(data.get("count"), 1, 100)
    rows = select_questions(db, subject, mode, total, data)
    if not rows:
        raise Problem("暂无符合条件的题目")
    deadline = None
    if mode == "exam":
        if total > len(rows):
            raise Problem("试卷题量超过本科题目数量")
        deadline = now + 60 * integer(data.get("minutes"), 1, 240)
    db.execute(
        "INSERT INTO runs(id,subject,mode,started,deadline) VALUES(?,?,?,?,?)",
        (rid, subject, mode, now, deadline),
    )
    db.executemany(
        "INSERT INTO slots(run,pos,question) VALUES(?,?,?)",
        [(rid, pos, q["id"]) for pos, q in enumerate(rows)],
    )


def load_run(db, rid):
    r = db.execute(
        "SELECT r.*,s.name FROM runs r JOIN subjects s ON s.id=r.subject WHERE r.id=?",
        (rid,),
    ).fetchone()
    if not r:
        raise Problem("找不到学习记录，请返回首页")
    return dict(r)


def question_at(db, rid, pos):
    row = db.execute(
        """SELECT q.*,a.choice,a.correct,a.graded,stars.question IS NOT NULL AS star
        FROM slots a JOIN questions q ON q.id=a.question
        LEFT JOIN stars ON stars.question=q.id WHERE a.run=? AND a.pos=?""",
        (rid, pos),
    ).fetchone()
    if not row:
        raise Problem("题号超出范围")
    return dict(row)


def view(db, rid, pos, now):
    run = load_run(db, rid)
    q = question_at(db, rid, pos)
    states = [
        ("correct" if row["correct"] else "wrong")
        if row["graded"] is not None
        else ("saved" if row["choice"] else "empty")
        for row in db.execute("SELECT * FROM slots WHERE run=? ORDER BY pos", (rid,))
    ]
    item = {
        "text": q["body"],
        "kind": q["kind"],
        "topic": q["topic"],
        "options": json.loads(q["options"]),
        "star": bool(q["star"]),
        "choice": q["choice"],
    }
    if q["graded"] is not None and (
        run["mode"] != "exam" or run["finished"] is not None
    ):
        notes = json.loads(q["option_analysis"])
        analysis = q["analysis"]
        # Some packs repeat the four expandable notes verbatim after the summary.
        if notes.keys() == set("ABCD"):
            suffix = "".join(f"\n\n{k}项：{notes[k]}" for k in "ABCD")
            analysis = analysis.removesuffix(suffix)
        item["feedback"] = {
            "correct": bool(q["correct"]),
            "solution": q["solution"],
            "analysis": analysis,
            "optionAnalysis": notes,
        }
    return {"run": run, "pos": pos, "states": states, "item": item, "now": now}


def _handle(db, op, data, now):
    if op == "catalog":
        return packs.catalog(db)
    if op == "install":
        return packs.install(db, data.get("selection"))
    if op == "import":
        return bank.add(db, bank.parse(data.get("raw"), data.get("format")))
    if op == "home":
        return summary(db, integer(data.get("page", 0), 0, 1000000))
    rid = data.get("id")
    if not isinstance(rid, str) or not re.fullmatch("[a-zA-Z0-9-]{12,64}", rid):
        raise Problem("学习记录编号无效")
    if (
        op == "start"
        and not db.execute("SELECT 1 FROM runs WHERE id=?", (rid,)).fetchone()
    ):
        start(db, rid, data, now)
    run = load_run(db, rid)
    pos = integer(data.get("pos", run["position"]), 0, 99)
    q = question_at(db, rid, pos)
    exam = run["mode"] == "exam"
    if op == "star":
        if type(data.get("value")) is not bool:
            raise Problem("请确认收藏状态")
        db.execute(
            "INSERT OR IGNORE INTO stars VALUES(?)"
            if data["value"]
            else "DELETE FROM stars WHERE question=?",
            (q["id"],),
        )
    elif op == "submit" and exam:
        if run["finished"] is None:
            finish(db, rid, now)
    elif op == "answer":
        if run["finished"] is None:
            value = bank.choice(
                data.get("choice"), q["kind"], json.loads(q["options"]), draft=exam
            )
            if exam:
                if q["choice"] not in (data.get("previous"), value):
                    raise Problem("答题进度已更新，请刷新页面")
                db.execute(
                    "UPDATE slots SET choice=? WHERE run=? AND pos=?", (value, rid, pos)
                )
            elif q["graded"] is None:
                db.execute(
                    "UPDATE slots SET choice=?,correct=?,graded=? WHERE run=? AND pos=?",
                    (value, value == q["solution"], now, rid, pos),
                )
                if not db.execute(
                    "SELECT 1 FROM slots WHERE run=? AND graded IS NULL", (rid,)
                ).fetchone():
                    finish(db, rid, now)
    elif op not in ("open", "start"):
        raise Problem("未知操作")
    if run["finished"] is None:
        db.execute("UPDATE runs SET position=? WHERE id=?", (pos, rid))
    return view(db, rid, pos, now)


def handle(db, op, data, now=None):
    if not isinstance(data, dict):
        raise Problem("请求格式有误")
    with db:
        db.execute("BEGIN IMMEDIATE")
        now = int(time.time()) if now is None else now
        for row in db.execute(
            "SELECT id,deadline FROM runs WHERE finished IS NULL AND deadline<=?",
            (now,),
        ).fetchall():
            finish(db, row["id"], row["deadline"])
        return _handle(db, op, data, now)
