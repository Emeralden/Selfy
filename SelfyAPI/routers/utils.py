"""Shared router-level helpers & ownership enforcement."""

import uuid

from fastapi import HTTPException

from SelfyAPI.models.character import Character
from SelfyAPI.models.user import User


def get_char_or_404(session, char_id: uuid.UUID) -> Character:
    """Fetch a Character by ID or raise 404."""
    char = session.get(Character, char_id)
    if not char:
        raise HTTPException(status_code=404, detail="Character not found.")
    return char


def get_owned_char(session, char_id: uuid.UUID, user: User) -> Character:
    """Fetch a Character and verify it belongs to the authenticated user."""
    char = get_char_or_404(session, char_id)
    if char.user_id != user.id:
        raise HTTPException(status_code=403, detail="Not your character.")
    return char


def get_alive_owned_char(session, char_id: uuid.UUID, user: User) -> Character:
    """Fetch an owned Character and verify it is alive."""
    char = get_owned_char(session, char_id, user)
    if not char.alive:
        raise HTTPException(status_code=400, detail="Character is dead.")
    return char


def remove_tag(char: Character, session, tag: str, *, missing_detail: str | None = None) -> None:
    """Remove *tag* from char.tags and commit."""
    tags = list(char.tags or [])
    if tag not in tags:
        if missing_detail:
            raise HTTPException(status_code=400, detail=missing_detail)
        return
    char.tags = [t for t in tags if t != tag]
    session.add(char)
    session.commit()
