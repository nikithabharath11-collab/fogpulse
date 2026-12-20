import { HUBS } from "./hubs";
import type { HubId, WeatherMode, WeatherObservation } from "./types";

/** Realistic 20 December cold-wave telemetry used when Open-Meteo is unreachable. */
export const FALLBACK_DEC20: Record<HubId, Omit<WeatherObservation, "hubId" | "observedAt" | "source">> = {
  DEL: { temperatureC: 8.2, dewPointC: 7.4, humidity: 94, windKmh: 2.1, visibilityM: 80 },
  LKO: { temperatureC: 7.1, dewPointC: 6.5, humidity: 96, windKmh: 1.4, visibilityM: 50 },
  CNB: { temperatureC: 7.8, dewPointC: 7.0, humidity: 95, windKmh: 1.8, visibilityM: 60 },
  VNS: { temperatureC: 9.0, dewPointC: 8.1, humidity: 93, windKmh: 2.4, visibilityM: 120 },
  AGR: { temperatureC: 8.5, dewPointC: 7.6, humidity: 94, windKmh: 2.0, visibilityM: 90 },
  JAI: { temperatureC: 10.2, dewPointC: 7.8, humidity: 85, windKmh: 3.5, visibilityM: 400 },
  IXC: { temperatureC: 6.4, dewPointC: 5.6, humidity: 95, windKmh: 1.6, visibilityM: 70 },
  ATQ: { temperatureC: 5.8, dewPointC: 5.1, humidity: 96, windKmh: 1.2, visibilityM: 40 },
  PAT: { temperatureC: 10.5, dewPointC: 9.6, humidity: 93, windKmh: 2.2, visibilityM: 150 },
  CCU: { temperatureC: 14.0, dewPointC: 12.5, humidity: 88, windKmh: 4.0, visibilityM: 1800 },
  BLR: { temperatureC: 18.5, dewPointC: 12.0, humidity: 65, windKmh: 8.0, visibilityM: 8000 },
  BOM: { temperatureC: 22.0, dewPointC: 16.0, humidity: 70, windKmh: 10.0, visibilityM: 6000 },
};

/** Injected severe North India cold wave: fog-belt visibility under 50 m. */
export const SEVERE_COLD_WAVE: Record<HubId, Omit<WeatherObservation, "hubId" | "observedAt" | "source">> = {
  DEL: { temperatureC: 6.4, dewPointC: 6.1, humidity: 98, windKmh: 1.1, visibilityM: 35 },
  LKO: { temperatureC: 5.9, dewPointC: 5.7, humidity: 99, windKmh: 0.8, visibilityM: 25 },
  CNB: { temperatureC: 6.1, dewPointC: 5.9, humidity: 98, windKmh: 0.9, visibilityM: 30 },
  VNS: { temperatureC: 7.0, dewPointC: 6.7, humidity: 97, windKmh: 1.2, visibilityM: 40 },
  AGR: { temperatureC: 6.6, dewPointC: 6.3, humidity: 98, windKmh: 1.0, visibilityM: 30 },
  JAI: { temperatureC: 7.4, dewPointC: 6.8, humidity: 96, windKmh: 1.6, visibilityM: 45 },
  IXC: { temperatureC: 4.8, dewPointC: 4.5, humidity: 98, windKmh: 0.7, visibilityM: 20 },
  ATQ: { temperatureC: 4.2, dewPointC: 4.0, humidity: 99, windKmh: 0.6, visibilityM: 20 },
  PAT: { temperatureC: 8.1, dewPointC: 7.8, humidity: 97, windKmh: 1.3, visibilityM: 40 },
  CCU: { temperatureC: 13.2, dewPointC: 12.4, humidity: 92, windKmh: 3.2, visibilityM: 900 },
  BLR: { temperatureC: 17.8, dewPointC: 11.4, humidity: 64, windKmh: 7.5, visibilityM: 7500 },
  BOM: { temperatureC: 21.4, dewPointC: 15.2, humidity: 68, windKmh: 9.4, visibilityM: 5500 },
};

