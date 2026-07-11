import re
from urllib.parse import urlparse

ALLOWED_RESOURCE_HOSTS = {
    "cdnjs.cloudflare.com",
    "cdn.jsdelivr.net",
    "unpkg.com",
    "esm.sh",
    "fonts.googleapis.com",
    "fonts.gstatic.com",
}

_FORBIDDEN_PATTERNS = {
    "document wrapper": r"<!doctype|<\s*/?\s*(html|head|body)\b",
    "browser storage": r"\b(localStorage|sessionStorage|document\.cookie)\b",
    "dynamic code execution": r"\beval\s*\(|\bnew\s+Function\s*\(",
    "network access": r"\b(fetch|XMLHttpRequest|WebSocket)\b",
    "fixed positioning": r"position\s*:\s*fixed",
    "host bridge override": r"\b(window\.)?(storage|sendPrompt)\s*=",
}
_SCRIPT_SRC = re.compile(r"<script[^>]+\bsrc\s*=\s*[\"']([^\"']+)[\"']", re.I)


def lint_fragment(html: str) -> list[str]:
    issues = [
        f"Forbidden {description}."
        for description, pattern in _FORBIDDEN_PATTERNS.items()
        if re.search(pattern, html, re.I)
    ]
    for source in _SCRIPT_SRC.findall(html):
        parsed = urlparse(source)
        if parsed.scheme and parsed.hostname not in ALLOWED_RESOURCE_HOSTS:
            issues.append(f"Unapproved script origin: {source}")
    if html.lower().count("<script") != html.lower().count("</script>"):
        issues.append("Malformed script tags.")
    if html.lower().count("<style") != html.lower().count("</style>"):
        issues.append("Malformed style tags.")
    return issues
