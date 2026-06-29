export function fmt(n: number | bigint | null | undefined): string {
  if (n === null || n === undefined) return "0";
  const num = typeof n === "bigint" ? Number(n) : n;
  if (!Number.isFinite(num)) return "0";
  return Math.trunc(num).toLocaleString("en-US");
}
