/** Typed frontend names for the shared API/UI tag values. */
import tagValues from "./tag_values.json";

export const TAGS = {
  // ── School ──────────────────────────────────────────────────────────────────
  SCHOOL_DROPOUT: tagValues.school_dropout,
  TUITION: tagValues.tuition,
  MONITOR: tagValues.monitor,

  // ── Exam Prep ───────────────────────────────────────────────────────────────
  COACHING: tagValues.coaching,

  // ── Clubs ───────────────────────────────────────────────────────────────────
  CLUB_PREFIX: tagValues.club_prefix,

  // ── Social cohorts ──────────────────────────────────────────────────────────
  CURRENT_COHORT: tagValues.current_cohort,

  // ── Academic reputation (granted by actions/engine) ──────────────────────
  TOPPER: tagValues.topper,
  SPORTSPERSON: tagValues.sportsperson,

  // ── Life stage flags ────────────────────────────────────────────────────────
  PREMIER_GRADUATE: tagValues.premier_graduate,
  MID_TIER_GRADUATE: tagValues.mid_tier_graduate,
  RESULT_PENDING: tagValues.result_pending,
  DROP_YEAR: tagValues.drop_year,
  DETAINED_PREFIX: tagValues.detained_prefix,
  EXPELLED: tagValues.expelled,
  OFFER_ELITE: tagValues.offer_elite,
  OFFER_IT_GRIND: tagValues.offer_it_grind,
  OFFER_GOVT_PREP: tagValues.offer_govt_prep,
} as const;

export type TagKey = keyof typeof TAGS;

/** Returns true if the tags array contains the Club_ prefix tag. */
export function hasClubTag(tags: string[]): boolean {
  return tags.some((t) => t.startsWith(TAGS.CLUB_PREFIX));
}

/** Display label for an NPC: prefers `Title_*` tag (e.g. "Math Teacher", "Principal") over generic role. */
export function getNpcRoleLabel(npc: { role: string; tags?: string[] | null }): string {
  const titleTag = (npc.tags ?? []).find((t) => t.startsWith("Title_"));
  if (titleTag) {
    return titleTag.slice("Title_".length).replaceAll("_", " ");
  }
  return npc.role.replaceAll("_", " ");
}

/** Minimum age to show marital status on the self page. */
export const MIN_MARITAL_AGE = 18;

export const RESULT_PENDING_TAG = TAGS.RESULT_PENDING;
export const DROP_YEAR_TAG = TAGS.DROP_YEAR;
