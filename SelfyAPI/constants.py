"""Canonical tag string constants — API side.

Never use raw "School_Dropout" literal strings in routers.
Import from here so a rename is one change.

Mirror: selfy-ui/lib/tags.ts (keep in sync when renaming)
"""

# ── School ────────────────────────────────────────────────────────────────────
SCHOOL_DROPOUT_TAG  = "School_Dropout"
TUITION_TAG         = "Tuition"
MONITOR_TAG         = "Monitor"

# Tags removed when dropping out
SCHOOL_ENROLLED_TAGS = (TUITION_TAG, MONITOR_TAG)

# ── Exam Prep ─────────────────────────────────────────────────────────────────
COACHING_TAG        = "Coaching"

# ── Clubs ─────────────────────────────────────────────────────────────────────
CLUB_TAG_PREFIX     = "Club_"

# ── Social cohorts ────────────────────────────────────────────────────────────
CURRENT_COHORT_TAG  = "Current_Cohort"

# ── Academic reputation ───────────────────────────────────────────────────────
TOPPER_TAG          = "Topper"
SPORTSPERSON_TAG    = "Sportsperson"

# ── Age thresholds ────────────────────────────────────────────────────────────
# Minimum age at which a student can voluntarily drop out of school.
SCHOOL_DROPOUT_MIN_AGE = 13

# ── Exam Result Day / Drop Year ───────────────────────────────────────────────
RESULT_PENDING_TAG  = "Result_Pending"   # waiting on Accept Seat / Drop Year choice
DROP_YEAR_TAG       = "Drop_Year"        # drop year taken (max 1)

# ── University detention / launchpad ──────────────────────────────────────────
DETAINED_TAG_PREFIX = "Detained_"        # Detained_1, Detained_2 ... (3rd = expelled)
EXPELLED_TAG        = "Expelled"
MAX_DETENTIONS      = 3
OFFER_ELITE_TAG     = "Offer_Elite"
OFFER_IT_GRIND_TAG  = "Offer_IT_Grind"
OFFER_GOVT_PREP_TAG = "Offer_Govt_Prep"
