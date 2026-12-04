const relativeTime = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

const day = 24 * 60 * 60;
const units = [
  ['year', 365 * day],
  ['month', 30 * day],
  ['week', 7 * day],
  ['day', day],
  ['hour', 60 * 60],
  ['minute', 60],
] as const;

export function formatRelativeCommentTime(time: Date, now = Date.now()): string | null {
  const seconds = (time.getTime() - now) / 1000;
  if (!Number.isFinite(seconds)) return null;

  for (const [unit, duration] of units) {
    if (Math.abs(seconds) >= duration) {
      return relativeTime.format(Math.trunc(seconds / duration), unit);
    }
  }
  return relativeTime.format(0, 'second');
}
