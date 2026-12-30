const TIME_ZONE = "America/New_York";

export function newYorkDayBounds(now = new Date()) {
  const dateKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const start = zonedMidnight(dateKey);
  const end = zonedMidnight(addCalendarDay(dateKey));
  return { dateKey, start, end };
}

export function newYorkDateKey(now = new Date()) {
  return newYorkDayBounds(now).dateKey;
}

export function newYorkMonthStart(now = new Date()) {
  return `${newYorkDateKey(now).slice(0, 8)}01`;
}

export function newYorkWeekStart(now = new Date()) {
  const [year, month, day] = newYorkDateKey(now).split("-").map(Number);
  const monday = new Date(Date.UTC(year, month - 1, day));
  // getUTCDay() is 0 on Sunday, which belongs to the week that began six days earlier.
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return monday.toISOString().slice(0, 10);
}

export function isNewYorkDateKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function newYorkRangeBounds(startKey: string, endKey: string) {
  return { start: zonedMidnight(startKey), end: zonedMidnight(addCalendarDay(endKey)) };
}

export function newYorkDateKeyLabel(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function newYorkDateLabel(now = new Date()) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(now);
}

function zonedMidnight(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const utcMidnight = Date.UTC(year, month - 1, day);
  const offset = timeZoneOffsetMs(new Date(utcMidnight));
  let start = utcMidnight - offset;
  const corrected = timeZoneOffsetMs(new Date(start));
  if (corrected !== offset) start = utcMidnight - corrected;
  return new Date(start);
}

function addCalendarDay(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day));
  next.setUTCDate(next.getUTCDate() + 1);
  const nextYear = next.getUTCFullYear();
  const nextMonth = String(next.getUTCMonth() + 1).padStart(2, "0");
  const nextDay = String(next.getUTCDate()).padStart(2, "0");
  return `${nextYear}-${nextMonth}-${nextDay}`;
}

function timeZoneOffsetMs(instant: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  let year = value("year");
  let month = value("month");
  let day = value("day");
  let hour = value("hour");
  if (hour === 24) {
    hour = 0;
    const shifted = new Date(Date.UTC(year, month - 1, day));
    shifted.setUTCDate(shifted.getUTCDate() + 1);
    year = shifted.getUTCFullYear();
    month = shifted.getUTCMonth() + 1;
    day = shifted.getUTCDate();
  }
  const zonedAsUtc = Date.UTC(year, month - 1, day, hour, value("minute"), value("second"));
  return zonedAsUtc - instant.getTime();
}
