import sqlite3

from . import bank


def connect(path):
    db = sqlite3.connect(path, timeout=8)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    return db


def initialize(db):
    version = db.execute("PRAGMA user_version").fetchone()[0]
    if version == 4:
        return
    if version not in (0, 1, 2, 3):
        raise RuntimeError("数据文件版本不兼容")
    initial = (
        """
        CREATE TABLE subjects(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
        CREATE TABLE questions(
          id INTEGER PRIMARY KEY, subject INT NOT NULL REFERENCES subjects, topic TEXT NOT NULL,
          kind INT NOT NULL, body TEXT NOT NULL, options TEXT NOT NULL,
          solution TEXT NOT NULL, analysis TEXT NOT NULL, digest TEXT NOT NULL UNIQUE
        );
        CREATE INDEX by_subject ON questions(subject,topic);
        CREATE TABLE stars(question INTEGER PRIMARY KEY REFERENCES questions);
        CREATE TABLE runs(
          id TEXT PRIMARY KEY, subject INT NOT NULL REFERENCES subjects, mode TEXT NOT NULL,
          started INT NOT NULL, deadline INT, finished INT, position INT NOT NULL DEFAULT 0
        );
        CREATE TABLE slots(
          run TEXT NOT NULL REFERENCES runs, pos INT NOT NULL,
          question INT NOT NULL REFERENCES questions, choice TEXT NOT NULL DEFAULT '',
          correct INT, graded INT, PRIMARY KEY(run,pos), UNIQUE(run,question)
        );
        CREATE INDEX grades ON slots(question,graded);
    """
        if version == 0
        else ""
    )
    packs = (
        """
        CREATE TABLE packs(
          id TEXT PRIMARY KEY, track TEXT NOT NULL, version TEXT NOT NULL,
          subject INT NOT NULL UNIQUE REFERENCES subjects
        );
        """
        if version < 2
        else ""
    )
    explanations = (
        "ALTER TABLE questions ADD COLUMN option_analysis TEXT NOT NULL DEFAULT '{}';"
        if version < 3
        else ""
    )
    with db:
        db.executescript(
            "BEGIN IMMEDIATE;"
            + initial
            + packs
            + explanations
            + """
        ALTER TABLE questions ADD COLUMN active INTEGER NOT NULL DEFAULT 1;
        DROP INDEX IF EXISTS by_kind;
        CREATE INDEX by_kind ON questions(subject,topic,kind) WHERE active=1;
        CREATE VIEW active_questions AS SELECT * FROM questions WHERE active=1;
        PRAGMA user_version=4;
        """
        )
        if version == 0:
            bank.add(db, bank.sample())
