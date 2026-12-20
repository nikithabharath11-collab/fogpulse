const WINDOW_MS = 60_000;
const MAX_REQUESTS = 40;

const hits = new Map<string, number[]>();

export function allowSimulation(clientKey: string, now = Date.now()): boolean {
  const recent = (hits.get(clientKey) ?? []).filter((stamp) => now - stamp < WINDOW_MS);
  if (recent.length >= MAX_REQUESTS) {
    hits.set(clientKey, recent);
    return false;
  }
  recent.push(now);
  hits.set(clientKey, recent);
  return true;
}

export function resetSimulationRateLimit(): void {
  hits.clear();
}

export function simulationClientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "local";
}
