from fastapi import APIRouter
from services.igdb_api import IGDBClient
import sys


sys.dont_write_bytecode = True

router = APIRouter()

_FIELDS = ("id", "name", "cover_url", "art_url", "genre", "year")


@router.get("/games/search")
def search_games(q: str = ""):
    if not q.strip():
        return []

    client = IGDBClient()
    games = client._search_games(q)

    return [{k: g.get(k) for k in _FIELDS} for g in games]
