"""Run: python test_api.py  (uses a throwaway database, no IGDB calls)."""
import os
import sqlite3
import sys
import tempfile

sys.dont_write_bytecode = True
os.environ["ANDROID_DATA_DIR"] = tempfile.mkdtemp()

from database import db  # noqa: E402

# start from the pre-redesign schema to prove old databases migrate
old = sqlite3.connect(db.DB_PATH)
old.executescript("""
CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL DEFAULT 'Player1', email TEXT NOT NULL DEFAULT '');
CREATE TABLE games (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, igdb_id INTEGER NOT NULL, title TEXT NOT NULL,
  genre TEXT NOT NULL DEFAULT '', image_url TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'to-play', rating INTEGER,
  added_at DATETIME DEFAULT CURRENT_TIMESTAMP, UNIQUE (user_id, igdb_id));
INSERT INTO users (id) VALUES (1);
INSERT INTO games (user_id, igdb_id, title) VALUES (1, 111, 'Old Game');
""")
old.commit()
old.close()

from fastapi.testclient import TestClient  # noqa: E402
import services.igdb_api as igdb  # noqa: E402
from main import app  # noqa: E402

igdb.IGDBClient._get_meta = lambda self, ids: {i: {"hours": 12.5, "art_url": "https://x/art.jpg"} for i in ids}

with TestClient(app) as c:
    games = c.get("/users/1/games").json()
    assert games[0]["title"] == "Old Game" and games[0]["category_ids"] == [] and games[0]["hours"] is None

    filled = c.post("/users/1/games/fill-meta").json()
    assert filled[0]["hours"] == 12.5 and filled[0]["art_url"] == "https://x/art.jpg"
    assert c.post("/users/1/games/fill-meta").json() == []  # nothing left to fill

    g = c.post("/users/1/games", json={"igdb_id": 222, "title": "New", "status": "playing"}).json()
    assert g["started_at"] and not g["beaten_at"]

    g = c.patch(f"/users/1/games/{g['id']}", json={"status": "beaten"}).json()
    assert g["beaten_at"]
    g = c.patch(f"/users/1/games/{g['id']}", json={"rating": 4}).json()
    g = c.patch(f"/users/1/games/{g['id']}", json={"status": "playing"}).json()
    assert g["rating"] == 4, "rating must survive a status change"
    assert g["beaten_at"] is None and g["started_at"]

    c.post("/users/1/categories", json={"id": "coop", "label": "Couch co-op"})
    g = c.put(f"/users/1/games/{g['id']}/categories", json={"category_ids": ["coop", "beaten", "nope"]}).json()
    assert g["category_ids"] == ["coop"], "only real, non-status lists are linked"

    assert c.delete("/users/1/categories/coop").status_code == 204
    assert c.get("/users/1/games").json()[0]["category_ids"] == []

    assert c.delete(f"/users/1/games/{g['id']}").status_code == 204
    assert len(c.get("/users/1/games").json()) == 1

print("ok")
