/**
 * Canonical tag string constants — frontend side.
 *
 * Never use raw "School_Dropout" string literals in page files.
 * Import from here so a tag rename is a 1-line change.
 *
 * Mirror: SelfyAPI/constants.py (keep in sync when renaming)
 */

export const TAGS = {
  // ── School ──────────────────────────────────────────────────────────────────
  SCHOOL_DROPOUT: "School_Dropout",
  TUITION:        "Tuition",
  MONITOR:        "Monitor",

  // ── Exam Prep ───────────────────────────────────────────────────────────────
  COACHING:       "Coaching",

  // ── Clubs ───────────────────────────────────────────────────────────────────
  CLUB_PREFIX:    "Club_",

  // ── Social cohorts ──────────────────────────────────────────────────────────
  CURRENT_COHORT: "Current_Cohort",

  // ── Academic reputation (granted by actions/engine) ──────────────────────
  TOPPER:         "Topper",
  SPORTSPERSON:   "Sportsperson",

  // ── Life stage flags ────────────────────────────────────────────────────────
  PREMIER_GRADUATE: "Premier Graduate",
  MID_TIER_GRADUATE: "Mid-Tier Graduate",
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

/** Mirror of SelfyAPI/constants.py exam/university tags. */
export const RESULT_PENDING_TAG = "Result_Pending";
export const DROP_YEAR_TAG = "Drop_Year";
