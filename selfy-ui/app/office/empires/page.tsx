"use client";

import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import Header from "@/app/components/Header";
import PhaseHeader from "@/app/components/PhaseHeader";
import LoadingScreen from "@/app/components/LoadingScreen";
import ErrorState from "@/app/components/ErrorState";
import { CoreActionGrid } from "@/app/components/ActionCard";
import { useCharacterStore } from "@/app/store/useCharacterStore";
import type { PhaseAction } from "@/lib/useActionHandler";
import { apiClient } from "@/lib/apiClient";

type GatedAction = PhaseAction & { minAge?: number };

const EMPIRE_ACTIONS: GatedAction[] = [
  { id: "startup", label: "Startup ERP", description: "", emoji: "📊", theme: "indigo", route: "/office/startup", action_type: "static", yearly_limit: 99, minAge: 18 },
  { id: "space", label: "Space", description: "", emoji: "🚀", theme: "sky", route: "/office/space", action_type: "static", yearly_limit: 99, minAge: 18 },
  { id: "studio", label: "Studio", description: "", emoji: "🎬", theme: "pink", route: "/office/studio", action_type: "static", yearly_limit: 99, minAge: 18 },
  { id: "zoo", label: "Zoo", description: "", emoji: "🦁", theme: "teal", route: "/lifestyle/zoo", action_type: "static", yearly_limit: 99, minAge: 18 },
  { id: "museum", label: "Museum", description: "", emoji: "🏛️", theme: "purple", route: "/lifestyle/museum", action_type: "static", yearly_limit: 99, minAge: 18 },
  { id: "casino", label: "Casino", description: "", emoji: "🎰", theme: "red", route: "/lifestyle/casino", action_type: "static", yearly_limit: 99, minAge: 18 },
  { id: "spy", label: "Spy HQ", description: "", emoji: "🕵️", theme: "slate", route: "/lifestyle/spy", action_type: "static", yearly_limit: 99, minAge: 18 },
  { id: "cult", label: "Commune", description: "", emoji: "🕯️", theme: "purple", route: "/lifestyle/cult", action_type: "static", yearly_limit: 99, minAge: 18 },
];

export default function EmpiresPage() {
  const router = useRouter();
  const charId = useCharacterStore((s) => s.charId) ?? "";

  const { data: character, isLoading, isError, refetch } = useQuery({
    queryKey: ["character", charId],
    queryFn: async () => (await apiClient.get(`/character/${charId}`)).data,
    enabled: !!charId,
  });

  if (isError) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
        <Header />
        <ErrorState message="Couldn't load special empires." onRetry={() => refetch()} />
      </div>
    );
  }

  if (isLoading || !character) {
    return <LoadingScreen />;
  }

  const age = Number(character.age ?? 0);
  const inPrison = character.stage === "Prison";
  const canOpenEmpires = character.capabilities?.can_open_empires ?? (age >= 18 && !inPrison);
  const visible = canOpenEmpires ? EMPIRE_ACTIONS : [];

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#FAFBFF]">
      <Header />

      <main className="hide-scrollbar mx-auto w-full max-w-2xl flex-1 space-y-5 overflow-y-auto px-5 py-5 pb-8">
        <PhaseHeader title="Special Empires" icon="auto_awesome" backHref="/office" accentColor="#9333EA" />

        <CoreActionGrid
          actions={visible}
          onSelect={(action) => action.route && router.push(action.route)}
          idPrefix="empire"
        />

        {(age < 18 || inPrison) && (
          <p className="px-1 text-center text-xs font-semibold text-slate-400">
            {inPrison ? "Special Empires are locked while serving time in Central Jail." : "Special Empires unlock at age 18."}
          </p>
        )}
      </main>
    </div>
  );
}
