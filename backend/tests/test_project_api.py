"""Regression: project GET must pass through every stored field (characters, synopsis...)."""
import unittest
from unittest.mock import patch

try:
    from fastapi.testclient import TestClient
    import main
except Exception:  # pragma: no cover - optional test deps
    TestClient = None

PROJECT = {
    "title": "The Art of Being Invisible",
    "synopsis": "Doris Payne lifts diamonds.",
    "characters": [{"name": "Doris Payne", "description": "Elegant jewel thief"}],
}


@unittest.skipIf(TestClient is None, "fastapi TestClient unavailable")
class ProjectRouteTest(unittest.TestCase):
    def setUp(self):
        main.app.dependency_overrides[main.get_current_user] = lambda: "user1"
        self.client = TestClient(main.app)

    def tearDown(self):
        main.app.dependency_overrides.clear()

    def test_get_project_returns_characters(self):
        async def fake_verify(*a, **k):
            return dict(PROJECT)

        with patch.object(main, "verify_project_ownership", fake_verify):
            r = self.client.get("/api/project/u/p")
        self.assertEqual(r.status_code, 200, r.text)
        body = r.json()
        self.assertEqual(body["characters"], PROJECT["characters"])
        self.assertEqual(body["synopsis"], PROJECT["synopsis"])
        self.assertEqual(body["id"], "p")
        self.assertEqual(body["name"], "The Art of Being Invisible")
