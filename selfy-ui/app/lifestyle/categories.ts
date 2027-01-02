export interface LifestyleCategory {
  slug: string;
  label: string;
  title: string;
  emoji: string;
  icon: string;
  theme: string;
  accentColor: string;
  emptyText: string;
}

/** Category slugs surfaced directly on /lifestyle (pure activities, love & crime). */
export const LIFESTYLE_PAGE_SLUGS = new Set(["crime", "love"]);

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
  "launch_startup",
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
  },
];

export const CATEGORY_BY_SLUG: Record<string, LifestyleCategory> = Object.fromEntries(
  LIFESTYLE_CATEGORIES.map((c) => [c.slug, c])
);
