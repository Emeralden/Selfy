"use client";
import { apiClient } from "@/lib/apiClient";
import { useCharacterStore } from "@/app/store/useCharacterStore";
import { usePopupStore } from "@/app/store/usePopupStore";
import { useQuery } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import ErrorState from "@/app/components/ErrorState";

const PUBLIC_ROUTES = ["/login", "/register", "/death"];

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const router    = useRouter();
  const pathname  = usePathname();
  const setCharId  = useCharacterStore((s) => s.setCharId);
  const charId     = useCharacterStore((s) => s.charId);
  const justBorn   = useCharacterStore((s) => s.justBorn);
  const clearJustBorn = useCharacterStore((s) => s.clearJustBorn);
  const isPublic  = PUBLIC_ROUTES.includes(pathname);

  const { data: user, isLoading, isError } = useQuery({
    queryKey: ["authMe"],
    queryFn: async () => {
      const res = await apiClient.get("/auth/me");
      return res.data;
    },
    retry: false,
    enabled: !isPublic,
  });

  // Fetch character to check the alive flag
  const activeCharId = charId || user?.active_character_id;
  const {
    data: character,
    isError: isCharacterError,
    error: characterError,
    refetch: refetchCharacter,
  } = useQuery<any>({
    queryKey: ["character", activeCharId],
    queryFn: async () => (await apiClient.get(`/character/${activeCharId}`)).data,
    enabled: !!activeCharId && !isPublic,
    retry: false,
  });

  const charErrorStatus = (characterError as AxiosError | null)?.response?.status;
  const isCharNotFound = isCharacterError && charErrorStatus === 404;

  // Remember the last valid in-game subpage so Home's Back tab never bounces to /login, /register, /new-life, or /death
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (["/login", "/register", "/new-life", "/death"].includes(pathname)) {
      sessionStorage.removeItem("selfy_prev_game_route");
    } else if (pathname !== "/") {
      sessionStorage.setItem("selfy_prev_game_route", pathname);
    }
  }, [pathname]);

  useEffect(() => {
    if (isPublic || isLoading) return;

    if (isError) {
      router.push("/login");
      return;
    }

    if (!user) return;

    const isUserRoute = pathname === "/user" || pathname.startsWith("/user/");

    if (activeCharId) {
      setCharId(activeCharId);

      // Only redirect to /new-life when the character is genuinely 404 (not on transient 5xx/network errors)
      if (isCharNotFound) {
        if (pathname !== "/new-life" && !isUserRoute) router.push("/new-life");
        return;
      }

      // Dead? Only /death, /new-life, and /user/* are allowed 💀
      if (character && character.alive === false && pathname !== "/death" && pathname !== "/new-life" && !isUserRoute) {
        router.push("/death");
        return;
      }

      // Rehydrate any unresolved blocking interactive prompt after refresh
      const pendingPrompt = character?.game_state?.pending_prompt;
      if (pendingPrompt && pendingPrompt.blocking && pendingPrompt.choices?.length) {
        usePopupStore.getState().enqueueScenarios([pendingPrompt]);
      }
    } else {
      // No active character — only /new-life and /user/* (saved lives, cemetery) are allowed
      if (pathname !== "/new-life" && !isUserRoute) router.push("/new-life");
    }
  }, [user, isLoading, isError, isPublic, pathname, router, setCharId, character, isCharNotFound, justBorn, clearJustBorn, activeCharId]);

  if (isPublic) return <>{children}</>;

  if (isLoading || !user) return (
    <div className="flex h-dvh items-center justify-center bg-background">
      <div className="relative flex h-28 w-28 items-center justify-center">
        <span
          aria-hidden="true"
          className="selfy-halo pointer-events-none absolute inset-0 rounded-[28px] bg-primary/30"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/selfy-icon.png"
          alt="Selfy"
          className="selfy-dilate relative h-24 w-24 object-contain drop-shadow-[0_14px_30px_rgba(37,33,150,0.35)]"
        />
      </div>
    </div>
  );

  if (isCharacterError && !isCharNotFound) {
    return (
      <div className="flex h-dvh items-center justify-center bg-background p-6">
        <ErrorState
          message="Couldn't load your character right now. Check your connection and retry."
          onRetry={() => refetchCharacter()}
        />
      </div>
    );
  }

  return <>{children}</>;
}
