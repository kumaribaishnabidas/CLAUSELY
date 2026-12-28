import os

os.environ.setdefault("JWT_ACCESS_SECRET", "test-access-secret-with-at-least-32-bytes")
os.environ.setdefault("JWT_REFRESH_SECRET", "test-refresh-secret-with-at-least-32-bytes")

from fastapi.testclient import TestClient
import pytest
from pydantic import ValidationError

from app.main import app
from app.contracts import ContractWrite

client = TestClient(app)

def test_contract_list_requires_authentication():
    assert client.get("/api/v1/contracts").status_code == 401

def test_contract_create_requires_authentication():
    assert client.post("/api/v1/contracts", json={"title": "Master Services Agreement"}).status_code == 401

def test_contract_update_requires_authentication():
    assert client.patch("/api/v1/contracts/contract-1", json={"title": "Updated Agreement"}).status_code == 401

def test_contract_archive_requires_authentication():
    assert client.post("/api/v1/contracts/contract-1/archive").status_code == 401

def test_contract_audit_log_requires_authentication():
    assert client.get("/api/v1/contracts/audit-logs").status_code == 401

def test_contract_write_accepts_camel_case_fields():
    payload = ContractWrite.model_validate({"title": "Master Services Agreement", "expiryDate": "2027-12-31", "renewalDate": "2027-10-01", "noticePeriodDays": 60})
    assert payload.expiry_date.isoformat() == "2027-12-31"
    assert payload.notice_period_days == 60

def test_contract_write_rejects_out_of_range_notice_period():
    with pytest.raises(ValidationError):
        ContractWrite.model_validate({"title": "Agreement", "noticePeriodDays": 3651})

def test_contract_write_rejects_blank_title():
    with pytest.raises(ValidationError):
        ContractWrite.model_validate({"title": "  "})

def test_contract_lifecycle_routes_are_registered():
    paths = app.openapi()["paths"]
    assert "post" in paths["/api/v1/contracts"]
    assert "patch" in paths["/api/v1/contracts/{contract_id}"]
    assert "post" in paths["/api/v1/contracts/{contract_id}/archive"]
    assert "get" in paths["/api/v1/contracts/audit-logs"]


def test_contract_version_routes_are_registered():
    paths = app.openapi()["paths"]
    assert "get" in paths["/api/v1/contracts/{contract_id}/versions"]
    assert "get" in paths["/api/v1/contracts/{contract_id}/versions/{version_id}/text"]


def test_contract_version_reads_require_authentication():
    assert client.get("/api/v1/contracts/contract-1/versions").status_code == 401
    assert client.get("/api/v1/contracts/contract-1/versions/version-1/text").status_code == 401


def test_contract_version_pagination_limits_are_documented():
    paths = app.openapi()["paths"]
    text_parameters = paths["/api/v1/contracts/{contract_id}/versions/{version_id}/text"]["get"]["parameters"]
    limit = next(item for item in text_parameters if item["name"] == "limit")
    assert limit["schema"]["maximum"] == 20000
    version_parameters = paths["/api/v1/contracts/{contract_id}/versions"]["get"]["parameters"]
    version_limit = next(item for item in version_parameters if item["name"] == "limit")
    assert version_limit["schema"]["maximum"] == 100
