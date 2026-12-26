"""Shared router-level helpers & ownership enforcement."""

import uuid

from fastapi import HTTPException

from SelfyAPI.models.character import Character


def get_char_or_404(session, char_id: uuid.UUID) -> Character:
    """Fetch a Character by ID or raise 404."""
    char = session.get(Character, char_id)
    if not char:
        raise HTTPException(status_code=404, detail="Character not found.")
    return char


def get_owned_char_by_uid(session, char_id: uuid.UUID, user_id: uuid.UUID) -> Character:
    """Fetch a Character and verify ownership by user_id (zero extra User query)."""
    char = get_char_or_404(session, char_id)
    if char.user_id != user_id:
        raise HTTPException(status_code=403, detail="Not your character.")
    return char


def get_alive_owned_char_by_uid(session, char_id: uuid.UUID, user_id: uuid.UUID) -> Character:
    """Fetch an owned Character by user_id and verify it is alive."""
    char = get_owned_char_by_uid(session, char_id, user_id)
    if not char.alive:
        raise HTTPException(status_code=400, detail="Character is dead.")
    return char
