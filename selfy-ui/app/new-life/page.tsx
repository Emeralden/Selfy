"use client";

import { useState, useEffect, useId } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import Header from "../components/Header";
import { genesisSchema, GenesisFormValues } from "../schemas/genesis";
import { useCharacterStore } from "../store/useCharacterStore";
import { apiClient } from "@/lib/apiClient";

const COUNTRIES = [
  { code: "IN", label: "🇮🇳 India" },
];

function FieldWrapper({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={htmlFor}
        className="text-[11px] font-black uppercase tracking-widest text-on-surface-variant"
      >
        {label}
      </label>
      {children}
      {error && (
        <span className="text-[10px] font-bold text-appeal">{error}</span>
      )}
    </div>
  );
}

function SelectSheet({
  title,
  options,
  value,
  onSelect,
  onClose,
}: {
  title: string;
  options: { value: string; label: string }[];
  value?: string;
  onSelect: (val: string) => void;
  onClose: () => void;
}) {
  const titleId = useId();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md overflow-hidden rounded-3xl border border-white/60 bg-white/95 shadow-2xl backdrop-blur-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h3 id={titleId} className="text-base font-black tracking-tight text-slate-900">
            {title}
          </h3>
          <button
            type="button"
            aria-label={`Close ${title}`}
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 active:scale-95"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
        <div className="hide-scrollbar max-h-[60dvh] space-y-1.5 overflow-y-auto p-3">
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onSelect(opt.value);
                  onClose();
                }}
                className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left text-sm font-bold transition-all active:scale-[0.98] ${
                  active
                    ? "border border-primary/30 bg-primary/10 text-primary"
                    : "border border-transparent bg-slate-50/80 text-slate-800 hover:bg-primary/5"
                }`}
              >
                <span>{opt.label}</span>
                {active && (
                  <span className="material-symbols-outlined text-[18px] text-primary">
                    check_circle
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function NewLifePage() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [diceSpinning, setDiceSpinning] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [picker, setPicker] = useState<"country" | "state" | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<GenesisFormValues>({
    resolver: zodResolver(genesisSchema),
    defaultValues: { gender: "Male" },
  });

  const selectedCountry = watch("country");
  const selectedState   = watch("state");
  const selectedGender  = watch("gender");

  const { data: states = [] } = useQuery<string[]>({
    queryKey: ["states", selectedCountry],
    queryFn: async () => {
      if (!selectedCountry) return [];
      const res = await apiClient.get(`/life/states?country=${selectedCountry}`);
      return res.data;
    },
    enabled: !!selectedCountry,
  });

  const handleDiceRoll = async () => {
    if (diceSpinning) return;
    setDiceSpinning(true);
    setSubmitError(null);
    try {
      const params = new URLSearchParams({
        country: selectedCountry,
        state:   selectedState,
        gender:  selectedGender ?? "Male",
      });
      const res = await apiClient.get(`/life/generate-name?${params}`);
      const { first_name, last_name } = res.data;
      setValue("first_name", first_name, { shouldValidate: true });
      setValue("last_name",  last_name,  { shouldValidate: true });
    } catch {
      setSubmitError("Couldn't generate a random name — try again or type one.");
    } finally {
      setDiceSpinning(false);
    }
  };

  const markJustBorn    = useCharacterStore((s) => s.markJustBorn);
  const setCharId       = useCharacterStore((s) => s.setCharId);
  const currentCharId   = useCharacterStore((s) => s.charId);
  const queryClient     = useQueryClient();

  const onSubmit = async (data: GenesisFormValues) => {
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const res = await apiClient.post("/life/birth", data);
      const char = res.data;
      // Nuke stale dead-char cache so AuthGuard doesn't bounce us back
      queryClient.removeQueries({ queryKey: ["character", currentCharId] });
      queryClient.invalidateQueries({ queryKey: ["authMe"] });
      // Clear stale charId first so AuthGuard doesn't use the shelved char
      // as a fallback while authMe reloads, then immediately set the new one.
      setCharId("");
      markJustBorn(char.id);
      window.location.href = "/";
    } catch (e: unknown) {
      setSubmitError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectCls =
    "flex w-full items-center justify-between rounded-2xl border border-outline-variant bg-white px-4 py-3 text-left text-sm font-semibold text-on-surface shadow-sm outline-none transition-all hover:border-primary/30 active:scale-[0.98] disabled:opacity-40";

  const canRoll = !!selectedCountry && !!selectedState;

  const inputCls =
    "w-full rounded-2xl border border-outline-variant bg-white px-4 py-3 text-sm font-semibold text-on-surface shadow-sm outline-none ring-0 transition-all placeholder:font-normal placeholder:text-on-surface-variant/40 focus:border-primary focus:ring-2 focus:ring-primary/15";

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      <Header />

      <main className="hide-scrollbar flex-1 overflow-y-auto">
        <div className="mx-auto max-w-2xl px-6 pb-16 pt-8">
          <div className="mb-8 flex flex-col items-center gap-3 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-primary/10 shadow-[0_0_24px_rgba(109,40,217,0.15)]">
              <span className="text-3xl">🍼</span>
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight text-on-surface">
                New Life
              </h1>
              <p className="mt-1 text-sm font-medium text-on-surface-variant">
                Every legend starts with a birth certificate.
              </p>
            </div>
          </div>
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="rounded-4xl border border-outline-variant bg-white p-6 shadow-[0_8px_40px_rgba(0,0,0,0.07)] space-y-5"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-primary/10">
                <span className="material-symbols-outlined text-[16px] text-primary">
                  public
                </span>
              </div>
              <span className="text-xs font-black uppercase tracking-widest text-on-surface-variant">
                Origin
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FieldWrapper label="Country" htmlFor="country" error={errors.country?.message}>
                <input type="hidden" {...register("country")} />
                <button
                  id="country"
                  type="button"
                  onClick={() => setPicker("country")}
                  className={selectCls}
                >
                  <span className={selectedCountry ? "text-on-surface" : "text-on-surface-variant/50"}>
                    {COUNTRIES.find((c) => c.code === selectedCountry)?.label ?? "Select country"}
                  </span>
                  <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-on-surface-variant/50">
                    expand_more
                  </span>
                </button>
              </FieldWrapper>

              <FieldWrapper label="State" htmlFor="state" error={errors.state?.message}>
                <input type="hidden" {...register("state")} />
                <button
                  id="state"
                  type="button"
                  disabled={!selectedCountry || states.length === 0}
                  onClick={() => setPicker("state")}
                  className={selectCls}
                >
                  <span className={selectedState ? "truncate text-on-surface" : "text-on-surface-variant/50"}>
                    {selectedState || "Select state"}
                  </span>
                  <span className="material-symbols-outlined shrink-0 text-[18px] text-on-surface-variant/50">
                    expand_more
                  </span>
                </button>
              </FieldWrapper>
            </div>
            {picker === "country" && (
              <SelectSheet
                title="Select Country"
                options={COUNTRIES.map((c) => ({ value: c.code, label: c.label }))}
                value={selectedCountry}
                onSelect={(val) => {
                  setValue("country", val, { shouldValidate: true });
                  setValue("state", "", { shouldValidate: false });
                }}
                onClose={() => setPicker(null)}
              />
            )}
            {picker === "state" && (
              <SelectSheet
                title="Select State"
                options={states.map((s) => ({ value: s, label: s }))}
                value={selectedState}
                onSelect={(val) => setValue("state", val, { shouldValidate: true })}
                onClose={() => setPicker(null)}
              />
            )}

            <div className="border-t border-outline-variant/50" />
            <div className="flex items-center gap-3">
              <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-appeal/10">
                <span className="material-symbols-outlined text-[16px] text-appeal">
                  wc
                </span>
              </div>
              <span className="text-xs font-black uppercase tracking-widest text-on-surface-variant">
                Identity
              </span>
            </div>
            <FieldWrapper label="Gender" error={errors.gender?.message}>
              <div className="grid grid-cols-2 gap-2">
                {(["Male", "Female"] as const).map((g) => {
                  const isActive = selectedGender === g;
                  const emoji = g === "Male" ? "♂️" : "♀️";
                  return (
                    <button
                      key={g}
                      type="button"
                      id={`gender-${g.toLowerCase()}`}
                      onClick={() => setValue("gender", g, { shouldValidate: true })}
                      className={`flex items-center justify-center gap-2 rounded-2xl border py-3 text-sm font-bold transition-all duration-200 active:scale-95 ${
                        isActive
                          ? "border-primary/30 bg-primary/10 text-primary shadow-[0_0_16px_rgba(109,40,217,0.12)]"
                          : "border-outline-variant bg-white text-on-surface-variant hover:border-primary/20 hover:bg-primary/5"
                      }`}
                    >
                      <span>{emoji}</span>
                      <span>{g}</span>
                    </button>
                  );
                })}
              </div>
            </FieldWrapper>

            <div className="border-t border-outline-variant/50" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-joy/10">
                  <span className="material-symbols-outlined text-[16px] text-joy">
                    badge
                  </span>
                </div>
                <span className="text-xs font-black uppercase tracking-widest text-on-surface-variant">
                  Name
                </span>
              </div>
              <button
                type="button"
                id="dice-roll-btn"
                onClick={handleDiceRoll}
                disabled={!canRoll || diceSpinning}
                title={!canRoll ? "Pick a country & state first!" : "Roll a random name"}
                className={`group flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-black uppercase tracking-widest transition-all ${
                  canRoll
                    ? "border-primary/20 bg-primary/5 text-primary hover:bg-primary/10 active:scale-95"
                    : "cursor-not-allowed border-outline-variant bg-slate-50 text-on-surface-variant/40"
                }`}
              >
                <span
                  className={`text-base transition-transform duration-500 ${
                    diceSpinning ? "rotate-360" : canRoll ? "group-hover:rotate-12" : ""
                  }`}
                  style={{ display: "inline-block" }}
                >
                  🎲
                </span>
                <span>Randomize</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FieldWrapper label="First Name" htmlFor="first-name" error={errors.first_name?.message}>
                <input
                  id="first-name"
                  type="text"
                  placeholder="e.g. Nithya"
                  className={inputCls}
                  {...register("first_name")}
                />
              </FieldWrapper>

              <FieldWrapper label="Last Name" htmlFor="last-name" error={errors.last_name?.message}>
                <input
                  id="last-name"
                  type="text"
                  placeholder="e.g. Nair"
                  className={inputCls}
                  {...register("last_name")}
                />
              </FieldWrapper>
            </div>
            {submitError && (
              <div className="rounded-2xl border border-appeal/20 bg-appeal/5 px-4 py-3">
                <p className="text-xs font-bold text-appeal">{submitError}</p>
              </div>
            )}
            <button
              type="submit"
              id="begin-life-btn"
              disabled={isSubmitting}
              className="group mt-1 flex w-full items-center justify-center gap-2 rounded-3xl bg-linear-to-b from-[#8B5CF6] to-primary py-4 text-sm font-black tracking-tight text-white shadow-md shadow-primary/20 transition-all duration-300 hover:shadow-lg hover:shadow-primary/30 active:scale-[0.98] disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  <span>Bringing you into this world...</span>
                </>
              ) : (
                <>
                  <span>Begin Life</span>
                  <span className="material-symbols-outlined text-lg transition-transform group-hover:translate-x-1">
                    arrow_forward
                  </span>
                </>
              )}
            </button>

          </form>
          <p className="mt-6 text-center text-[11px] font-medium text-on-surface-variant/50">
            No refunds. No respawns. Choose wisely. 🫡
          </p>
        </div>
      </main>
    </div>
  );
}
