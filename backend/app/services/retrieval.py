import uuid
from dataclasses import dataclass, field
from typing import Literal

import sqlalchemy as sa
from core.embeddings import embed_query
from core.logger import logger
from models.document_asset import DocumentAsset
from models.document_chunk import DocumentChunk
from models.document_summary import DocumentSummary
from schemas.agent import Citation
from sqlalchemy.orm import Session

TARGETED_CANDIDATE_LIMIT = 20
TARGETED_TOP_K = 6
# Standard Reciprocal Rank Fusion constant (Cormack et al.) — dampens the
# influence of any single rank so a top-1 hit in one list doesn't dominate
# a near-miss in the other.
RRF_K = 60


@dataclass
class RetrievedChunk:
    document_id: uuid.UUID
    filename: str
    content: str
    heading_path: str | None
    page_start: int | None
    page_end: int | None


@dataclass
class RetrievalResult:
    mode: Literal["none", "whole_document", "targeted"]
    context_text: str = ""
    citations: list[Citation] = field(default_factory=list)
    # Filenames of attached documents that aren't ready yet (still
    # processing) — surfaced so the chat agent can say so plainly instead
    # of silently answering as if they didn't exist.
    unready_documents: list[str] = field(default_factory=list)


class RetrievalService:
    """Read-only access to document_chunks / document_summaries for
    retrieval-augmented chat. Never writes either table — both are fully
    owned by the document-worker service (see
    docs/document-worker-service-spec.md Section 3)."""

    def __init__(self, db: Session):
        self.db = db

    def whole_document(self, document_ids: list[uuid.UUID]) -> RetrievalResult:
        logger.info(
            "── retrieval:whole_document ── requested %d document(s): %s",
            len(document_ids),
            [str(i) for i in document_ids],
        )
        assets = (
            self.db.query(DocumentAsset).filter(DocumentAsset.id.in_(document_ids)).all()
        )
        ready_ids = [a.id for a in assets if a.status == "ready"]
        unready = [a.filename for a in assets if a.status != "ready"]
        logger.info(
            "── retrieval:whole_document ── %d/%d ready, unready=%s",
            len(ready_ids),
            len(assets),
            unready,
        )

        if not ready_ids:
            logger.info("── retrieval:whole_document ── no ready documents, returning empty result")
            return RetrievalResult(mode="whole_document", unready_documents=unready)

        summaries = (
            self.db.query(DocumentSummary)
            .filter(
                DocumentSummary.document_asset_id.in_(ready_ids),
                DocumentSummary.level == "document",
                DocumentSummary.scope_ref == "root",
            )
            .all()
        )
        logger.info(
            "── retrieval:whole_document ── found %d document summary row(s) for %d ready doc(s)",
            len(summaries),
            len(ready_ids),
        )
        assets_by_id = {a.id: a for a in assets}
        parts = []
        citations = []
        for summary in summaries:
            asset = assets_by_id.get(summary.document_asset_id)
            filename = asset.filename if asset else "document"
            parts.append(f"[{filename} — summary]\n{summary.summary_text}")
            citations.append(
                Citation(document_id=str(summary.document_asset_id), filename=filename)
            )

        logger.info(
            "── retrieval:whole_document ── returning %d citation(s), context_chars=%d",
            len(citations),
            sum(len(p) for p in parts),
        )
        return RetrievalResult(
            mode="whole_document",
            context_text="\n\n".join(parts),
            citations=citations,
            unready_documents=unready,
        )

    def targeted(
        self, document_ids: list[uuid.UUID], query_text: str, top_k: int = TARGETED_TOP_K
    ) -> RetrievalResult:
        logger.info(
            "── retrieval:targeted ── requested %d document(s): %s, query_chars=%d",
            len(document_ids),
            [str(i) for i in document_ids],
            len(query_text),
        )
        assets = (
            self.db.query(DocumentAsset).filter(DocumentAsset.id.in_(document_ids)).all()
        )
        ready_statuses = ("embedding", "summarizing", "ready")
        unready = [a.filename for a in assets if a.status not in ready_statuses]
        assets_by_id = {a.id: a for a in assets}
        logger.info(
            "── retrieval:targeted ── %d/%d document(s) have embeddable chunks, unready=%s",
            len(assets) - len(unready),
            len(assets),
            unready,
        )

        query_vector = embed_query(query_text)
        logger.info("── retrieval:targeted ── embedded query, dim=%d", len(query_vector))

        vector_rows = (
            self.db.query(DocumentChunk)
            .filter(
                DocumentChunk.document_asset_id.in_(document_ids),
                DocumentChunk.embedding.isnot(None),
            )
            .order_by(DocumentChunk.embedding.cosine_distance(query_vector))
            .limit(TARGETED_CANDIDATE_LIMIT)
            .all()
        )
        logger.info(
            "── retrieval:targeted ── vector search returned %d candidate chunk(s) (limit=%d)",
            len(vector_rows),
            TARGETED_CANDIDATE_LIMIT,
        )

        tsquery = sa.func.plainto_tsquery("english", query_text)
        tsvector = sa.func.to_tsvector("english", DocumentChunk.content)
        lexical_rows = (
            self.db.query(DocumentChunk)
            .filter(
                DocumentChunk.document_asset_id.in_(document_ids),
                tsvector.op("@@")(tsquery),
            )
            .order_by(sa.func.ts_rank_cd(tsvector, tsquery).desc())
            .limit(TARGETED_CANDIDATE_LIMIT)
            .all()
        )
        logger.info(
            "── retrieval:targeted ── lexical search returned %d candidate chunk(s) (limit=%d)",
            len(lexical_rows),
            TARGETED_CANDIDATE_LIMIT,
        )

        fused_ids = _reciprocal_rank_fusion(
            [row.id for row in vector_rows], [row.id for row in lexical_rows], k=RRF_K
        )
        by_id = {row.id: row for row in vector_rows}
        by_id.update({row.id: row for row in lexical_rows})
        logger.info(
            "── retrieval:targeted ── RRF fused %d unique candidate(s), taking top_k=%d",
            len(fused_ids),
            top_k,
        )

        chunks: list[RetrievedChunk] = []
        for chunk_id in fused_ids[:top_k]:
            chunk = by_id[chunk_id]
            asset = assets_by_id.get(chunk.document_asset_id)
            chunks.append(
                RetrievedChunk(
                    document_id=chunk.document_asset_id,
                    filename=asset.filename if asset else "document",
                    content=chunk.content,
                    heading_path=chunk.heading_path,
                    page_start=chunk.page_start,
                    page_end=chunk.page_end,
                )
            )
        logger.info(
            "── retrieval:targeted ── selected chunks: %s",
            [
                f"{c.filename}#{c.heading_path or c.page_start or '?'}"
                for c in chunks
            ],
        )

        if not chunks:
            logger.info("── retrieval:targeted ── no chunks matched, returning empty result")
            return RetrievalResult(mode="targeted", unready_documents=unready)

        context_text = "\n\n".join(
            f"[{c.filename} — {_location_label(c)}]\n{c.content}" for c in chunks
        )
        citations = [
            Citation(
                document_id=str(c.document_id),
                filename=c.filename,
                page_start=c.page_start,
                page_end=c.page_end,
                heading_path=c.heading_path,
            )
            for c in chunks
        ]
        logger.info(
            "── retrieval:targeted ── returning %d citation(s), context_chars=%d",
            len(citations),
            len(context_text),
        )
        return RetrievalResult(
            mode="targeted",
            context_text=context_text,
            citations=citations,
            unready_documents=unready,
        )


def _location_label(chunk: RetrievedChunk) -> str:
    if chunk.heading_path:
        return chunk.heading_path
    if chunk.page_start is not None:
        if chunk.page_end and chunk.page_end != chunk.page_start:
            return f"p.{chunk.page_start}-{chunk.page_end}"
        return f"p.{chunk.page_start}"
    return "excerpt"


def _reciprocal_rank_fusion(
    vector_ids: list[uuid.UUID], lexical_ids: list[uuid.UUID], *, k: int
) -> list[uuid.UUID]:
    scores: dict[uuid.UUID, float] = {}
    for rank, chunk_id in enumerate(vector_ids):
        scores[chunk_id] = scores.get(chunk_id, 0.0) + 1.0 / (k + rank + 1)
    for rank, chunk_id in enumerate(lexical_ids):
        scores[chunk_id] = scores.get(chunk_id, 0.0) + 1.0 / (k + rank + 1)
    return sorted(scores, key=lambda cid: scores[cid], reverse=True)
