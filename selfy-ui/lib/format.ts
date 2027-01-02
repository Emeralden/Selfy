const INR_FORMATTER = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function formatINR(n: number | null | undefined): string {
  const val = Number(n ?? 0);
  return INR_FORMATTER.format(Number.isFinite(val) ? Math.round(val) : 0);
}
