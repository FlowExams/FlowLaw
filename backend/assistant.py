"""Optional, user-initiated questions for a Chat Completions endpoint."""

import json
import os
import urllib.request
from urllib.parse import urlsplit

from .bank import Problem


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def provider():
    url = os.getenv("FLOWLAW_CHAT_URL", "")
    model = os.getenv("FLOWLAW_MODEL", "")
    if not (url and model):
        return None
    try:
        parsed = urlsplit(url)
        if (
            not parsed.hostname
            or parsed.username
            or parsed.password
            or parsed.query
            or parsed.fragment
            or (
                parsed.scheme != "https"
                and not (
                    parsed.scheme == "http"
                    and parsed.hostname in ("localhost", "127.0.0.1", "::1")
                )
            )
        ):
            return None
        return parsed.hostname
    except ValueError:
        return None


def ask(item, question):
    if not provider() or not item.get("feedback"):
        raise Problem("请先配置模型并完成作答")
    if not isinstance(question, str) or not 1 <= len(question.strip()) <= 800:
        raise Problem("请输入 1 至 800 字的问题")
    context = {k: item[k] for k in ("text", "options", "choice", "feedback")}
    body = json.dumps(
        {
            "model": os.environ["FLOWLAW_MODEL"],
            "messages": [
                {
                    "role": "user",
                    "content": json.dumps(context, ensure_ascii=False)
                    + "\n"
                    + question,
                }
            ],
        }
    ).encode()
    headers = {"Content-Type": "application/json"}
    key = os.getenv("FLOWLAW_API_KEY")
    if key:
        headers["Authorization"] = f"Bearer {key}"
    try:
        req = urllib.request.Request(os.environ["FLOWLAW_CHAT_URL"], body, headers)
        opener = urllib.request.build_opener(NoRedirect)
        with opener.open(req, timeout=30) as response:
            answer = json.loads(response.read(256_000))["choices"][0]["message"][
                "content"
            ]
        if not isinstance(answer, str) or not answer.strip():
            raise ValueError()
        return {"text": answer[:12000]}
    except (OSError, ValueError, TypeError, KeyError, IndexError) as exc:
        raise Problem("未取得回复，请检查模型配置或稍后重试") from exc
