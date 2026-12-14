"use client";

import { useRouter } from "next/navigation";

export interface CohortPill {
  id: string;
  label: string;
  emoji: string;
  href: string;
}

export default function CohortPills({ pills }: { pills: CohortPill[] }) {
  const router = useRouter();

  return (
    <div className="flex gap-3">
      {pills.map((pill) => (
        <button
          key={pill.id}
          id={pill.id}
          type="button"
          onClick={() => router.push(pill.href)}
          className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm transition-all duration-150 hover:border-primary/30 hover:bg-primary/5 hover:shadow-md active:scale-[0.97]"
        >
          <span className="text-lg leading-none">{pill.emoji}</span>
          <span className="text-[13px] font-black tracking-wide text-slate-700">{pill.label}</span>
          <span className="material-symbols-outlined ml-auto text-[16px] text-slate-300">chevron_right</span>
        </button>
      ))}
    </div>
  );
}
