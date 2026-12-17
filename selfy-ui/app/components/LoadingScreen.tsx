"use client";

export default function LoadingScreen({
  label = "Loading...",
  accentClass = "text-primary",
}: {
  label?: string;
  accentClass?: string;
}) {
  return (
    <div className="flex h-dvh items-center justify-center bg-[#FAFBFF]">
      <h1 className={`animate-pulse text-xl font-black ${accentClass}`}>{label}</h1>
    </div>
  );
}
