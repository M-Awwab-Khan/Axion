# ---------- Base Image ----------
FROM python:3.12-slim AS base

ENV DEBIAN_FRONTEND=noninteractive
ENV PATH="/root/.local/bin:$PATH"

RUN apt-get update && apt-get install -y --no-install-recommends \
    postgresql-client \
    build-essential \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

WORKDIR /tmp

COPY pyproject.toml uv.lock ./

# Create the venv at /opt/venv so it's independent of WORKDIR.
# --frozen             : use uv.lock as-is, never update
# --no-dev             : skip dev dependencies
# --no-install-project : skip the app itself (code is bind-mounted at runtime)
ENV UV_PROJECT_ENVIRONMENT=/opt/venv
RUN uv sync --frozen --no-dev --no-install-project

ENV PATH="/opt/venv/bin:$PATH"

WORKDIR /app

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
