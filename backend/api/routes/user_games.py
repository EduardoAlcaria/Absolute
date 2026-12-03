from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import List, Optional
import sqlite3
import sys

from database.db import get_db
from database.repository import GameRepository, CategoryRepository
from services.igdb_api import IGDBClient

sys.dont_write_bytecode = True

router = APIRouter()


class AddGameRequest(BaseModel):
    igdb_id: int
    title: str
    genre: Optional[str] = ""
    image_url: Optional[str] = ""
    art_url: Optional[str] = ""
    hours: Optional[float] = None
    status: Optional[str] = "to-play"


class UpdateGameRequest(BaseModel):
    status: Optional[str] = None
    rating: Optional[int] = None


class SetCategoriesRequest(BaseModel):
    category_ids: List[str]


class AddCategoryRequest(BaseModel):
    id: str
    label: str
    color: Optional[str] = "from-gray-600 to-gray-700"


class UpdateCategoryRequest(BaseModel):
    label: str


@router.get("/users/{user_id}/games")
def get_user_games(user_id: int, conn: sqlite3.Connection = Depends(get_db)):
    return GameRepository(conn).get_games(user_id)


@router.post("/users/{user_id}/games", status_code=201)
def add_game(
    user_id: int,
    body: AddGameRequest,
    conn: sqlite3.Connection = Depends(get_db),
):
    return GameRepository(conn).add_game(user_id, body.dict())


@router.patch("/users/{user_id}/games/{game_id}")
def update_game(
    user_id: int,
    game_id: int,
    body: UpdateGameRequest,
    conn: sqlite3.Connection = Depends(get_db),
):
    result = GameRepository(conn).update_game(
        user_id, game_id, body.dict(exclude_none=True)
    )
    if result is None:
        raise HTTPException(status_code=404, detail="Game not found")
    return result


@router.put("/users/{user_id}/games/{game_id}/categories")
def set_game_categories(
    user_id: int,
    game_id: int,
    body: SetCategoriesRequest,
    conn: sqlite3.Connection = Depends(get_db),
):
    result = GameRepository(conn).set_categories(user_id, game_id, body.category_ids)
    if result is None:
        raise HTTPException(status_code=404, detail="Game not found")
    return result


@router.post("/users/{user_id}/games/fill-meta")
def fill_game_meta(user_id: int, conn: sqlite3.Connection = Depends(get_db)):
    """Fetch time-to-beat and wide art for games saved before those fields existed."""
    repo = GameRepository(conn)
    missing = repo.missing_meta(user_id)
    if not missing:
        return []
    meta = IGDBClient()._get_meta([m["igdb_id"] for m in missing])
    for m in missing:
        found = meta.get(m["igdb_id"], {})
        # hours 0 marks "IGDB has no estimate" so the game isn't looked up on every launch
        repo.update_game(user_id, m["id"], {"hours": found.get("hours") or 0, "art_url": found.get("art_url") or ""})
    return repo.get_games(user_id)


@router.delete("/users/{user_id}/games/{game_id}", status_code=204)
def delete_game(
    user_id: int,
    game_id: int,
    conn: sqlite3.Connection = Depends(get_db),
):
    if not GameRepository(conn).delete_game(user_id, game_id):
        raise HTTPException(status_code=404, detail="Game not found")


@router.get("/users/{user_id}/categories")
def get_categories(user_id: int, conn: sqlite3.Connection = Depends(get_db)):
    return CategoryRepository(conn).get_categories(user_id)


@router.post("/users/{user_id}/categories", status_code=201)
def add_category(
    user_id: int,
    body: AddCategoryRequest,
    conn: sqlite3.Connection = Depends(get_db),
):
    return CategoryRepository(conn).add_category(user_id, body.dict())


@router.patch("/users/{user_id}/categories/{cat_id}")
def update_category(
    user_id: int,
    cat_id: str,
    body: UpdateCategoryRequest,
    conn: sqlite3.Connection = Depends(get_db),
):
    if not CategoryRepository(conn).update_category(user_id, cat_id, body.label):
        raise HTTPException(status_code=404, detail="Category not found")
    return {"id": cat_id, "label": body.label}


@router.delete("/users/{user_id}/categories/{cat_id}", status_code=204)
def delete_category(
    user_id: int,
    cat_id: str,
    conn: sqlite3.Connection = Depends(get_db),
):
    if not CategoryRepository(conn).delete_category(user_id, cat_id):
        raise HTTPException(
            status_code=400, detail="Cannot delete default category or category not found"
        )
