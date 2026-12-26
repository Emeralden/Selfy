from typing import Annotated
import uuid

from fastapi import Depends, HTTPException
import sqlmodel

from SelfyAPI.database import get_session
from SelfyAPI.models.character import Character, Stage
from SelfyAPI.models.user import User
from SelfyAPI.routers.utils import get_alive_owned_char_by_uid, get_owned_char_by_uid
from SelfyAPI.security import get_current_user, get_current_user_id

SessionDep = Annotated[sqlmodel.Session, Depends(get_session)]
UserDep = Annotated[User, Depends(get_current_user)]
UserIdDep = Annotated[uuid.UUID, Depends(get_current_user_id)]


def _owned_char_dep(char_id: uuid.UUID, session: SessionDep, user_id: UserIdDep) -> Character:
    return get_owned_char_by_uid(session, char_id, user_id)


def _alive_owned_char_dep(char_id: uuid.UUID, session: SessionDep, user_id: UserIdDep) -> Character:
    return get_alive_owned_char_by_uid(session, char_id, user_id)


OwnedCharDep = Annotated[Character, Depends(_owned_char_dep)]
AliveOwnedCharDep = Annotated[Character, Depends(_alive_owned_char_dep)]


def _free_owned_char_dep(char: AliveOwnedCharDep) -> Character:
    if char.stage == Stage.PRISON:
        raise HTTPException(status_code=403, detail="You can't access this while in prison.")
    return char


FreeOwnedCharDep = Annotated[Character, Depends(_free_owned_char_dep)]