const OPEN_METEO = "https://api.open-meteo.com/v1/forecast";

interface CacheEntry {
  at: number;
  observations: WeatherObservation[];
  source: string;
}

let liveCache: CacheEntry | null = null;

export function fallbackObservations(
  table: typeof FALLBACK_DEC20,
  source: WeatherObservation["source"],
  observedAt = "2026-12-20T02:30:00+05:30",
): WeatherObservation[] {
  return HUBS.map((hub) => ({
    hubId: hub.id,
    ...table[hub.id],
    observedAt,
    source,
  }));
}

export async function loadWeather(mode: WeatherMode): Promise<{ observations: WeatherObservation[]; source: string; fallback: boolean }> {
  if (mode === "fallback") {
    return {
      observations: fallbackObservations(FALLBACK_DEC20, "fallback-dec20"),
      source: "Dec 20 cold-wave fallback telemetry",
      fallback: true,
    };
  }
  if (mode === "severe") {
    return {
      observations: fallbackObservations(SEVERE_COLD_WAVE, "severe-injection", new Date().toISOString()),
      source: "Injected severe North India cold wave (visibility < 50 m)",
      fallback: false,
    };
  }

  if (liveCache && Date.now() - liveCache.at < 5 * 60 * 1000) {
    return { observations: liveCache.observations, source: liveCache.source, fallback: false };
  }

  try {
    const observations = await fetchOpenMeteo();
    const source = "Open-Meteo live visibility, dew point, humidity, and wind";
    liveCache = { at: Date.now(), observations, source };
    return { observations, source, fallback: false };
  } catch {
    return {
      observations: fallbackObservations(FALLBACK_DEC20, "fallback-dec20"),
      source: "Open-Meteo unreachable — using Dec 20 cold-wave fallback telemetry",
      fallback: true,
    };
  }
}

async function fetchOpenMeteo(): Promise<WeatherObservation[]> {
  const latitude = HUBS.map((hub) => hub.lat).join(",");
  const longitude = HUBS.map((hub) => hub.lon).join(",");
  const url =
    `${OPEN_METEO}?latitude=${latitude}&longitude=${longitude}` +
    "&current=temperature_2m,relative_humidity_2m,dew_point_2m,wind_speed_10m,visibility" +
    "&timezone=Asia%2FKolkata&wind_speed_unit=kmh";

  const response = await fetch(url, { signal: AbortSignal.timeout(7000), cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Open-Meteo HTTP ${response.status}`);
  }
  const payload = (await response.json()) as OpenMeteoPoint | OpenMeteoPoint[];
  const points = Array.isArray(payload) ? payload : [payload];
  if (points.length !== HUBS.length) {
    throw new Error("Open-Meteo returned an unexpected hub count");
  }

  return HUBS.map((hub, index) => {
    const current = points[index]?.current;
    if (!current) throw new Error(`Missing Open-Meteo current block for ${hub.id}`);
    const fallback = FALLBACK_DEC20[hub.id];
    return {
      hubId: hub.id,
      temperatureC: numberOr(current.temperature_2m, fallback.temperatureC),
      dewPointC: numberOr(current.dew_point_2m, fallback.dewPointC),
      humidity: numberOr(current.relative_humidity_2m, fallback.humidity),
      windKmh: numberOr(current.wind_speed_10m, fallback.windKmh),
      visibilityM: numberOr(current.visibility, fallback.visibilityM),
      observedAt: current.time ?? new Date().toISOString(),
      source: "open-meteo",
    };
  });
}

interface OpenMeteoPoint {
  current?: {
    time?: string;
    temperature_2m?: number;
    relative_humidity_2m?: number;
    dew_point_2m?: number;
    wind_speed_10m?: number;
    visibility?: number;
  };
}

function numberOr(value: number | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}
