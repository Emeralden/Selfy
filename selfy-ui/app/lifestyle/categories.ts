export interface LifestyleCategory {
  slug: string;
  label: string;
  title: string;
  emoji: string;
  icon: string;
  theme: string;
  accentColor: string;
  emptyText: string;
  actionIds: Set<string>;
}

/** Category slugs surfaced directly on /lifestyle (pure activities, love & crime). */
export const LIFESTYLE_PAGE_SLUGS = new Set(["crime", "gambling", "love"]);

/** Where the Back button on /lifestyle/[category] returns to. */
export const CATEGORY_BACK_HREF: Record<string, string> = {
  health: "/self",
  creator: "/self",
  hustle: "/office/hustles",
  politics: "/office/hustles",
};

/** Actions hosted directly inside their own dedicated pages via LifestyleActionStrip (or /self). */
export const NESTED_PAGE_ACTION_IDS = new Set([
  "change_identity_name",
  "read_dalal_street_news",
  "throw_house_party",
  "marine_pilot_licenses",
  "luxury_island_and_council",
  "launch_startup",
  "tactical_fight_spar",
]);

export const LIFESTYLE_CATEGORIES: LifestyleCategory[] = [
  {
    slug: "health",
    label: "Health",
    title: "Mind, Body & Health",
    emoji: "🩺",
    icon: "medical_services",
    theme: "sky",
    accentColor: "#0284C7",
    emptyText: "No health actions available right now.",
    actionIds: new Set([
      "visit_doctor",
      "hit_the_gym",
      "yoga_home_diet",
      "switch_diet",
      "treat_govt_clinic",
      "treat_psych_rehab",
      "consult_baba_ji",
      "toggle_birth_control",
      "burnout_reset",
      "visit_optometrist",
      "donate_blood",
      "salon_and_spa",
      "std_clinic_treatment",
      "alternative_doctors",
      "plastic_surgery_menu",
      "elder_laughing_club",
      "emergency_room_visit",
      "permanent_sterilization",
      "martial_arts_belt_exam",
      "choose_medical_clinic",
      "mind_body_daily_ritual",
    ]),
  },
  {
    slug: "creator",
    label: "Creator",
    title: "Content Creation",
    emoji: "📱",
    icon: "videocam",
    theme: "pink",
    accentColor: "#DB2777",
    emptyText: "Creator actions unlock at age 13+.",
    actionIds: new Set([
      "launch_creator_account",
      "post_talent_reel",
      "drop_hot_take",
      "take_brand_sponsorship",
      "enter_bigg_house",
      "film_apology_video",
      "social_platform_post",
      "troll_celebrity",
      "appeal_social_ban",
      "elder_write_memoir",
      "podcast_studio_ops",
      "celebrity_fame_hub",
      "social_media_2_hub",
    ]),
  },
  {
    slug: "crime",
    label: "Crime",
    title: "Crime & Underworld",
    emoji: "🚨",
    icon: "warning",
    theme: "red",
    accentColor: "#E11D48",
    emptyText: "No crimes available right now. Must be 14+ and outside prison.",
    actionIds: new Set([
      "crime_pickpocket",
      "crime_steal_vehicle",
      "crime_kyc_rugpull",
      "crime_embezzlement",
      "crime_shakedown",
      "crime_bank_heist",
      "crime_burglary",
      "join_underworld_syndicate",
      "underworld_extortion",
      "underworld_claim_don",
      "chor_bazaar_market",
      "high_court_expungement",
      "creative_tax_optimization",
      "bureaucracy_shortcut",
      "file_civil_lawsuit",
      "party_substances",
      "underworld_rank_ops",
      "crime_rajdhani_train_heist",
      "crime_parcel_piracy",
      "botched_malpractice_lawsuit",
      "crime_extra_hustles",
      "insider_trading_tip",
      "stolen_car_black_market",
    ]),
  },
  {
    slug: "hustle",
    label: "Gigs & Exams",
    title: "Side Gigs & Exams",
    emoji: "🚀",
    icon: "rocket_launch",
    theme: "indigo",
    accentColor: "#4F46E5",
    emptyText: "Side gigs, part-time jobs, and competitive exams unlock as you get older.",
    actionIds: new Set([
      "part_time_gig_board",
      "ongoing_part_time_job",
      "street_hustle",
      "attempt_upsc",
      "attempt_neet_pg",
      "attempt_cat_mba",
      "attempt_clat_llb",
      "attempt_nios_ged",
      "elder_rwa_president",
      "elder_pension_office",
    ]),
  },
  {
    slug: "gambling",
    label: "Gambling",
    title: "Gambling & Luck",
    emoji: "🎰",
    icon: "casino",
    theme: "amber",
    accentColor: "#D97706",
    emptyText: "Gambling unlocks at age 18+.",
    actionIds: new Set([
      "gamble_dreamxi",
      "gamble_teen_patti",
      "gamble_bumper_lottery",
    ]),
  },
  {
    slug: "politics",
    label: "Politics",
    title: "Politics & Elections",
    emoji: "🗳️",
    icon: "how_to_vote",
    theme: "orange",
    accentColor: "#EA580C",
    emptyText: "Elections unlock at age 25+ while living in India.",
    actionIds: new Set([
      "run_ward_corporator",
      "run_mla",
      "run_chief_minister",
      "run_prime_minister",
    ]),
  },
  {
    slug: "love",
    label: "Love & Family",
    title: "Love & Family",
    emoji: "💘",
    icon: "favorite",
    theme: "pink",
    accentColor: "#EC4899",
    emptyText: "Dating, adoption, and family milestones unlock as you grow.",
    actionIds: new Set([
      "dating_app_filter",
      "casual_hookup",
      "adopt_child",
      "elder_tinker_will",
      "spend_time_with_all",
      "mourn_dead_relatives",
      "surrogacy_or_donor",
    ]),
  },
];

export const CATEGORY_BY_SLUG: Record<string, LifestyleCategory> = Object.fromEntries(
  LIFESTYLE_CATEGORIES.map((c) => [c.slug, c])
);

export const ALL_HUB_ACTION_IDS: Set<string> = new Set([
  ...LIFESTYLE_CATEGORIES.flatMap((c) => [...c.actionIds]),
  ...NESTED_PAGE_ACTION_IDS,
]);
