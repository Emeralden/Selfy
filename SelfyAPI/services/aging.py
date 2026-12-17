import asyncio

from SelfyAPI.models.character import Character, MaritalStatus, Stage
from SelfyAPI.models.npc import NPC, NPCRole
from SelfyAPI.models.user import User
from SelfyAPI.services.director import generate_eulogy
from SelfyAPI.services.engine.dispatcher import subscribe_age_up
from SelfyAPI.services.engine import client as engine
from SelfyAPI.services.engine.payload import apply_stat_changes, apply_npc_changes
from SelfyAPI.constants import DROP_YEAR_TAG, EXPELLED_TAG, RESULT_PENDING_TAG
from SelfyAPI.services.economy import process_yearly_economy
from SelfyAPI.services.qualification import compute_character_tier
from SelfyAPI.services.result_day import process_graduation, process_university_year, resolve_result_day
from SelfyAPI.services.social import purge_npcs, spawn_child, spawn_extended, spawn_school_cohort, spawn_sibling


# ── Wave 1: age increment only ────────────────────────────────────────────────
# The ONLY reason this is its own wave: wave 2 reads snapshot["age"] for
# script.stage. We need the incremented age in that snapshot.
# process_school (script.tags) uses age+1 from snapshot either way — moved to wave 2.

@subscribe_age_up(priority=5, wave=2)
async def process_school(snapshot, session, redis, bg_tasks, log_memory):
    """Strip school-phase tags once the character ages out of their window.
    Wave 2: aging.yaml is cached after the first engine call, so this fires
    for free alongside avatar/stage/aging/relations in parallel.
    Uses snapshot['age']+1 = next age, same value whether taken pre- or post-increment.
    """
    result = await engine.resolve("script.tags", {"age": snapshot["age"] + 1})
    tags_to_remove = result.get("tags_to_remove", [])

    if not tags_to_remove:
        return None

    def apply(char):
        if char.tags:
            char.tags = [t for t in char.tags if t not in tags_to_remove]

    return apply


@subscribe_age_up(priority=10, wave=1)
async def process_base_aging(snapshot, session, redis, bg_tasks, log_memory):
    """Increment age and log the birthday memory."""
    def apply(char):
        char.age += 1
        log_memory(f"I am now {char.age} years old.")

    return apply


# ── Wave 2: avatar / stage / stat decay ────────────────────────────────────
# All four engine calls (avatar, stage, aging, relations) fire in parallel.
# Barrier after this wave ensures death check (wave 3) sees decayed stats.

@subscribe_age_up(priority=15, wave=2)
async def process_avatar_aging(snapshot, session, redis, bg_tasks, log_memory):
    """Regenerate avatar and check for stage transitions.
    avatar + stage are independent — gather both in one shot.
    """
    avatar_result, stage_result = await asyncio.gather(
        engine.resolve("script.avatar", snapshot),
        engine.resolve("script.stage", snapshot),
    )

    async def apply(char):
        if avatar_result.get("avatar_url"):
            char.avatar_url = avatar_result["avatar_url"]

        scenarios: list[dict] = []
        new_stage = stage_result["new_stage"] if stage_result.get("stage_changed") else None
        tags = char.tags or []

        # Year-end detention bites before any stage change (3rd strike → expelled).
        if char.stage == Stage.UNIVERSITY:
            scenarios += await process_university_year(char, log_memory)

        # Result Day replaces the silent Exam-Prep → University teleport (18, or 19 after a drop year).
        if (char.stage == Stage.EXAM_PREP and RESULT_PENDING_TAG not in tags
                and (new_stage == Stage.UNIVERSITY.value
                     or (DROP_YEAR_TAG in tags and char.age >= 19))):
            return scenarios + await resolve_result_day(char, session, log_memory)

        if new_stage:
            graduating = new_stage == Stage.ADULT.value and (
                char.stage == Stage.UNIVERSITY or EXPELLED_TAG in (char.tags or []))
            char.stage = Stage(new_stage)
            # Fallback tier lock for any non-Exam-Prep route into University.
            if char.stage == Stage.UNIVERSITY and not char.university_tier:
                _, char.university_tier = await compute_character_tier(char, session)
            for event in stage_result.get("lifecycle", []):
                scenarios += await _handle_lifecycle(event, char, session, log_memory)
            if graduating:
                scenarios += await process_graduation(char, log_memory)

        return scenarios or None

    return apply


