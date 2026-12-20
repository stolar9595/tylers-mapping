// This circuit breaker is local to one warm server instance. Esri usage and
// billing settings remain authoritative across restarts and multiple replicas.
export function createElevationBudget() {
  let day = -1;
  let attempts = 0;
  let last = -Infinity;
  return function reserve(limit = "30", now = Date.now()) {
    const cap = Number(limit);
    if (!/^\d+$/.test(limit) || !Number.isSafeInteger(cap) || cap === 0)
      throw new Error("Elevation requests are disabled. Check the server limit.");
    const utcDay = Math.floor(now / 86_400_000);
    if (utcDay !== day) {
      attempts = 0;
      day = utcDay;
    }
    if (attempts >= cap)
      throw new Error("Daily elevation request limit reached. Try again after midnight UTC.");
    if (now - last < 10_000) throw new Error("Please wait 10 seconds between elevation requests.");
    last = now;
    attempts++;
  };
}

export const reserveElevation = createElevationBudget();
