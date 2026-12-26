export type JobListing = {
  id: string;
  title: string;
  company: string;
  emoji: string;
  theme: string;
  salary: number;
  description: string;
  eligible: boolean;
  lock_reason: string | null;
};

export type OfficeStatus = {
  employed: boolean;
  retired?: boolean;
  job_title: string | null;
  salary: number;
  has_degree: boolean;
  jobs: JobListing[];
};

export type TxResult = { title: string; body: string; icon?: string };

export const CAREER_LIFESTYLE_SLUGS = new Set(["hustle", "politics", "empires"]);

export type CareerFilter =
  | "eligible"
  | "all"
  | "military"
  | "tech"
  | "medical"
  | "business"
  | "creative"
  | "everyday";

export const CAREER_FILTERS: { id: CareerFilter; label: string; emoji: string }[] = [
  { id: "eligible", label: "Eligible", emoji: "🎯" },
  { id: "all", label: "All", emoji: "📋" },
  { id: "military", label: "Military", emoji: "🪖" },
  { id: "tech", label: "Tech & STEM", emoji: "💻" },
  { id: "medical", label: "Medical", emoji: "🩺" },
  { id: "business", label: "Business", emoji: "📊" },
  { id: "creative", label: "Creative", emoji: "🎬" },
  { id: "everyday", label: "Everyday", emoji: "🛠️" },
];

export function classifyJob(job: { id: string; title: string }): CareerFilter {
  const s = `${job.id} ${job.title}`.toLowerCase();

  if (/army|navy|air_force|coast_guard|lieutenant|major|colonel|soldier|admiral|general|commander/.test(s)) {
    return "military";
  }
  if (/engineer|developer|cyber|data_sci|isro|astronaut|architect|forensic|marine_bio|air_traffic|pilot|scientist|game_dev|analyst/.test(s)) {
    return "tech";
  }
  if (/doctor|surgeon|nurse|dentist|pharmacist|vet|paramedic|optometrist|therapist|psych|medical|resident/.test(s)) {
    return "medical";
  }
  if (/consultant|banker|invest|broker|finance|account|lawyer|advocate|judge|ias|officer|manager|director|ceo|startup|corporate|realtor|estate|product|operations|retail|detective/.test(s)) {
    return "business";
  }
  if (/actor|music|singer|producer|dj|comic|comedian|journalist|writer|fashion|interior|voice|event|exorcist|clown|artist|content|media|creative|curator|archaeolog|athlete|sports|hustler|chef|sommelier|baker/.test(s)) {
    return "creative";
  }
  return "everyday";
}

export type InterviewQuestion = {
  question: string;
  answers: [string, string, string, string];
};

export const INTERVIEW_QUESTIONS: InterviewQuestion[] = [
  {
    question: "Why should we hire you over 40 other candidates?",
    answers: [
      "I deliver fast and stay calm under pressure.",
      "Honestly, I need to pay rent this month.",
      "My horoscope literally promised this job.",
      "I bring snacks and zero office drama.",
    ],
  },
  {
    question: "What is your biggest weakness?",
    answers: [
      "I sometimes over-polish small details.",
      "I take two-hour lunch breaks religiously.",
      "I reply 'Noted' when I definitely didn't read it.",
      "I get way too competitive at trivia night.",
    ],
  },
  {
    question: "Where do you see yourself in five years?",
    answers: [
      "Leading impactful projects right here.",
      "Sitting in your chair, respect fully intended.",
      "On a beach checking passive dividends.",
      "No clue, I haven't picked tonight's dinner yet.",
    ],
  },
  {
    question: "Tell us about a time you handled a tight deadline.",
    answers: [
      "Prioritized essentials and shipped a day early.",
      "Chugged three espressos and prayed.",
      "Delegated smoothly and calmed the room.",
      "Renamed the file 'Final_v7_REAL.pdf'.",
    ],
  },
  {
    question: "How do you handle a coworker who misses deadlines?",
    answers: [
      "Check in privately and help unblock them.",
      "CC their manager on the very first email.",
      "Quietly finish their part and remember it forever.",
      "Send a passive-aggressive thumbs-up emoji.",
    ],
  },
  {
    question: "If this role were a movie genre, which one fits best?",
    answers: [
      "Heist thriller — tight team, crisp execution.",
      "Underdog sports drama with a killer montage.",
      "Workplace comedy that runs for 9 seasons.",
      "Survival sci-fi with questionable Wi-Fi.",
    ],
  },
  {
    question: "Sell me this desk pen in 10 seconds.",
    answers: [
      "Wait — do you have a contract ready to sign?",
      "It writes upside down and looks executive.",
      "It's free if you hire me right now.",
      "Honestly, just use your phone's notes app.",
    ],
  },
  {
    question: "What motivates you on a slow Monday morning?",
    answers: [
      "Solving hard problems with sharp teammates.",
      "Seeing a clean paycheck land on the 1st.",
      "Strong coffee and a killer playlist.",
      "Knowing Friday is technically only 4 days away.",
    ],
  },
  {
    question: "How many tennis balls fit inside a city bus?",
    answers: [
      "Roughly 500,000 depending on seat layout.",
      "Zero — my bus is already packed with commuters.",
      "Enough to turn my commute into a ball pit.",
      "Does the luggage rack count?",
    ],
  },
  {
    question: "What's your ideal work style?",
    answers: [
      "High ownership, clear goals, zero micromanaging.",
      "Collaborative sprints with fast feedback.",
      "Quiet focus blocks and crisp documentation.",
      "Remote from a mountain cafe if possible.",
    ],
  },
  {
    question: "If you won the lottery tonight, would you come in tomorrow?",
    answers: [
      "Yes — I love building and seeing things through.",
      "Only to wrap up my handoff properly.",
      "I'd buy the company and make Fridays optional.",
      "I'd send a postcard from the Amalfi Coast.",
    ],
  },
  {
    question: "Describe your proudest achievement in one line.",
    answers: [
      "Turned a failing project into our top win.",
      "Stayed resilient through my toughest year.",
      "Never broke production on a Friday afternoon.",
      "Parallel parked in one move with witnesses.",
    ],
  },
];
