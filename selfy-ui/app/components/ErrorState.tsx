"use client";

export default function ErrorState({
  message = "Something went wrong loading this page.",
  onRetry,
}: {
  message?: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <div className="w-full max-w-sm rounded-3xl border border-rose-200/70 bg-white/85 p-6 shadow-sm backdrop-blur-xl">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-500">
          <span className="material-symbols-outlined text-2xl">error</span>
        </div>
        <h2 className="text-lg font-black tracking-tight text-slate-800">
          Oops — couldn&apos;t load
        </h2>
        <p className="mt-1.5 text-sm font-medium text-slate-600">{message}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-1.5 rounded-2xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-transform active:scale-95 hover:opacity-95"
        >
          <span className="material-symbols-outlined text-[18px]">refresh</span>
          Retry
        </button>
      </div>
    </div>
  );
}
