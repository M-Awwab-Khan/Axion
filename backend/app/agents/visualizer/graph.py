import os
import time
import uuid
from collections.abc import Iterator
from pathlib import Path

from agents.canvas.json_output import parse_json_object, response_text
from agents.canvas.placement import block_position
from agents.visualizer.examples import load_reviewed_examples
from agents.visualizer.lint import lint_fragment
from agents.visualizer.llm import classifier_model, generator_model
from agents.visualizer.publisher import publish_fragment
from agents.visualizer.types import VisualizerClassification, VisualizerGeneration
from langchain_core.messages import HumanMessage, SystemMessage
from schemas.agent import AgentPromptRequest, AgentStreamEvent
from schemas.block import VisualizerBlockContent

PROMPTS_DIR = Path(__file__).parent / "prompts"
VISUALIZER_WIDTH = 680.0
VISUALIZER_HEIGHT = 460.0


def _prompt(name: str) -> str:
    return (PROMPTS_DIR / name).read_text(encoding="utf-8")


def _model_name(variable: str) -> str:
    return os.getenv(variable) or os.getenv("LLM_MODEL", "anthropic/claude-opus-4-8")


def classify(body: AgentPromptRequest) -> VisualizerClassification:
    selected = []
    if body.resolved_context:
        selected = [artifact.model_dump(mode="json", exclude_none=True) for artifact in body.resolved_context.artifacts]
    response = classifier_model().invoke(
        [
            SystemMessage(content=_prompt("classifier.md")),
            HumanMessage(content=f"Request: {body.message}\nSelected artifact context: {selected}"),
        ]
    )
    text = response_text(response.content)
    try:
        return VisualizerClassification.model_validate_json(text)
    except Exception:
        return VisualizerClassification.model_validate(parse_json_object(text))


def assemble_context(classification: VisualizerClassification) -> str:
    parts = [_prompt("design-system-spec.md"), _prompt(f"category/{classification.category}.md")]
    if classification.needs_math_engine:
        parts.append(_prompt("math-engine-appendix.md"))
    if classification.needs_persistent_state:
        parts.append(_prompt("storage-api-appendix.md"))
    examples = load_reviewed_examples(classification.category)
    parts.extend(f"Reviewed example: {example.title}\n{example.fragment}" for example in examples)
    while len("\n\n".join(parts)) > 24000 and examples:
        examples.pop()
        parts = parts[
            : 2 + int(classification.needs_math_engine) + int(classification.needs_persistent_state)
        ]
        parts.extend(
            f"Reviewed example: {example.title}\n{example.fragment}" for example in examples
        )
    return "\n\n".join(parts)


class VisualizerAgent:
    def stream(self, body: AgentPromptRequest, offset: int = 0) -> Iterator[AgentStreamEvent]:
        if os.getenv("VISUALIZER_ENABLED", "false").lower() != "true":
            yield AgentStreamEvent(
                event="action",
                data={"action": "message", "text": "Interactive visualizers are not enabled yet."},
            )
            return
        started = time.monotonic()
        try:
            yield AgentStreamEvent(event="status", data={"text": "Classifying visualization"})
            classification = classify(body)
            category_flag = f"VISUALIZER_{classification.category.upper()}_ENABLED"
            enabled_by_default = classification.category in {"chart", "interactive_sim"}
            if os.getenv(category_flag, str(enabled_by_default)).lower() != "true":
                yield AgentStreamEvent(
                    event="action",
                    data={
                        "action": "message",
                        "text": f"{classification.category} widgets are not enabled yet.",
                    },
                )
                return
            context = assemble_context(classification)
            yield AgentStreamEvent(event="status", data={"text": "Generating interactive widget"})
            response = generator_model().invoke(
                [
                    SystemMessage(
                        content=(
                            f"{context}\n\nGenerate one self-contained HTML fragment only. "
                            "Do not use document wrapper tags, prose, markdown fences, fetch, "
                            "storage APIs, "
                            "cookies, eval, new Function, or postMessage."
                        )
                    ),
                    HumanMessage(
                        content=(
                            f"Request: {body.message}\nCategory: {classification.category}\n"
                            f"Entities: {', '.join(classification.entities)}\n"
                            f"Selected reference context: {[artifact.model_dump(mode='json', exclude_none=True) for artifact in body.resolved_context.artifacts] if body.resolved_context else []}"
                        )
                    ),
                ]
            )
            raw_html = response_text(response.content)
            yield AgentStreamEvent(
                event="status", data={"text": "Checking desktop and mobile layouts"}
            )
            generation = VisualizerGeneration(
                classifier_model=_model_name("VISUALIZER_CLASSIFIER_MODEL"),
                generator_model=_model_name("VISUALIZER_GENERATOR_MODEL"),
                validation_status="fallback",
                latency_ms=round((time.monotonic() - started) * 1000),
            )
            title = body.message.strip()[:80] or "Interactive visualizer"
            published = publish_fragment(
                raw_html,
                title=title,
                accessibility_summary=f"Interactive {classification.category} for {title}.",
                generation=generation,
            )
            if lint_fragment(published.html):
                raise ValueError("Published visualizer failed deterministic lint")
            content = VisualizerBlockContent(
                type="visualizer",
                widget_id=uuid.uuid4(),
                html=published.html,
                category=classification.category,
                title=published.title,
                accessibility_summary=published.accessibility_summary,
                generation=published.generation,
            )
            yield AgentStreamEvent(
                event="block",
                data={
                    "type": "visualizer",
                    "source": "ai_generated",
                    "content": content.model_dump(mode="json"),
                    "position": block_position(
                        body.viewport, offset, VISUALIZER_WIDTH, VISUALIZER_HEIGHT
                    ),
                    "size": {"width": VISUALIZER_WIDTH, "height": VISUALIZER_HEIGHT},
                },
            )
            yield AgentStreamEvent(
                event="action",
                data={
                    "action": "message",
                    "text": f"Created a {classification.category} visualizer.",
                },
            )
        except Exception as exc:
            yield AgentStreamEvent(
                event="error", data={"message": f"Visualizer generation failed: {exc}"}
            )
