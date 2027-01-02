"""Shared router-level helpers & ownership enforcement."""

import uuid

from fastapi import HTTPException
from sqlmodel import select

from SelfyAPI.models.character import Character


def get_char_or_404(session, char_id: uuid.UUID, *, for_update: bool = False) -> Character:
    """Fetch a Character by ID (optionally acquiring a Postgres row-level write lock) or raise 404."""
    if for_update:
        char = session.exec(
            select(Character).where(Character.id == char_id).with_for_update()
        ).first()
    else:
        char = session.get(Character, char_id)
    if not char:
        raise HTTPException(status_code=404, detail="Character not found.")
    return char


def get_owned_char_by_uid(
    session,
    char_id: uuid.UUID,
    user_id: uuid.UUID,
    *,
    for_update: bool = False,
) -> Character:
    """Fetch a Character and verify ownership by user_id (zero extra User query)."""
    char = get_char_or_404(session, char_id, for_update=for_update)
    if char.user_id != user_id:
        raise HTTPException(status_code=403, detail="Not your character.")
    return char


def get_alive_owned_char_by_uid(
    session,
    char_id: uuid.UUID,
    user_id: uuid.UUID,
    *,
    for_update: bool = True,
) -> Character:
    """Fetch an owned Character (row-locked for safe mutations) and verify it is alive."""
    char = get_owned_char_by_uid(session, char_id, user_id, for_update=for_update)
    if not char.alive:
        raise HTTPException(status_code=400, detail="Character is dead.")
    return char
