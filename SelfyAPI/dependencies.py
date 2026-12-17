from typing import Annotated
import uuid

from fastapi import Depends
from upstash_redis.asyncio import Redis
import sqlmodel

from SelfyAPI.cache import get_redis
from SelfyAPI.database import get_session
from SelfyAPI.models.character import Character
from SelfyAPI.models.user import User
from SelfyAPI.routers.utils import get_alive_owned_char, get_owned_char
from SelfyAPI.security import get_current_user

SessionDep = Annotated[sqlmodel.Session, Depends(get_session)]
RedisDep = Annotated[Redis, Depends(get_redis)]
UserDep = Annotated[User, Depends(get_current_user)]


def _owned_char_dep(char_id: uuid.UUID, session: SessionDep, user: UserDep) -> Character:
    return get_owned_char(session, char_id, user)


def _alive_owned_char_dep(char_id: uuid.UUID, session: SessionDep, user: UserDep) -> Character:
    return get_alive_owned_char(session, char_id, user)


OwnedCharDep = Annotated[Character, Depends(_owned_char_dep)]
AliveOwnedCharDep = Annotated[Character, Depends(_alive_owned_char_dep)]
