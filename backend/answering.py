import re
import unicodedata
from typing import Any

_OPTION_LETTER_PATTERN = re.compile(r"[A-D]")


def normalize_choice_answer(value: Any, *, multiple: bool) -> str:
    normalized = unicodedata.normalize("NFKC", str(value or "")).upper()
    letters = _OPTION_LETTER_PATTERN.findall(normalized)
    if multiple:
        return "".join(sorted(set(letters)))
    return letters[0] if letters else ""