@subscribe_age_up(priority=25, wave=2)
async def process_economy_aging(snapshot, session, redis, bg_tasks, log_memory):
    """Run annual cash inflows, festival envelopes, investment yields, upkeep, and debt interest."""
    async def apply(char):
        return await process_yearly_economy(char, session, log_memory) or None

    return apply


@subscribe_age_up(priority=27, wave=2)
async def process_pregnancy_birth(snapshot, session, redis, bg_tasks, log_memory):
    """Deliver a newborn Child NPC on age-up when the character has the Pregnant tag."""
    if "Pregnant" not in (snapshot.get("tags") or []):
        return None

    res = await engine.resolve("script.pregnancy_birth", {"age": snapshot.get("age", 0)})
    if not res.get("born"):
        return None

    async def apply(char):
        char.tags = [t for t in (char.tags or []) if t != "Pregnant"]
        child = await spawn_child(char, session, res, commit=False)
        word = res["word"]
        text = (
            f"You welcomed a healthy baby {word} into the world! "
            f"Meet {child.first_name} {child.last_name}. Sleep is now optional. 👶✨"
        )
        log_memory(text)
        return {
            "id":        f"pregnancy_birth_{child.id}",
            "title":     res["title"],
            "text_base": text,
            "icon":      res.get("icon", "child_friendly"),
            "choices":   [],
        }

    return apply


@subscribe_age_up(priority=28, wave=2)
async def process_sibling_birth(snapshot, session, redis, bg_tasks, log_memory):
    """RNG roll for Mom having a baby sibling while character is 2–10."""
    npcs = snapshot.get("_npcs", [])
    mom = next((n for n in npcs if n.get("alive") and n.get("role") == NPCRole.MOTHER.value), None)
    sibling_count = sum(1 for n in npcs if n.get("role") == NPCRole.SIBLING.value)

    res = await engine.resolve("script.sibling_birth", {
        "age":           snapshot.get("age", 0),
        "mom_alive":     bool(mom),
        "mom_age":       mom["age"] if mom else 999,
        "sibling_count": sibling_count,
    })
    if not res.get("born"):
        return None

    async def apply(char):
        sib = await spawn_sibling(char, session, res, commit=False)
        word = res["word"]
        text = (
            f"Mom had a baby {word}! Meet your new little {word}, {sib.first_name}. "
            f"Your quiet days are officially over. 👶✨"
        )
        log_memory(text)
        return {
            "id":        f"sibling_birth_{sib.id}",
            "title":     res["title"],
            "text_base": text,
            "icon":      res.get("icon", "child_friendly"),
            "choices":   [],
        }

    return apply


async def _handle_lifecycle(event: dict, char: Character, session, log_memory=None) -> list[dict]:
    t = event["type"]
    if t == "spawn_school_cohort":
        # commit=False — lifecycle runs as one atomic unit; age_up commits at the end
        await spawn_school_cohort(char, session, event.get("num", 15), commit=False)
    elif t == "spawn_extended":
        await spawn_extended(char, session, commit=False)
    elif t == "purge_npcs":
        # commit=False — don't eagerly commit purge; spawn must succeed first
        purge_npcs(char, session, commit=False)
    elif t == "retire":
        if char.job_title or (char.salary or 0) > 0:
            pension = int((char.salary or 0) * 0.40)
            prev_title = char.job_title or "your job"
            char.job_title = "Retired"
            char.salary = pension
            msg = f"Retired from {prev_title} at age {char.age}! Annual pension locked at ₹{pension:,}/yr. 👴✨"
            if log_memory:
                log_memory(msg)
            return [{
                "id":        "retired",
                "title":     "Happy Retirement! 👴",
                "text_base": msg,
                "icon":      "elderly",
                "choices":   [],
            }]
    return []


