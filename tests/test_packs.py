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
    def test_bundled_questions_include_all_explanations(self):
        for key, _, path in packs.files():
            with self.subTest(pack=key):
                _, rows = packs.read(path)
                for index, row in enumerate(rows, 1):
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

    def test_upgrade_preserves_existing_runs(self):
        rid = "existing-0001"
        self.call("start", id=rid, subject=1, mode="system", count=1)
        self.call("answer", id=rid, choice="A")
        before = self.call("open", id=rid)
        self.db.executescript(
            "ALTER TABLE questions DROP COLUMN option_analysis;"
            "DROP TABLE packs; DROP INDEX by_kind; PRAGMA user_version=1;"
        )
        storage.initialize(self.db)
        storage.initialize(self.db)
        self.assertEqual(self.call("open", id=rid), before)
        self.assertEqual(self.db.execute("PRAGMA user_version").fetchone()[0], 3)

    def test_large_pack_remains_separate_from_manual_import(self):
        rows = [sample(text=f"示例 {i}") for i in range(2001)]
        self.write("law-exam/示例.json", rows)
        self.assertRaises(Problem, bank.parse, json.dumps(rows), "json")
        self.assertEqual(
            self.call("install", selection=self.selection())["added"], 2001
        )
