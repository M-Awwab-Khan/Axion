import hashlib
import json
from functools import lru_cache
from pathlib import Path

from agents.visualizer.types import ReviewedExample, VisualizerCategory

EXAMPLES_DIR = Path(__file__).parent / "examples"
MANIFEST_PATH = EXAMPLES_DIR / "manifest.json"


def _resolve(relative_path: str) -> Path:
    candidate = (EXAMPLES_DIR / relative_path).resolve()
    if EXAMPLES_DIR.resolve() not in candidate.parents:
        raise ValueError("Example manifest path escapes the examples directory")
    return candidate


@lru_cache(maxsize=1)
def _manifest() -> list[dict]:
    with MANIFEST_PATH.open(encoding="utf-8") as file:
        payload = json.load(file)
    examples = payload.get("examples")
    if not isinstance(examples, list):
        raise ValueError("Visualizer example manifest has no examples list")
    return examples


def load_reviewed_examples(category: VisualizerCategory, limit: int = 2) -> list[ReviewedExample]:
    results: list[ReviewedExample] = []
    for entry in _manifest():
        if entry.get("category") != category or entry.get("approved") is not True:
            continue
        source = _resolve(str(entry["source_path"]))
        fragment = _resolve(str(entry["fragment_path"]))
        if not source.is_file() or not fragment.is_file():
            continue
        if hashlib.sha256(source.read_bytes()).hexdigest() != entry.get("sha256"):
            continue
        results.append(
            ReviewedExample(
                id=str(entry["id"]),
                category=category,
                title=str(entry["title"]),
                fragment=fragment.read_text(encoding="utf-8"),
            )
        )
        if len(results) == limit:
            break
    return results
