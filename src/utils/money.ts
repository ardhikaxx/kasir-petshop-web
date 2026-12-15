// Utilitas uang. Seluruh nominal disimpan sebagai bilangan bulat Rupiah.

export function roundMoney(n: number): number {
  return Math.round(Number.isFinite(n) ? n : 0);
}

export function formatRupiah(n: number | undefined | null, symbol = "Rp"): string {
  const v = roundMoney(n ?? 0);
  const abs = Math.abs(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${v < 0 ? "-" : ""}${symbol}${abs}`;
}

/** Format ringkas untuk sumbu grafik: 1,5 rb / 2,3 jt / 1,2 M */
export function formatCompact(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  const fmt = (v: number, suffix: string) =>
    `${sign}${(Math.round(v * 10) / 10).toString().replace(".", ",")} ${suffix}`;
  if (abs >= 1_000_000_000) return fmt(abs / 1_000_000_000, "M");
  if (abs >= 1_000_000) return fmt(abs / 1_000_000, "jt");
  if (abs >= 1_000) return fmt(abs / 1_000, "rb");
  return `${sign}${abs}`;
}

export function formatNumber(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function formatPercent(n: number, digits = 1): string {
  return `${(Math.round(n * 10 ** digits) / 10 ** digits).toString().replace(".", ",")}%`;
}

export function parseMoneyInput(v: string): number {
  const digits = v.replace(/[^\d]/g, "");
  return digits ? parseInt(digits, 10) : 0;
}

export function marginPercent(sell: number, cost: number): number {
  if (!sell) return 0;
  return ((sell - cost) / sell) * 100;
}
