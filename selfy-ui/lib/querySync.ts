import type { QueryClient } from "@tanstack/react-query";

/**
 * Write an engine response's `character` snapshot and prepend/dedupe `new_events`
 * straight into React Query caches so UI updates instantaneously with zero refetch flicker.
 */
export function syncOutcomeToCache(
  queryClient: QueryClient,
  charId: string,
  res: { character?: unknown; new_events?: Array<{ id: string; age: number; text: string }> } | null | undefined,
  invalidateCharacterIfMissing = false
) {
  if (!charId || !res) return;
  if (res.character) {
    queryClient.setQueryData(["character", charId], res.character);
  } else if (invalidateCharacterIfMissing) {
    queryClient.invalidateQueries({ queryKey: ["character", charId] });
  }
  if (res.new_events?.length) {
    queryClient.setQueryData(
      ["events", charId],
      (old: Array<{ id: string; age: number; text: string }> = []) => {
        const seen = new Set(old.map((e) => e.id));
        const fresh = res.new_events!.filter((e) => !seen.has(e.id));
        return [...fresh, ...old];
      }
    );
  }
}

/**
 * Invalidate every React Query cache entry scoped to `charId` (all phases, NPCs,
 * finances, v3/v4 sub-sims, and any future pages) plus caller-specific keys.
 */
export function invalidateCharacterCaches(
  queryClient: QueryClient,
  charId: string,
  extraKeys: ReadonlyArray<ReadonlyArray<unknown>> = []
) {
  if (!charId) return;
  queryClient.invalidateQueries({
    predicate: (q) => {
      if (!Array.isArray(q.queryKey) || q.queryKey.length === 0) return false;
      if (q.queryKey.includes(charId)) return true;
      const first = q.queryKey[0];
      return (
        typeof first === "string" &&
        (first.startsWith("v3-") || first.startsWith("v4-") || first === "v3") &&
        q.queryKey.length < 2
      );
    },
  });
  for (const key of extraKeys) {
    queryClient.invalidateQueries({ queryKey: key });
  }
}
