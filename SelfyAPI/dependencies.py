from typing import Annotated, Any

from fastapi import Depends
import sqlmodel

from SelfyAPI.cache import get_redis
from SelfyAPI.database import get_session

SessionDep = Annotated[sqlmodel.Session, Depends(get_session)]

RedisDep = Annotated[Any, Depends(get_redis)]

from SelfyAPI.security import get_current_user
from SelfyAPI.models.user import User
UserDep = Annotated[User, Depends(get_current_user)]
