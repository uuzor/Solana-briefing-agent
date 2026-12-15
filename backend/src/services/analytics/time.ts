export interface LocalParts {
  date: string;
  hour: number;
  minute: number;
  weekday: number;
}

const WEEKDAYS: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let found = formatters.get(timeZone);
  if (!found) {
    found = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      weekday: 'short',
      hour12: false,
    });
    formatters.set(timeZone, found);
  }
  return found;
}

export function localParts(epochSec: number, timeZone: string): LocalParts {
  const parts = formatter(timeZone).formatToParts(new Date(epochSec * 1000));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  const hour = Number(get('hour')) % 24;
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    hour,
    minute: Number(get('minute')),
    weekday: WEEKDAYS[get('weekday')] ?? 0,
  };
}

export function minuteOfDay(epochSec: number, timeZone: string): number {
  const parts = localParts(epochSec, timeZone);
  return parts.hour * 60 + parts.minute;
}

export function localDate(epochSec: number, timeZone: string): string {
  return localParts(epochSec, timeZone).date;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    formatter(timeZone);
    return true;
  } catch {
    return false;
  }
}
