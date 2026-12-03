import sqlite3
import sys

sys.dont_write_bytecode = True

_GAME_SELECT = """
    SELECT g.*, COALESCE(GROUP_CONCAT(gc.category_id, '|'), '') AS category_ids
    FROM games g
    LEFT JOIN game_categories gc ON gc.game_id = g.id
    WHERE g.user_id = ? {extra}
    GROUP BY g.id
"""


def _row(r) -> dict:
    d = dict(r)
    d["category_ids"] = [c for c in d.get("category_ids", "").split("|") if c]
    return d


class GameRepository:
    def __init__(self, conn: sqlite3.Connection):
        self.conn = conn

    def get_games(self, user_id: int) -> list[dict]:
        rows = self.conn.execute(
            _GAME_SELECT.format(extra="") + " ORDER BY g.added_at DESC", (user_id,)
        ).fetchall()
        return [_row(r) for r in rows]

    def get_game(self, user_id: int, game_id: int) -> dict | None:
        row = self.conn.execute(
            _GAME_SELECT.format(extra="AND g.id = ?"), (user_id, game_id)
        ).fetchone()
        return _row(row) if row else None

    def add_game(self, user_id: int, data: dict) -> dict:
        status = data.get("status") or "to-play"
        self.conn.execute(
            """
            INSERT INTO games (user_id, igdb_id, title, genre, image_url, art_url, hours, status,
                               started_at, beaten_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?,
                    CASE WHEN ? IN ('playing', 'beaten') THEN CURRENT_TIMESTAMP END,
                    CASE WHEN ? = 'beaten' THEN CURRENT_TIMESTAMP END)
            ON CONFLICT(user_id, igdb_id) DO UPDATE SET
                title     = excluded.title,
                genre     = CASE WHEN excluded.genre     != '' THEN excluded.genre     ELSE genre     END,
                image_url = CASE WHEN excluded.image_url != '' THEN excluded.image_url ELSE image_url END,
                art_url   = CASE WHEN excluded.art_url   != '' THEN excluded.art_url   ELSE art_url   END,
                hours     = COALESCE(excluded.hours, hours)
            """,
            (
                user_id,
                data["igdb_id"],
                data["title"],
                data.get("genre") or "",
                data.get("image_url") or "",
                data.get("art_url") or "",
                data.get("hours"),
                status,
                status,
                status,
            ),
        )
        self.conn.commit()
        # lastrowid is unreliable after an upsert that updated, so look the row up by its key
        game_id = self.conn.execute(
            "SELECT id FROM games WHERE user_id = ? AND igdb_id = ?", (user_id, data["igdb_id"])
        ).fetchone()[0]
        return self.get_game(user_id, game_id)

    def update_game(self, user_id: int, game_id: int, data: dict) -> dict | None:
        allowed = {k: v for k, v in data.items() if k in ("status", "rating", "hours", "art_url", "image_url")}
        if not allowed:
            return None
        sets = [f"{k} = ?" for k in allowed]
        values = list(allowed.values())
        status = allowed.get("status")
        if status in ("playing", "beaten"):
            sets.append("started_at = COALESCE(started_at, CURRENT_TIMESTAMP)")
        if status == "beaten":
            sets.append("beaten_at = COALESCE(beaten_at, CURRENT_TIMESTAMP)")
        elif status:
            sets.append("beaten_at = NULL")
        # rating is never cleared by a status change: moving a game back by mistake must not lose it
        self.conn.execute(
            f"UPDATE games SET {', '.join(sets)} WHERE id = ? AND user_id = ?",
            values + [game_id, user_id],
        )
        self.conn.commit()
        return self.get_game(user_id, game_id)

    def set_categories(self, user_id: int, game_id: int, category_ids: list[str]) -> dict | None:
        if not self.get_game(user_id, game_id):
            return None
        self.conn.execute("DELETE FROM game_categories WHERE game_id = ?", (game_id,))
        self.conn.executemany(
            """
            INSERT OR IGNORE INTO game_categories (game_id, category_id, user_id)
            SELECT ?, id, user_id FROM categories WHERE id = ? AND user_id = ? AND is_default = 0
            """,
            [(game_id, cid, user_id) for cid in dict.fromkeys(category_ids)],
        )
        self.conn.commit()
        return self.get_game(user_id, game_id)

    def missing_meta(self, user_id: int) -> list[dict]:
        rows = self.conn.execute(
            "SELECT id, igdb_id FROM games WHERE user_id = ? AND hours IS NULL",
            (user_id,),
        ).fetchall()
        return [dict(r) for r in rows]

    def delete_game(self, user_id: int, game_id: int) -> bool:
        cur = self.conn.execute(
            "DELETE FROM games WHERE id = ? AND user_id = ?", (game_id, user_id)
        )
        self.conn.commit()
        return cur.rowcount > 0


class CategoryRepository:
    def __init__(self, conn: sqlite3.Connection):
        self.conn = conn

    def get_categories(self, user_id: int) -> list[dict]:
        rows = self.conn.execute(
            "SELECT * FROM categories WHERE user_id = ? ORDER BY sort_order ASC",
            (user_id,),
        ).fetchall()
        return [dict(r) for r in rows]

    def add_category(self, user_id: int, data: dict) -> dict:
        max_order = self.conn.execute(
            "SELECT COALESCE(MAX(sort_order), -1) FROM categories WHERE user_id = ?",
            (user_id,),
        ).fetchone()[0]
        self.conn.execute(
            """
            INSERT INTO categories (id, user_id, label, color, is_default, sort_order)
            VALUES (?, ?, ?, ?, 0, ?)
            """,
            (
                data["id"],
                user_id,
                data["label"],
                data.get("color", "from-gray-600 to-gray-700"),
                max_order + 1,
            ),
        )
        self.conn.commit()
        row = self.conn.execute(
            "SELECT * FROM categories WHERE id = ? AND user_id = ?",
            (data["id"], user_id),
        ).fetchone()
        return dict(row)

    def update_category(self, user_id: int, cat_id: str, label: str) -> bool:
        cur = self.conn.execute(
            "UPDATE categories SET label = ? WHERE id = ? AND user_id = ?",
            (label, cat_id, user_id),
        )
        self.conn.commit()
        return cur.rowcount > 0

    def delete_category(self, user_id: int, cat_id: str) -> bool:
        row = self.conn.execute(
            "SELECT is_default FROM categories WHERE id = ? AND user_id = ?",
            (cat_id, user_id),
        ).fetchone()
        if not row or row["is_default"]:
            return False
        # game_categories rows go with it (ON DELETE CASCADE)
        self.conn.execute(
            "DELETE FROM categories WHERE id = ? AND user_id = ?", (cat_id, user_id)
        )
        self.conn.commit()
        return True
