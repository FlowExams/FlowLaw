"""Run with Python 3.11+ from any directory."""

import argparse
import os
import shutil
import subprocess
import tempfile
import webbrowser
from pathlib import Path

from backend.server import DIST, create


def main():
    parser = argparse.ArgumentParser(
        description="启动心流物语 · FlowLaw 本地学习服务。按 Ctrl+C 停止。",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""使用示例
  python start.py --open                启动并打开学习主页
  python start.py --port 8766 --open    默认端口被占用时改用 8766
  python start.py --temporary --open    临时试用，保留原有学习记录""",
    )
    parser.add_argument(
        "--port", type=int, default=8765, help="本地服务端口（默认 %(default)s）"
    )
    parser.add_argument(
        "--open", action="store_true", help="启动后在浏览器中打开学习主页"
    )
    parser.add_argument(
        "--temporary",
        action="store_true",
        help="使用独立的临时数据库，退出时清除本次数据",
    )
    args = parser.parse_args()
    if not (DIST / "index.html").is_file():
        npm = shutil.which("npm.cmd") or shutil.which("npm")
        if not npm:
            raise SystemExit("首次构建需要安装 Node.js 24 和 npm")
        for command in (
            ["ci", "--ignore-scripts", "--no-fund", "--no-audit"],
            ["run", "build"],
        ):
            subprocess.run(
                [npm, *command],
                cwd=DIST.parent,
                check=True,
                env={
                    k: v for k, v in os.environ.items() if not k.startswith("FLOWLAW_")
                },
            )
    temp = tempfile.TemporaryDirectory() if args.temporary else None
    folder = Path(temp.name) if temp else Path(__file__).resolve().parent / ".data"
    folder.mkdir(exist_ok=True)
    try:
        with create(folder / "study.sqlite3", args.port) as server:
            address = f"http://127.0.0.1:{server.server_port}"
            print(f"心流物语  {address}  ·  Ctrl+C 停止", flush=True)
            if args.open:
                webbrowser.open(address)
            server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        if temp:
            temp.cleanup()


if __name__ == "__main__":
    main()
