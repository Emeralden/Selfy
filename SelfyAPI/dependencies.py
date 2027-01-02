from typing import Annotated
import uuid

from fastapi import Depends, HTTPException
import sqlmodel

from SelfyAPI.database import get_session
from SelfyAPI.models.character import Character
from SelfyAPI.models.enums import Stage
from SelfyAPI.models.user import User
from SelfyAPI.routers.utils import get_alive_owned_char_by_uid, get_owned_char_by_uid
from SelfyAPI.security import get_current_user, get_current_user_id
from SelfyAPI.services.engine_bridge import load_world_state

SessionDep = Annotated[sqlmodel.Session, Depends(get_session)]
UserDep = Annotated[User, Depends(get_current_user)]
UserIdDep = Annotated[uuid.UUID, Depends(get_current_user_id)]


def _owned_char_dep(char_id: uuid.UUID, session: SessionDep, user_id: UserIdDep) -> Character:
    return get_owned_char_by_uid(session, char_id, user_id, for_update=False)


def _locked_owned_char_dep(char_id: uuid.UUID, session: SessionDep, user_id: UserIdDep) -> Character:
    return get_owned_char_by_uid(session, char_id, user_id, for_update=True)


def _alive_owned_char_dep(char_id: uuid.UUID, session: SessionDep, user_id: UserIdDep) -> Character:
    return get_alive_owned_char_by_uid(session, char_id, user_id, for_update=True)


OwnedCharDep = Annotated[Character, Depends(_owned_char_dep)]
LockedOwnedCharDep = Annotated[Character, Depends(_locked_owned_char_dep)]
AliveOwnedCharDep = Annotated[Character, Depends(_alive_owned_char_dep)]


def _free_owned_char_dep(char: AliveOwnedCharDep) -> Character:
    if char.stage == Stage.PRISON:
        raise HTTPException(status_code=403, detail="You can't access this while in prison.")
    return char


def has_blocking_prompt(char: Character, session=None) -> bool:
    """Return True if either the active prompt or any queued prompt is blocking."""
    if session is not None:
        ws = load_world_state(char, session)
        if ws.pending_prompt is not None and ws.pending_prompt.blocking:
            return True
        return any(p.blocking for p in ws.pending_prompt_queue)
    raw = char.world_state or {}
    pending = raw.get("pending_prompt")
    if isinstance(pending, dict) and pending.get("blocking"):
        return True
    for queued in raw.get("pending_prompt_queue") or ():
        if isinstance(queued, dict) and queued.get("blocking"):
            return True
    return False


def _ensure_not_blocked(char: Character, session: SessionDep) -> Character:
    if has_blocking_prompt(char, session):
        raise HTTPException(status_code=409, detail="Resolve your active decision first!")
    return char


def _unblocked_alive_owned_char_dep(char: AliveOwnedCharDep, session: SessionDep) -> Character:
    return _ensure_not_blocked(char, session)


FreeOwnedCharDep = Annotated[Character, Depends(_free_owned_char_dep)]


def _unblocked_free_owned_char_dep(char: FreeOwnedCharDep, session: SessionDep) -> Character:
    return _ensure_not_blocked(char, session)


UnblockedAliveOwnedCharDep = Annotated[Character, Depends(_unblocked_alive_owned_char_dep)]
UnblockedFreeOwnedCharDep = Annotated[Character, Depends(_unblocked_free_owned_char_dep)]
