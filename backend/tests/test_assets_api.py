"""Regression check for /api/assets/* wiring (asset_studio signatures drifted once)."""
import asyncio
import unittest
from types import SimpleNamespace
from unittest.mock import patch

try:
    from fastapi.testclient import TestClient
    import main
except Exception as e:  # pragma: no cover - optional test deps
    TestClient = None
    IMPORT_ERR = e


PROJECT = {
    "title": "The Art of Being Invisible",
    "logline": "A con woman's masterclass.",
    "synopsis": "Doris Payne lifts diamonds.",
    "genre": "Dramedy",
    "vibe": "Gritty",
    "characters": [{"name": "Doris Payne", "description": "Elegant jewel thief"}],
}


class _Doc:
    exists = True

    def to_dict(self):
        return PROJECT


class _Ref:
    updated = {}

    def collection(self, *_):
        return _Col()

    def get(self):
        return _Doc()

    def update(self, data):
        _Ref.updated = data


class _Col:
    def document(self, *_):
        return _Ref()


class _Db:
    def collection(self, *_):
        return _Col()


class _FakeAssets:
    def __init__(self, poster="B64POSTER", variants=None):
        self.poster = poster
        self.variants = ["V1", "V2"] if variants is None else variants
        self.calls = []
        self.teaser = "https://storage/teaser.mp4"

    def generate_poster(self, title, tagline, genre, style="Cinematic", characters=None):
        self.calls.append(("poster", title, genre))
        return self.poster

    def generate_character_anchor(self, description, style=None):
        self.calls.append(("character", description))
        return self.variants

    def generate_teaser(self, prompt, genre="indie"):
        self.calls.append(("teaser", prompt))
        return self.teaser

    def generate_character_concepts(self, description, visual_style="cinematic"):
        return self.generate_character_anchor(description, visual_style)


def _fake_services(assets):
    return SimpleNamespace(
        user_service=SimpleNamespace(deduct_credits=_async(lambda *a: None)),
        logic_engine=SimpleNamespace(generate_one_liner=_async(lambda *a: "One liner")),
        asset_studio=assets,
    )


def _async(fn):
    async def wrapper(*a, **k):
        return fn(*a, **k)
    return wrapper


@unittest.skipIf(TestClient is None, "fastapi TestClient unavailable")
class AssetRoutesTest(unittest.TestCase):
    def setUp(self):
        main.app.dependency_overrides[main.get_current_user] = lambda: "user1"
        self.client = TestClient(main.app)

    def tearDown(self):
        main.app.dependency_overrides.clear()

    def _post(self, path, assets, body):
        with patch.object(main, "services", _fake_services(assets)), \
             patch.object(main, "get_firestore_db", lambda: _Db()):
            return self.client.post(path, json=body)

    def test_regenerate_poster_passes_title_and_genre(self):
        assets = _FakeAssets()
        r = self._post("/api/assets/regenerate", assets,
                       {"universe_id": "u", "project_id": "p", "type": "poster"})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["b64_data"], "B64POSTER")
        self.assertEqual(assets.calls, [("poster", "The Art of Being Invisible", "Dramedy")])

    def test_regenerate_character_uses_anchor(self):
        assets = _FakeAssets()
        r = self._post("/api/assets/regenerate", assets,
                       {"universe_id": "u", "project_id": "p", "type": "character", "character_name": "Doris Payne"})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["variants"], ["V1", "V2"])
        self.assertEqual(assets.calls, [("character", "Elegant jewel thief")])

    def test_missing_gemini_key_surfaces_503(self):
        assets = _FakeAssets(poster=None)
        r = self._post("/api/assets/generate", assets, {"type": "poster", "title": "T", "tagline": "x", "genre": "Dramedy"})
        self.assertEqual(r.status_code, 503)
        self.assertIn("GEMINI_API_KEY", r.json()["detail"])

    def test_generate_teaser_saves_url(self):
        assets = _FakeAssets()
        _Ref.updated = {}
        r = self._post("/api/assets/generate_teaser", assets, {"universe_id": "u", "project_id": "p"})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["teaser_url"], "https://storage/teaser.mp4")
        self.assertEqual(_Ref.updated, {"teaser_url": "https://storage/teaser.mp4"})

    def test_generate_teaser_failure_surfaces_503(self):
        assets = _FakeAssets()
        assets.teaser = None
        r = self._post("/api/assets/generate_teaser", assets, {"universe_id": "u", "project_id": "p"})
        self.assertEqual(r.status_code, 503)
        self.assertIn("GEMINI_API_KEY", r.json()["detail"])

    def test_generate_concepts_returns_variants(self):
        assets = _FakeAssets()
        r = self._post("/api/assets/generate", assets, {"type": "character_concepts", "description": "d"})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["variants"], ["V1", "V2"])


if __name__ == "__main__":
    unittest.main()
