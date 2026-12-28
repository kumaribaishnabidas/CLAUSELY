from app.main import app
from app.models import Base, ClauseAnalysisSuggestion


def test_clause_suggestion_routes_are_registered():
    schema = app.openapi()
    paths = schema["paths"]
    list_path = "/api/v1/contracts/{contract_id}/versions/{version_id}/suggestions"
    decision_path = (
        "/api/v1/contracts/{contract_id}/versions/{version_id}/suggestions/"
        "{suggestion_id}/decision"
    )

    assert "get" in paths[list_path]
    assert "patch" in paths[decision_path]
    decision_schema = paths[decision_path]["patch"]["requestBody"]["content"][
        "application/json"
    ]["schema"]
    assert decision_schema["$ref"].endswith("/ClauseSuggestionDecision")


def test_clause_suggestion_model_matches_prisma_table_contract():
    table = ClauseAnalysisSuggestion.__table__
    assert table.name == "ClauseAnalysisSuggestion"
    assert {
        "id", "contractVersionId", "sequence", "category", "matchedEvidence",
        "startOffset", "endOffset", "methodVersion", "status", "createdAt",
        "updatedAt",
    }.issubset(table.columns.keys())

    unique_constraints = [
        constraint for constraint in table.constraints
        if getattr(constraint, "columns", None) is not None and constraint.unique
    ]
    unique_columns = {
        tuple(column.name for column in constraint.columns)
        for constraint in unique_constraints
    }
    assert ("contractVersionId", "sequence", "category") in unique_columns
    assert "ClauseAnalysisSuggestion" in Base.metadata.tables
