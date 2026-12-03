/** Precision so a sub-cent price like BONK still has a visible scale. */
export function candlePriceFormat(price: number): { type: "price"; precision: number; minMove: number } {
  const abs = Math.abs(price) || 1;
  const precision = abs >= 1000 ? 2 : abs >= 1 ? 3 : Math.min(10, Math.ceil(-Math.log10(abs)) + 3);
  return { type: "price", precision, minMove: 10 ** -precision };
}

export function formatPrice(n: number): string {
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  const v = Math.abs(n);
  if (abs >= 1000) {
    return `${sign}$${v.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  }
  if (abs >= 100) return `${sign}$${v.toFixed(2)}`;
  if (abs >= 1) return `${sign}$${v.toFixed(2)}`;
  if (abs >= 0.01) return `${sign}$${v.toFixed(4)}`;
  if (abs === 0) return "$0";
  return `${sign}$${v.toPrecision(3)}`;
}

export function formatPct(n: number | null | undefined, digits = 1): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const sign = n > 0 ? "+" : n < 0 ? "−" : "";
  return `${sign}${Math.abs(n).toFixed(digits)}%`;
}

export function formatCompact(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const sign = n < 0 ? "−" : "";
  const v = Math.abs(n);
  if (v >= 1e12) return `${sign}$${(v / 1e12).toFixed(2)}T`;
  if (v >= 1e9) return `${sign}$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${sign}$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${sign}$${(v / 1e3).toFixed(1)}K`;
  return `${sign}$${v.toFixed(0)}`;
}

export function formatTokenAmount(n: number): string {
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e12) return `${(n / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  if (abs >= 1) return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return n.toPrecision(3);
}

export function formatMultiple(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${n.toFixed(1)}×`;
}

export function shortWallet(wallet: string): string {
  if (wallet.length <= 12) return wallet;
  return `${wallet.slice(0, 4)}…${wallet.slice(-4)}`;
}

const DATE: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
};

const DATE_TIME: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
  hourCycle: "h23",
};

export function formatDay(ms: number): string {
  return new Date(ms).toLocaleString("en-US", DATE);
}

export function formatStamp(ms: number): string {
  return `${new Date(ms).toLocaleString("en-US", DATE_TIME)} UTC`;
}

export function formatRangeLabel(fromMs: number, toMs: number): string {
  return `${formatDay(fromMs)} – ${formatDay(toMs)} UTC`;
}

export function clsx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
