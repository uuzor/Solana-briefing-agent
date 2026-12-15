import { format } from "date-fns";

/** First letter of every word, upper-cased; "?" when there is nothing to show. */
export function getInitials(name: string): string {
  if (!name) return "?";
  const letters = name
    .trim()
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .join("");
  return letters.toUpperCase() || "?";
}

interface CurrencyOptions {
  currency?: string;
  locale?: string;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
  /** Shorthand for whole units: overrides both fraction-digit options with 0. */
  noDecimals?: boolean;
}

export function formatCurrency(
  amount: number,
  { currency = "USD", locale = "en-US", noDecimals = false, ...digits }: CurrencyOptions = {},
) {
  const fraction = noDecimals ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : digits;
  return new Intl.NumberFormat(locale, { style: "currency", currency, ...fraction }).format(amount);
}

/**
 * Every date a person reads goes through here, so the product speaks one dialect:
 * month first, short month names, 12-hour time. Machine formats (ISO, input values)
 * keep using date-fns directly.
 */
const DATE_STYLES = {
  /** Sep 15 */
  short: "MMM d",
  /** Sep 15, 2026 */
  long: "MMM d, yyyy",
  /** 9:42 AM */
  time: "h:mm a",
  /** Sep 15, 9:42 AM */
  dateTime: "MMM d, h:mm a",
  /** Sep 15, 2026, 9:42 AM */
  dateTimeLong: "MMM d, yyyy, h:mm a",
  /** Tue, Sep 15 */
  weekday: "EEE, MMM d",
  /** Tue, Sep 15 · 9:42 AM */
  weekdayTime: "EEE, MMM d · h:mm a",
  /** Tuesday, September 15 */
  weekdayLong: "EEEE, MMMM d",
  /** Tuesday, September 15, 2026 */
  weekdayLongYear: "EEEE, MMMM d, yyyy",
  /** Sep (chart axes) */
  month: "MMM",
  /** Sep '26 (chart axes spanning years) */
  monthYear: "MMM ''yy",
  /** Sep 2026 */
  monthAndYear: "MMM yyyy",
  /** September 2026 */
  monthLong: "MMMM yyyy",
} as const;

export type DateStyle = keyof typeof DATE_STYLES;

export function formatDate(date: Date | number, style: DateStyle = "short") {
  return format(date, DATE_STYLES[style]);
}

/** "Sep 13 – 19, 2026", "Aug 17 – Sep 15, 2026", "Dec 28, 2026 – Jan 3, 2027". */
export function formatDateRange(from: Date, to: Date) {
  if (from.getFullYear() !== to.getFullYear()) return `${formatDate(from, "long")} – ${formatDate(to, "long")}`;
  if (from.getMonth() !== to.getMonth()) return `${formatDate(from)} – ${formatDate(to, "long")}`;
  return `${formatDate(from)} – ${format(to, "d, yyyy")}`;
}
