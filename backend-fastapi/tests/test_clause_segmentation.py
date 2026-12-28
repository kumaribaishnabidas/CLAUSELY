from app.contracts import _segment_paragraphs
from app.main import app


def test_paragraph_segmentation_preserves_source_and_utf16_offsets():
    source = "Title 😀\n\nFirst paragraph.\n\nSecond paragraph."
    clauses = _segment_paragraphs(source)

    assert [item["sequence"] for item in clauses] == [1, 2, 3]
    assert [item["text"] for item in clauses] == [
        "Title 😀", "First paragraph.", "Second paragraph."
    ]
    for item in clauses:
        start = item["start_offset"]
        end = item["end_offset"]
        encoded = source.encode("utf-16-le")
        extracted = encoded[start * 2:end * 2].decode("utf-16-le")
        assert extracted == item["text"]


def test_clause_routes_are_registered():
    schema = app.openapi()
    assert "/api/v1/contracts/{contract_id}/versions/{version_id}/clauses" in schema["paths"]
    assert "/api/v1/contracts/{contract_id}/versions/{version_id}/clauses/{clause_id}/review" in schema["paths"]
