import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from backend import bank, packs, storage, study
from backend.bank import Problem


def sample(kind=1, text="示例"):
    return {
        "type": kind,
        "text": text,
        "options": dict(zip("ABCD", "甲乙丙丁")),
        "answer": "AB" if kind == 2 else "A",
    }


class BundledAnalysisTest(unittest.TestCase):
    def test_bundled_questions_are_unique_and_include_all_explanations(self):
        for key, track, path in packs.files():
            with self.subTest(pack=key):
                _, rows = packs.read(path)
                seen = set()
                adapted = packs.adapt(rows, f"{track} · {path.stem}")
                for index, row in enumerate(adapted, 1):
                    identity = bank.validate(row, packaged=True)[:6]
                    self.assertTrue(identity not in seen, f"第 {index} 题重复")
                    seen.add(identity)
                    notes = row.get("option_analysis", {})
                    self.assertEqual(set(notes), set("ABCD"), index)
                    for text in (row.get("analysis"), *notes.values()):
                        self.assertTrue(isinstance(text, str) and text.strip(), index)


class PackTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name).resolve()
        self.enterContext(patch.object(packs, "ROOT", self.root))
        self.db = storage.connect(":memory:")
        self.addCleanup(self.db.close)
        storage.initialize(self.db)

    def write(self, path, rows):
        dest = self.root / path
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(json.dumps(rows), encoding="utf-8")

    def call(self, op, **kwargs):
        return study.handle(self.db, op, kwargs, now=100)

    def selection(self):
        return {p["id"]: p["version"] for p in self.call("catalog")}

    def simulate_v3(self):
        self.db.executescript(
            "DROP VIEW active_questions; DROP INDEX by_kind;"
            "ALTER TABLE questions DROP COLUMN active;"
            "CREATE INDEX by_kind ON questions(subject,topic,kind);"
            "PRAGMA user_version=3;"
        )

    def test_catalog_is_metadata_only_and_paths_are_closed(self):
        self.assertEqual(self.call("catalog"), [])
        self.write("law-exam/示例.json", [sample()])
        self.write("law-master/other/示例.json", [sample()])
        self.write("other/示例.json", [sample()])
        items = self.call("catalog")
        self.assertEqual(len(items), 1)
        self.assertEqual(
            set(items[0]), {"id", "track", "name", "count", "installed", "version"}
        )
        self.assertRaises(Problem, self.call, "install", selection={"../示例": "a"})
        self.assertRaises(Problem, self.call, "install", selection={})
        old = self.selection()
        self.write("law-exam/示例.json", [sample(), sample(2)])
        self.assertRaises(Problem, self.call, "install", selection=old)
        self.assertEqual(len(self.call("home")["subjects"]), 1)

    def test_atomicity_and_strict_shape(self):
        self.write("law-exam/同名.json", [sample()])
        for bad in (
            sample() | {"extra": 1},
            sample() | {"analysis": None},
            sample() | {"analysis": "长" * 6001},
            sample() | {"option_analysis": []},
            sample() | {"option_analysis": {"E": "无此选项"}},
            sample() | {"option_analysis": {"A": 1}},
            sample(0),
            sample(True),
            sample() | {"answer": "AA"},
            sample() | {"options": {}},
            sample(2) | {"answer": "A"},
        ):
            self.write("law-master/同名.json", [sample(), bad])
            self.assertRaises(Problem, self.call, "install", selection=self.selection())
            self.assertFalse(any(p["installed"] for p in self.call("catalog")))
            self.assertEqual(len(self.call("home")["subjects"]), 1)

    def test_install_retry_update_and_independent_tracks(self):
        self.write("law-exam/同名.json", [sample(), sample(), sample(2)])
        self.write("law-master/同名.json", [sample()])
        selection = self.selection()
        self.assertEqual(
            self.call("install", selection=selection), {"added": 3, "skipped": 1}
        )
        self.assertEqual(
            self.call("install", selection=selection), {"added": 0, "skipped": 4}
        )
        _, exam, master = self.call("home")["subjects"]
        self.assertEqual((exam["track"], master["track"]), ("法考", "法硕"))
        self.assertEqual(exam["topics"], [])
        self.assertEqual(master["total"], 1)
        rid = "study-slots-001"
        self.call("start", id=rid, subject=exam["id"], mode="random", kind=2, count=1)
        self.call("answer", id=rid, choice="BA")
        self.call("star", id=rid, value=True)
        self.write("law-exam/同名.json", [sample(), sample(2), sample(3)])
        self.assertEqual(self.call("install", selection=self.selection())["added"], 1)
        self.assertEqual(self.call("open", id=rid)["states"], ["correct"])
        _, exam, master = self.call("home")["subjects"]
        self.assertEqual((exam["total"], exam["right"], exam["stars"]), (3, 1, 1))
        self.assertEqual(master["done"], 0)
        self.assertEqual(exam["kinds"][1]["done"], 1)
        self.assertRaises(
            Problem,
            self.call,
            "import",
            format="json",
            raw=json.dumps([bank.sample()[0] | {"subject": exam["name"]}]),
        )

    def test_kind_filter_exam_and_latest_grade(self):
        details = {"analysis": "整体说明", "option_analysis": {"A": "甲符合条件"}}
        self.write("law-exam/示例.json", [sample(), sample(2), sample(3) | details])
        self.call("install", selection=self.selection())

        def start(rid, kind, count=1):
            return self.call(
                "start",
                id=rid,
                subject=2,
                mode="exam",
                count=count,
                minutes=1,
                kind=kind,
            )

        rid = "types-quiz-001"
        self.assertRaises(Problem, start, rid, 3, 2)
        self.assertRaises(Problem, start, rid, 5)
        self.assertEqual(start(rid, 3)["item"]["kind"], 3)
        self.assertNotIn(
            "feedback", self.call("answer", id=rid, choice="AB", previous="")["item"]
        )
        result = self.call("submit", id=rid)
        self.assertEqual(result["states"], ["wrong"])
        feedback = result["item"]["feedback"]
        self.assertEqual(feedback["analysis"], details["analysis"])
        self.assertEqual(feedback["optionAnalysis"], details["option_analysis"])
        rid += "retry"
        start(rid, 3)
        self.call("answer", id=rid, choice="A", previous="")
        self.assertEqual(self.call("submit", id=rid)["states"], ["correct"])
        s = self.call("home")["subjects"][1]
        self.assertEqual((s["done"], s["right"]), (1, 1))

    def test_pack_analysis_update_preserves_progress_and_stars(self):
        path = "law-master/示例.json"
        self.write(path, [sample()])
        self.call("install", selection=self.selection())
        rid = "upgrade-pack-001"
        item = self.call("start", id=rid, subject=2, mode="system", count=1)["item"]
        self.assertNotIn("feedback", item)
        self.call("answer", id=rid, choice="A")
        self.call("star", id=rid, value=True)
        self.simulate_v3()
        self.db.executescript(
            "ALTER TABLE questions DROP COLUMN option_analysis; PRAGMA user_version=2;"
        )
        storage.initialize(self.db)
        for note in ("初版", "修订版"):
            row = sample() | {"analysis": note, "option_analysis": {"B": "乙不符"}}
            self.write(path, [row, row])
            self.assertEqual(
                self.call("install", selection=self.selection()),
                {"added": 0, "updated": 1, "skipped": 1},
            )
            item = self.call("open", id=rid)["item"]
            self.assertTrue(item["star"])
            self.assertEqual(item["feedback"]["analysis"], note)
            self.assertEqual(item["feedback"]["optionAnalysis"], {"B": "乙不符"})
            subject = self.call("home")["subjects"][1]
            self.assertEqual((subject["total"], subject["right"]), (1, 1))

    def test_replacement_retires_old_questions_but_preserves_runs(self):
        path = "law-exam/示例.json"
        old = [sample(text="旧题"), sample(2), sample(3)]
        self.write(path, old)
        self.write("law-master/示例.json", [sample()])
        self.call("install", selection=self.selection())
        rid = "retired-practice"
        exam = "retired-exam"
        self.call("start", id=rid, subject=2, mode="system", count=1, kind=1)
        self.call("answer", id=rid, choice="B")
        before = self.call("star", id=rid, value=True)
        self.call("start", id=exam, subject=2, mode="exam", count=1, minutes=1, kind=2)
        self.call("answer", id=exam, choice="AB", previous="")
        self.simulate_v3()
        storage.initialize(self.db)
        self.write(path, [sample(2) | {"answer": "CD"}, sample(text="新题")])
        selection = self.selection()
        self.assertEqual(
            self.call("install", selection=selection),
            {"added": 2, "retired": 3, "skipped": 1},
        )
        self.assertEqual(
            self.call("install", selection=selection), {"added": 0, "skipped": 3}
        )
        self.assertEqual(self.call("open", id=rid), before)
        self.assertEqual(self.call("submit", id=exam)["states"], ["correct"])
        _, subject, other = self.call("home")["subjects"]
        self.assertEqual(other["total"], 1)
        self.assertEqual([s["kind"] for s in subject["kinds"]], [1, 2])
        self.assertEqual(
            [subject[k] for k in ("total", "done", "right", "stars")], [2, 0, 0, 0]
        )
        for mode in ("stars", "wrong"):
            with self.assertRaises(Problem):
                self.call("start", id=rid + mode, subject=2, mode=mode, count=1)
        for mode in ("random", "focus", "system", "exam"):
            new = self.call(
                "start", id=rid + mode, subject=2, mode=mode, count=1, kind=1, minutes=1
            )
            self.assertEqual(new["item"]["text"], "新题")
        unused = self.db.execute(
            "SELECT 1 FROM questions WHERE subject=2 AND kind=3"
        ).fetchone()
        self.assertIsNone(unused)
        self.write(path, old)
        self.call("install", selection=self.selection())
        subject = self.call("home")["subjects"][1]
        self.assertEqual(
            (subject["total"], subject["done"], subject["stars"]), (3, 2, 1)
        )

    def test_failed_replacement_keeps_previous_packs(self):
        self.write("law-exam/示例.json", [sample(text="原题")])
        self.call("install", selection=self.selection())
        self.write("law-exam/示例.json", [sample(text="新题")])
        self.write("law-master/示例.json", [sample(0)])
        with self.assertRaises(Problem):
            self.call("install", selection=self.selection())
        item = self.call(
            "start", id="old-pack-active", subject=2, mode="system", count=1
        )
        self.assertEqual(item["item"]["text"], "原题")
        self.assertFalse(self.call("catalog")[0]["installed"])

    def test_feedback_omits_only_a_full_copy_of_the_option_notes(self):
        notes = {k: f"说明 {k}" for k in "ABCD"}
        suffix = "".join(f"\n\n{k}项：{v}" for k, v in notes.items())
        rows = [
            sample(text="完整重复")
            | {"analysis": "概要" + suffix, "option_analysis": notes},
            sample(text="另有补充")
            | {"analysis": "概要" + suffix + "。", "option_analysis": notes},
        ]
        self.write("law-master/示例.json", rows)
        self.call("install", selection=self.selection())
        rid = "analysis-display"
        self.call("start", id=rid, subject=2, mode="system", count=2)
        for pos, expected in enumerate(("概要", rows[1]["analysis"])):
            item = self.call("answer", id=rid, pos=pos, choice="A")["item"]
            feedback = item["feedback"]
            self.assertEqual(feedback["analysis"], expected)
            self.assertEqual(feedback["optionAnalysis"], notes)

    def test_upgrade_preserves_existing_runs(self):
        rid = "existing-0001"
        self.call("start", id=rid, subject=1, mode="system", count=1)
        self.call("answer", id=rid, choice="A")
        before = self.call("open", id=rid)
        self.simulate_v3()
        self.db.executescript(
            "ALTER TABLE questions DROP COLUMN option_analysis;"
            "DROP TABLE packs; DROP INDEX by_kind; PRAGMA user_version=1;"
        )
        storage.initialize(self.db)
        storage.initialize(self.db)
        self.assertEqual(self.call("open", id=rid), before)
        self.assertEqual(self.db.execute("PRAGMA user_version").fetchone()[0], 4)

    def test_large_pack_remains_separate_from_manual_import(self):
        rows = [sample(text=f"示例 {i}") for i in range(2001)]
        self.write("law-exam/示例.json", rows)
        self.assertRaises(Problem, bank.parse, json.dumps(rows), "json")
        self.assertEqual(
            self.call("install", selection=self.selection())["added"], 2001
        )
