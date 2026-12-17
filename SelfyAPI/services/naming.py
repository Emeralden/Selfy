"""Thin wrapper delegating name & geography lookups directly to in-process selfy_engine."""

from __future__ import annotations

import selfy_engine


async def generate_name_async(
    gender: str, country: str, state: str, family_name: str | None = None
) -> tuple[str, str]:
    return selfy_engine.generate_name(gender, country, state, family_name=family_name)


async def generate_names_batch_async(
    genders: list[str],
    country: str,
    state: str,
    *,
    exclude_full: list[str] | None = None,
    exclude_first: list[str] | None = None,
) -> list[tuple[str, str]]:
    if not genders:
        return []
    return selfy_engine.generate_names_batch(
        genders, country, state,
        exclude_full=exclude_full,
        exclude_first=exclude_first,
    )


async def get_states(country: str) -> list[str]:
    return selfy_engine.get_states(country)
