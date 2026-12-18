import json
import os
import tempfile
import unittest
from contextlib import closing
from http.client import HTTPConnection
from pathlib import Path
from threading import Thread
from unittest.mock import patch

from backend import assistant, bank, server, storage, study
from backend.bank import Problem

RID = "run-example-001"


class StudyTest(unittest.TestCase):
    def setUp(self):
        self.db = storage.connect(":memory:")
        self.addCleanup(self.db.close)
        storage.initialize(self.db)

    def call(self, op, now=100, **data):
        return study.handle(self.db, op, {"id": RID, **data}, now=now)

    def start(self, mode="system", count=2, **data):
        return self.call("start", subject=1, mode=mode, count=count, minutes=1, **data)

    def test_hidden_feedback_and_grading(self):
        q = self.start()
        self.assertEqual(
            set(q["item"]), {"text", "topic", "options", "kind", "star", "choice"}
        )
        result = self.call("answer", choice="A", correct=True, is_correct=True)
        self.assertIn("feedback", result["item"])
        self.assertEqual(result["states"][0], "wrong")
        self.assertEqual(self.call("answer", choice="B")["states"], result["states"])
        self.call("answer", pos=1, choice="C")
        self.assertEqual(self.call("home")["subjects"][0]["done"], 2)

    def test_exam_resume_and_finish(self):
        initial = self.start("exam")
        self.assertEqual(self.start("exam")["item"]["text"], initial["item"]["text"])
        self.call("answer", previous="", choice="A")
        self.assertEqual(self.call("open")["states"], ["saved", "empty"])
        self.assertNotIn("feedback", self.call("open")["item"])
        self.assertEqual(self.call("home")["subjects"][0]["done"], 0)
        self.call("open", pos=1)
        self.assertEqual(self.call("open")["pos"], 1)
        self.assertRaises(Problem, self.call, "answer", pos=0, previous="", choice="C")
        done = self.call("submit", now=130)
        self.assertIn("feedback", done["item"])
        self.assertEqual(self.call("submit", now=140)["run"]["finished"], 130)
        self.assertEqual(
            self.call("answer", pos=0, now=150, choice="C")["item"]["choice"], "A"
        )
        self.assertEqual(self.call("home")["subjects"][0]["done"], 2)

    def test_expiry(self):
        self.start("exam")
        final = self.call("answer", now=160, previous="", choice="B")
        self.assertEqual(final["run"]["finished"], 160)
        self.assertEqual(final["states"], ["wrong", "wrong"])
        self.assertFalse(final["item"]["choice"])

    def test_validation_and_rollback(self):
        row = bank.sample()[0] | {"subject": "样例"}
        raw = json.dumps([row, row | {"answer": ""}])
        self.assertRaises(Problem, self.call, "import", format="json", raw=raw)
        self.assertEqual(len(self.call("home")["subjects"]), 1)
        valid = json.dumps([row])
        self.assertEqual(self.call("import", format="json", raw=valid)["added"], 1)
        self.assertEqual(self.call("import", format="json", raw=valid)["skipped"], 1)
        self.assertRaises(Problem, self.call, "import", format="csv", raw="bad")
        self.assertRaises(Problem, self.start, "exam", count=13)
        self.assertRaises(Problem, self.start, "wrong")
        self.assertRaises(Problem, self.start, "stars")

    def test_csv_and_multiselect(self):
        raw = (
            "subject,topic,type,text,A,B,C,answer\n"
            + "样例,集合,2,示例,甲,乙,丙,"
            + "".join(chr(n) for n in (65, 66))
        )
        self.call("import", format="csv", raw=raw)
        self.call("start", subject=2, mode="system", count=1)
        self.assertRaises(Problem, self.call, "answer", choice="Ａ")
        self.assertEqual(self.call("answer", choice="ＢＡ")["states"], ["correct"])
        self.assertRaises(Problem, bank.validate, bank.sample()[0] | {"type": 4})
        self.assertRaises(Problem, bank.validate, bank.sample()[0] | {"type": 0})

    def test_focus_and_favorites(self):
        v = self.start(count=1)
        self.call("star", value=True)
        self.call("star", value=True)
        self.call("answer", choice="A")
        for mode in ["stars", "focus", "wrong"]:
            self.assertEqual(
                self.start(mode, id=RID + mode)["item"]["text"], v["item"]["text"]
            )
        self.assertEqual(self.call("home")["subjects"][0]["stars"], 1)
        self.assertEqual(
            len(
                self.start(
                    "random", id=RID + "random", topic=v["item"]["topic"], count=10
                )["states"]
            ),
            4,
        )

    def test_assistant_opt_in(self):
        with patch.dict(
            os.environ,
            {"FLOWLAW_MODEL": "demo", "FLOWLAW_CHAT_URL": "http://example.org/chat"},
        ):
            self.assertIsNone(assistant.provider())
        with (
            patch.dict(
                os.environ,
                {
                    "FLOWLAW_MODEL": "demo",
                    "FLOWLAW_CHAT_URL": "https://example.org/chat",
                    "FLOWLAW_API_KEY": "",
                },
            ),
            patch("urllib.request.build_opener") as make,
        ):
            self.assertRaises(Problem, assistant.ask, self.start()["item"], "问题")
            make.assert_not_called()
            item = self.call("answer", choice="A")["item"]
            reply = make.return_value.open.return_value.__enter__.return_value
            reply.read.return_value = json.dumps(
                {"choices": [{"message": {"content": "示例回复"}}]}
            )
            self.assertEqual(assistant.ask(item, "问题")["text"], "示例回复")
            make.return_value.open.assert_called_once()

    def test_reopen(self):
        with tempfile.TemporaryDirectory() as root:
            db_path = Path(root) / "learning.db"
            with closing(storage.connect(db_path)) as first:
                storage.initialize(first)
                study.handle(
                    first,
                    "start",
                    {"id": RID, "mode": "system", "subject": 1, "count": 2},
                )
                study.handle(first, "open", {"id": RID, "pos": 1})
            with closing(storage.connect(db_path)) as second:
                storage.initialize(second)
                self.assertEqual(study.handle(second, "open", {"id": RID})["pos"], 1)


class LocalServerTest(unittest.TestCase):
    def test_single_origin(self):
        with (
            tempfile.TemporaryDirectory() as root,
            server.create(Path(root) / "test.db", 0) as app,
        ):
            thread = Thread(target=app.serve_forever, daemon=True)
            thread.start()
            try:

                def status(method, url, headers):
                    with closing(
                        HTTPConnection("127.0.0.1", app.server_port, timeout=3)
                    ) as conn:
                        payload = "{}" if method == "POST" else None
                        conn.request(method, url, body=payload, headers=headers)
                        with conn.getresponse() as response:
                            response.read()
                            return response.status

                required = {"X-FlowLaw": "1", "Content-Type": "application/json"}
                self.assertEqual(status("POST", "/api/home", {}), 403)
                self.assertEqual(
                    status(
                        "POST",
                        "/api/home",
                        required | {"Origin": "https://example.org"},
                    ),
                    403,
                )
                self.assertEqual(status("POST", "/api/home", required), 200)
                self.assertEqual(status("GET", "/.data/study.sqlite3", {}), 404)
                self.assertEqual(status("GET", "/backend/server.py", {}), 404)
                self.assertEqual(status("GET", "/datasets/law-exam/test.json", {}), 404)
                self.assertEqual(status("POST", "/api/install", {}), 403)
            finally:
                app.shutdown()
                thread.join(3)
