"""Python names for the shared frontend/API tag values."""

import json
from pathlib import Path

_TAG_VALUES_PATH = (
    Path(__file__).resolve().parents[1] / "selfy-ui" / "lib" / "tag_values.json"
)
with _TAG_VALUES_PATH.open(encoding="utf-8") as tag_values_file:
    _TAG_VALUES = json.load(tag_values_file)

# ── School ────────────────────────────────────────────────────────────────────
SCHOOL_DROPOUT_TAG = _TAG_VALUES["school_dropout"]
TUITION_TAG = _TAG_VALUES["tuition"]
MONITOR_TAG = _TAG_VALUES["monitor"]

# Tags removed when dropping out
SCHOOL_ENROLLED_TAGS = (TUITION_TAG, MONITOR_TAG)

# ── Exam Prep ─────────────────────────────────────────────────────────────────
COACHING_TAG = _TAG_VALUES["coaching"]

# ── Clubs ─────────────────────────────────────────────────────────────────────
CLUB_TAG_PREFIX = _TAG_VALUES["club_prefix"]

# ── Social cohorts ────────────────────────────────────────────────────────────
CURRENT_COHORT_TAG = _TAG_VALUES["current_cohort"]

# ── Academic reputation ───────────────────────────────────────────────────────
TOPPER_TAG = _TAG_VALUES["topper"]
SPORTSPERSON_TAG = _TAG_VALUES["sportsperson"]

# ── Age thresholds ────────────────────────────────────────────────────────────
# Minimum age at which a student can voluntarily drop out of school.
SCHOOL_DROPOUT_MIN_AGE = 13

# ── Exam Result Day / Drop Year ───────────────────────────────────────────────
RESULT_PENDING_TAG = _TAG_VALUES["result_pending"]  # waiting on Accept Seat / Drop Year choice
DROP_YEAR_TAG = _TAG_VALUES["drop_year"]  # drop year taken (max 1)

# ── University detention / launchpad ──────────────────────────────────────────
DETAINED_TAG_PREFIX = _TAG_VALUES["detained_prefix"]  # Detained_1, Detained_2 ... (3rd = expelled)
EXPELLED_TAG = _TAG_VALUES["expelled"]
MAX_DETENTIONS = 3
OFFER_ELITE_TAG = _TAG_VALUES["offer_elite"]
OFFER_IT_GRIND_TAG = _TAG_VALUES["offer_it_grind"]
OFFER_GOVT_PREP_TAG = _TAG_VALUES["offer_govt_prep"]
