import json

from schemas.agent import AgentStreamEvent


def format_sse(event: AgentStreamEvent) -> str:
    payload = json.dumps(event.data, separators=(",", ":"))
    return f"event: {event.event}\ndata: {payload}\n\n"
