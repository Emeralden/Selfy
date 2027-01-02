"use client";

import { useRouter } from "next/navigation";
import Header from "@/app/components/Header";
import PhaseHeader from "@/app/components/PhaseHeader";
import { CoreActionGrid } from "@/app/components/ActionCard";
import type { PhaseAction } from "@/lib/useActionHandler";

const HUSTLE_ACTIONS: PhaseAction[] = [
  { id: "hustle", label: "Gigs & Exams", description: "", emoji: "💼", theme: "amber", route: "/lifestyle/hustle", action_type: "static", yearly_limit: 99 },
  { id: "politics", label: "Politics", description: "", emoji: "🗳️", theme: "orange", route: "/lifestyle/politics", action_type: "static", yearly_limit: 99 },
  { id: "university", label: "Higher Ed", description: "", emoji: "🎓", theme: "purple", route: "/university", action_type: "static", yearly_limit: 99 },
];

export default function HustlesPage() {
  const router = useRouter();

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
      <Header />

      <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5 pb-8">
        <PhaseHeader title="Hustles & Ed" icon="bolt" backHref="/office" accentColor="#EA580C" />

        <CoreActionGrid
          actions={HUSTLE_ACTIONS}
          onSelect={(action) => action.route && router.push(action.route)}
          idPrefix="hustle-hub"
        />
      </main>
    </div>
  );
}
