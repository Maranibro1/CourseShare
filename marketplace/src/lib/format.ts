export function money(cents: number | null | undefined, currency: string): string {
  const value = (Number(cents ?? 0) || 0) / 100;
  try {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency,
      maximumFractionDigits: value % 1 === 0 ? 0 : 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

// Turns what someone typed ("12,000" or "12000.50") into cents, or null if it isn't a positive amount.
export function toCents(input: FormDataEntryValue | null | undefined): number | null {
  if (typeof input !== "string") return null;
  const clean = input.replace(/[,\s]/g, "");
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(clean)) return null;
  const cents = Math.round(Number(clean) * 100);
  return cents > 0 ? cents : null;
}

export function formatDate(d: string | null | undefined): string {
  if (!d) return "";
  const date = new Date(d.length === 10 ? `${d}T00:00:00Z` : d);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: d.length === 10 ? "UTC" : undefined });
}

export function formatDateTime(d: string | null | undefined): string {
  if (!d) return "";
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function dateRange(start: string | null, end: string | null): string {
  if (!start && !end) return "Flexible dates";
  if (start && end && start === end) return formatDate(start);
  return `${start ? formatDate(start) : "Any time"} – ${end ? formatDate(end) : "open"}`;
}

export function timeLeft(deadline: string | null | undefined, now = Date.now()): string {
  if (!deadline) return "";
  const ms = new Date(deadline).getTime() - now;
  if (ms <= 0) return "time is up";
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  if (h >= 24) return `${Math.floor(h / 24)} day${Math.floor(h / 24) === 1 ? "" : "s"} ${h % 24} h left`;
  return `${h} h ${m} min left`;
}
