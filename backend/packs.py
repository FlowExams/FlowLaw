"""Install local objective question files in the caller's SQLite transaction."""

import hashlib
import json
from functools import lru_cache
from pathlib import Path

from . import bank
from .bank import Problem

ROOT = Path(__file__).resolve().parents[1] / "datasets"
TRACKS = {"law-exam": "法考", "law-master": "法硕"}
MAX_BYTES = 32 * 1024 * 1024
MAX_ROWS = 20000
REQUIRED_FIELDS = {"type", "text", "options", "answer"}
OPTIONAL_FIELDS = {"analysis", "option_analysis"}


def files():
    if ROOT.resolve() != ROOT:
        return
    for folder, track in TRACKS.items():
        directory = ROOT / folder
        if directory.resolve() != directory:
            continue
        for path in sorted(directory.glob("*.json")):
            if (
                path.is_file()
                and path.resolve() == path
                and path.stem == path.stem.strip()
                and 1 <= len(path.stem) <= 34
            ):
                yield f"{folder}/{path.stem}", track, path


def read(path):
    try:
        if path.resolve() != path or not path.is_relative_to(ROOT):
            raise Problem("无效的题库路径")
        with path.open("rb") as source:
            raw = source.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            raise Problem("科目文件超过 32 MiB")
        rows = json.loads(raw.decode("utf-8-sig"))
    except (OSError, ValueError, RecursionError) as exc:
        raise Problem("无法读取科目文件，请检查 UTF-8 JSON 格式") from exc
    if not isinstance(rows, list) or not 1 <= len(rows) <= MAX_ROWS:
        raise Problem("单个科目文件应包含 1 至 20,000 条记录")
    return hashlib.sha256(raw).hexdigest(), rows


@lru_cache(maxsize=128)
def metadata(path, size, modified):
    # Cache only the summary. Recheck the exact file bytes at installation.
    version, rows = read(path)
    return version, len(rows)


def catalog(db):
    versions = dict(db.execute("SELECT id,version FROM packs"))
    result = []
    for key, track, path in files():
        item = {"id": key, "track": track, "name": path.stem}
        try:
            stat = path.stat()
            version, count = metadata(path, stat.st_size, stat.st_mtime_ns)
            item.update(
                version=version, count=count, installed=versions.get(key) == version
            )
        except (Problem, OSError):
            item.update(error="请检查科目文件格式和大小")
        result.append(item)
    return result


def adapt(rows, name):
    for index, row in enumerate(rows, 1):
        if (
            not isinstance(row, dict)
            or row.keys() - OPTIONAL_FIELDS != REQUIRED_FIELDS
            or type(row["type"]) is not int
            or row["type"] not in (1, 2, 3)
            or not isinstance(row["options"], dict)
            or set(row["options"]) != set("ABCD")
        ):
            raise Problem(f"第 {index} 条记录的字段或题型有误")
        if not all(isinstance(x, str) and x.strip() for x in row["options"].values()):
            raise Problem(f"第 {index} 条记录存在空选项")
        yield dict(
            subject=name,
            type=row["type"],
            text=row["text"],
            answer=row["answer"],
            analysis=row.get("analysis", ""),
            option_analysis=row.get("option_analysis", {}),
            **row["options"],
        )


def install(db, selection):
    if not isinstance(selection, dict) or not 1 <= len(selection) <= 64:
        raise Problem("请选择要安装的科目")
    available = {key: (track, path) for key, track, path in files()}
    if selection.keys() - available.keys():
        raise Problem("找不到科目文件，请刷新后重试")
    added = skipped = updated = retired = 0
    for key, requested in selection.items():
        track, path = available[key]
        name = f"{track} · {path.stem}"
        try:
            version, rows = read(path)
            if version != requested:
                raise Problem("文件已变化，请刷新后重试")
            existing = db.execute(
                "SELECT version FROM packs WHERE id=?", (key,)
            ).fetchone()
            if existing and existing[0] == version:
                skipped += len(rows)
                continue
            if (
                not existing
                and db.execute(
                    "SELECT 1 FROM subjects WHERE name=?", (name,)
                ).fetchone()
            ):
                raise Problem("与已有科目重名，请先调整文件名")
            result = bank.add(db, adapt(rows, name), packaged=True)
            db.execute(
                """
                INSERT INTO packs(id,track,version,subject)
                SELECT ?,?,?,id FROM subjects WHERE name=?
                ON CONFLICT(id) DO UPDATE SET version=excluded.version
            """,
                (key, track, version, name),
            )
            added += result["added"]
            updated += result.get("updated", 0)
            retired += result.get("retired", 0)
            skipped += result["skipped"]
        except Problem as exc:
            raise Problem(f"{name}：{exc}") from exc
    result = {"added": added, "skipped": skipped}
    if updated:
        result["updated"] = updated
    if retired:
        result["retired"] = retired
    return result
