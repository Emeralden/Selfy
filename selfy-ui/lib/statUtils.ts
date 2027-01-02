export function clampStat(value: number | null | undefined): number {
  return Math.max(0, Math.min(100, value ?? 0));
}
