"use client";

import Link from "next/link";

export default function PhaseHeader({
  title,
  icon,
  backHref = "/",
  accentColor = "#6D28D9",
  iconBg,
  iconBorder,
}: {
  title: string;
  icon: string;
  backHref?: string;
  accentColor?: string;
  iconBg?: string;
  iconBorder?: string;
}) {
  const bg = iconBg ?? `${accentColor}12`;
  const border = iconBorder ?? `1px solid ${accentColor}22`;

  return (
    <header className="relative overflow-hidden rounded-3xl border border-white/40 bg-white/70 px-5 py-3 shadow-sm backdrop-blur-xl">
      <div className="absolute inset-0 bg-linear-to-br from-white/40 via-transparent to-slate-100/40" />
      <div className="relative flex items-center justify-center">
        <Link href={backHref} className="absolute left-0">
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-xl shadow-inner transition-all duration-150 hover:opacity-80 active:scale-95"
            style={{ background: bg, border }}
          >
            <span className="material-symbols-outlined text-on-surface-variant">arrow_back</span>
          </button>
        </Link>

        <div className="min-w-0 px-12 text-center">
          <h1 className="truncate text-2xl font-black tracking-tight text-slate-800/95">{title}</h1>
        </div>

        <div
          className="absolute right-0 flex h-11 w-11 items-center justify-center rounded-2xl shadow-inner"
          style={{ background: bg, border }}
        >
          <span className="material-symbols-outlined text-lg" style={{ color: accentColor }}>
            {icon}
          </span>
        </div>
      </div>
    </header>
  );
}
