import uuid

from services.retrieval import _reciprocal_rank_fusion


def test_rrf_prefers_chunk_ranked_high_in_both_lists():
    a, b, c = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()

    # `a` is top of the vector list and absent from lexical; `b` is top of
    # the lexical list and absent from vector; `c` ranks second in both —
    # RRF should place `c` first since it's consistently strong everywhere.
    fused = _reciprocal_rank_fusion([a, c], [b, c], k=60)

    assert fused[0] == c


def test_rrf_returns_only_ids_that_appear_in_either_list():
    a, b = uuid.uuid4(), uuid.uuid4()
    fused = _reciprocal_rank_fusion([a], [b], k=60)
    assert set(fused) == {a, b}


def test_rrf_empty_lists_return_empty():
    assert _reciprocal_rank_fusion([], [], k=60) == []


def test_rrf_higher_rank_scores_higher():
    a, b = uuid.uuid4(), uuid.uuid4()
    # `a` ranked first, `b` ranked second, in the same single list.
    fused = _reciprocal_rank_fusion([a, b], [], k=60)
    assert fused == [a, b]
