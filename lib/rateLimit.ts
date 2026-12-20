const WINDOW_MS = 60_000;
const MAX_VISITOR_REQUESTS = 40;
const MAX_GLOBAL_REQUESTS = 180;

const visitorHits = new Map<string, number[]>();
let globalHits: number[] = [];

export function allowSimulation(visitorId: string, now = Date.now()): boolean {
  globalHits = globalHits.filter((stamp) => now - stamp < WINDOW_MS);
  if (globalHits.length >= MAX_GLOBAL_REQUESTS) return false;

  const recent = (visitorHits.get(visitorId) ?? []).filter((stamp) => now - stamp < WINDOW_MS);
  if (recent.length >= MAX_VISITOR_REQUESTS) {
    visitorHits.set(visitorId, recent);
    return false;
  }

  recent.push(now);
  visitorHits.set(visitorId, recent);
  globalHits.push(now);
  return true;
}

export function resetSimulationRateLimit(): void {
  visitorHits.clear();
  globalHits = [];
}
