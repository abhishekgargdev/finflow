/**
 * Evaluates whether a UTC timestamp falls inside the user's configured quiet-hours window
 * (handles midnight-crossing windows like 22:00 -> 07:00).
 * Browser-safe (zero Node.js imports).
 */
export function isWithinQuietHours(
  quietHours: { enabled: boolean; start: string; end: string },
  nowUtc: Date,
  timezone = 'Asia/Kolkata',
): boolean {
  if (!quietHours.enabled) return false;

  const parseMinutes = (hhmm: string): number => {
    const [h, m] = hhmm.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };

  let localHour = nowUtc.getUTCHours();
  let localMinute = nowUtc.getUTCMinutes();
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(nowUtc);
    localHour = Number(parts.find((p) => p.type === 'hour')?.value ?? localHour);
    localMinute = Number(parts.find((p) => p.type === 'minute')?.value ?? localMinute);
  } catch {
    // Fallback to UTC if timezone is invalid
  }

  const currentMin = localHour * 60 + localMinute;
  const startMin = parseMinutes(quietHours.start);
  const endMin = parseMinutes(quietHours.end);

  if (startMin === endMin) return false;
  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  return currentMin >= startMin || currentMin < endMin;
}
