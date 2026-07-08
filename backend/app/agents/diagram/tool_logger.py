import json
import os
from typing import Any

from core.logger import logger

RESET = "\033[0m"
BOLD = "\033[1m"
DIM = "\033[2m"
CYAN = "\033[36m"
GREEN = "\033[32m"
YELLOW = "\033[33m"
MAGENTA = "\033[35m"
RED = "\033[31m"

DEFAULT_TRUNCATE = 4000


class AgentToolLogger:
    def __init__(self, *, enabled: bool, colors: bool, truncate: int = DEFAULT_TRUNCATE) -> None:
        self.enabled = enabled
        self.colors = colors
        self.truncate = truncate

    @classmethod
    def from_env(cls) -> "AgentToolLogger":
        enabled = os.getenv("AGENT_TOOL_LOGS", "false").lower() in {"1", "true", "yes", "on"}
        colors = os.getenv("AGENT_TOOL_LOG_COLORS", "true").lower() not in {
            "0",
            "false",
            "no",
            "off",
        }
        return cls(enabled=enabled, colors=colors and "NO_COLOR" not in os.environ)

    def tool_call(self, *, source: str, name: str | None, args: dict[str, Any]) -> None:
        if not self.enabled:
            return
        logger.info(
            "%s %s %s\n%s",
            self._paint(BOLD + CYAN, "── agent tool call ──"),
            self._paint(MAGENTA, source),
            self._paint(YELLOW, name or "<missing-name>"),
            self._paint(DIM, self._json(args)),
        )

    def expanded_actions(self, *, name: str | None, actions: list[dict[str, Any]]) -> None:
        if not self.enabled:
            return
        logger.info(
            "%s %s %s\n%s",
            self._paint(BOLD + GREEN, "── expanded actions ──"),
            self._paint(YELLOW, name or "<missing-name>"),
            self._paint(GREEN, f"{len(actions)} action(s)"),
            self._paint(DIM, self._json(actions)),
        )

    def dropped_action(self, *, reason: str, action: dict[str, Any]) -> None:
        if not self.enabled:
            return
        logger.info(
            "%s %s\n%s",
            self._paint(BOLD + RED, "── dropped agent action ──"),
            self._paint(YELLOW, reason),
            self._paint(DIM, self._json(action)),
        )

    def accepted_action(self, *, action: dict[str, Any]) -> None:
        if not self.enabled:
            return
        logger.info(
            "%s\n%s",
            self._paint(BOLD + GREEN, "── accepted agent action ──"),
            self._paint(DIM, self._json(action)),
        )

    def stopped_stream(self, *, reason: str, dropped_count: int) -> None:
        if not self.enabled:
            return
        logger.info(
            "%s %s",
            self._paint(BOLD + RED, "── stopped agent stream ──"),
            self._paint(YELLOW, f"{reason}; dropped_count={dropped_count}"),
        )

    def _json(self, value: Any) -> str:
        text = json.dumps(value, indent=2, ensure_ascii=False, default=str)
        if len(text) <= self.truncate:
            return text
        return f"{text[: self.truncate]}... <truncated {len(text) - self.truncate} chars>"

    def _paint(self, color: str, text: str) -> str:
        if not self.colors:
            return text
        return f"{color}{text}{RESET}"


agent_tool_logger = AgentToolLogger.from_env()
