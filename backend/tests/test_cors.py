"""CORS: local dev servers on any port may call the API; other sites may not."""
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from backend.app.main import app  # noqa: E402

client = TestClient(app)


def _preflight(origin):
    return client.options(
        "/auth/login",
        headers={"Origin": origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type"},
    )


@pytest.mark.parametrize("origin", ["http://localhost:3000", "http://localhost:3001", "http://127.0.0.1:3005"])
def test_local_dev_origins_allowed(origin):
    r = _preflight(origin)
    assert r.status_code == 200
    assert r.headers.get("access-control-allow-origin") == origin


@pytest.mark.parametrize("origin", ["https://evil.example.com", "http://localhost.evil.com", "http://localhost:3000.evil.com"])
def test_other_origins_rejected(origin):
    r = _preflight(origin)
    assert "access-control-allow-origin" not in r.headers