@subscribe_age_up(priority=20, wave=2)
async def process_stat_decay(snapshot, session, redis, bg_tasks, log_memory):
    """Decay character stats and NPC relationships.
    aging + relations are independent — gather both in one shot.
    """
    npc_snaps = snapshot.get("_npcs", [])

    if npc_snaps:
        aging_changes, relations_result = await asyncio.gather(
            engine.resolve("script.aging", snapshot),
            engine.resolve("script.relations", {
                "sociability": snapshot["sociability"],
                "last_name":   snapshot.get("last_name", ""),
                "char_age":    snapshot.get("age", 0),
                "npcs":        npc_snaps,
            }),
        )
    else:
        aging_changes = await engine.resolve("script.aging", snapshot)
        relations_result = []

    def apply(char):
        apply_stat_changes(char, aging_changes)
        scenarios = []
        if relations_result:
            npc_map = {str(n.id): n for n in (char.npcs or [])}
            for updated in relations_result:
                npc = npc_map.get(updated["id"])
                if not npc:
                    continue
                npc_stats = {
                    k: v for k, v in updated.items()
                    if k in ("affection", "trust", "respect", "resentment", "age")
                }
                apply_npc_changes(npc, npc_stats)
                if updated.get("alive") is False:
                    npc.alive = False
                    death_evt = updated.get("death_event")
                    if death_evt:
                        log_memory(death_evt["text"])
                        scenarios.append({
                            "id":        f"npc_death_{npc.id}",
                            "title":     death_evt["title"],
                            "text_base": death_evt["text"],
                            "icon":      "sentiment_very_dissatisfied",
                            "choices":   [],
                        })
                    if npc.role == NPCRole.SPOUSE:
                        char.marital_status = MaritalStatus.WIDOWED
                if updated.get("role_change"):
                    npc.role = NPCRole(updated["role_change"])
                    if updated.get("mark_significant"):
                        npc.is_significant = True
                    evt = updated.get("breakup_event")
                    if evt:
                        log_memory(evt["text"])
                        scenarios.append({
                            "id": f"breakup_{npc.id}",
                            "title": evt["title"],
                            "text_base": evt["text"],
                            "icon": "heart_broken",
                            "choices": [],
                        })

            if scenarios and char.marital_status == MaritalStatus.RELATIONSHIP:
                has_partner = any(
                    n.alive and n.role in (NPCRole.BOYFRIEND, NPCRole.GIRLFRIEND, NPCRole.SPOUSE)
                    for n in (char.npcs or [])
                )
                if not has_partner:
                    char.marital_status = MaritalStatus.SINGLE

        return scenarios or None

    return apply


# ── Wave 3: death check ──────────────────────────────────────────────────────
# Needs decayed stats from wave 2. Barrier after this wave feeds char.alive
# to the event handlers and funeral in later waves.

@subscribe_age_up(priority=30, wave=3)
async def process_reaper(snapshot, session, redis, bg_tasks, log_memory):
    """Roll for death using post-decay stats."""
    result = await engine.resolve("script.death", snapshot)

    if not result.get("died"):
        return None

    def apply(char):
        char.alive = False
        user = session.get(User, char.user_id)
        if user and user.active_character_id == char.id:
            user.active_character_id = None

    return apply


# ── Wave 5: cleanup + funeral ────────────────────────────────────────────────
# Always runs. Funeral checks snapshot["alive"] set by wave 3's apply.

@subscribe_age_up(priority=999, wave=5)
async def process_funeral(snapshot, session, redis, bg_tasks, log_memory):
    """Generate a eulogy if the character died this year."""
    if snapshot.get("alive", True):
        return None

    eulogy = await generate_eulogy(
        snapshot["id"],
        f"{snapshot['first_name']} {snapshot.get('last_name', '')}",
        snapshot["age"],
        session,
    )

    def apply(char):
        log_memory(eulogy)

    return apply
