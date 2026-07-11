import re

from agents.visualizer.lint import lint_fragment
from agents.visualizer.types import PublishedVisualizer, VisualizerGeneration

FALLBACK_FRAGMENT = (
    '<div role="status" style="padding:2rem;text-align:center;color:var(--text-secondary)">'
    "This visual couldn't be generated. Try rephrasing your request.</div>"
)


def strip_fences(html: str) -> str:
    return re.sub(r"^\s*```(?:html)?\s*|\s*```\s*$", "", html.strip(), flags=re.I)


def publish_fragment(
    html: str,
    *,
    title: str,
    accessibility_summary: str,
    generation: VisualizerGeneration,
) -> PublishedVisualizer:
    fragment = strip_fences(html)
    issues = lint_fragment(fragment)
    if issues:
        generation.validation_status = "fallback"
        generation.failure_reason = "; ".join(issues)
        return PublishedVisualizer(
            html=FALLBACK_FRAGMENT,
            title=title,
            accessibility_summary=accessibility_summary,
            generation=generation,
        )
    generation.validation_status = "passed"
    return PublishedVisualizer(
        html=fragment,
        title=title,
        accessibility_summary=accessibility_summary,
        generation=generation,
    )
