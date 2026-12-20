import { HUB_BY_ID } from "./hubs";
import type { HubId, WeatherMode, WeatherObservation } from "./types";

/**
 * Radiation-fog intensity over the Indo-Gangetic plain, 0–1.
 * Thickens after midnight, peaks from 04:00 to 08:30 IST, and burns off after 10:30 IST.
 */
const FOG_BELT_CURVE: Array<[number, number]> = [
  [0, 0.7],
  [2, 0.84],
  [4, 1],
  [6.5, 1],
  [8.5, 0.96],
  [10.5, 0.62],
  [12, 0.4],
  [15, 0.28],
  [18, 0.26],
  [21, 0.38],
  [23, 0.58],
  [24, 0.7],
];

const SOUTHERN_CURVE: Array<[number, number]> = [
  [0, 0.22],
  [6, 0.28],
  [10.5, 0.18],
  [16, 0.12],
  [21, 0.16],
  [24, 0.22],
];

export function normalizeHour(hour: number): number {
  if (!Number.isFinite(hour)) return 6;
  return Math.min(23, Math.max(0, Math.round(hour)));
}

export function radiationFogIntensity(hour: number, fogBelt = true): number {
  const h = ((hour % 24) + 24) % 24;
  return interpolate(fogBelt ? FOG_BELT_CURVE : SOUTHERN_CURVE, h);
}

export function currentIstHour(now = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    hourCycle: "h23",
  }).formatToParts(now);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "6");
  return normalizeHour(hour);
}

export function projectObservations(
  observations: WeatherObservation[],
  hour: number,
  mode: WeatherMode,
  nowHour = currentIstHour(),
): WeatherObservation[] {
  const targetHour = normalizeHour(hour);
  return observations.map((observation) => projectOne(observation, targetHour, mode, nowHour));
}

function projectOne(
  observation: WeatherObservation,
  hour: number,
  mode: WeatherMode,
  nowHour: number,
): WeatherObservation {
  const fogBelt = HUB_BY_ID[observation.hubId].fogBelt;
  const peak = mode === "live" ? estimatePeak(observation, nowHour, fogBelt) : observation;
  const intensity = radiationFogIntensity(hour, fogBelt);
  const clearVisibility = fogBelt ? Math.max(peak.visibilityM, 5200) : Math.max(peak.visibilityM, 9000);
  const clearDepression = Math.max(peak.temperatureC - peak.dewPointC, fogBelt ? 4.2 : 6);
  const clearWind = Math.max(peak.windKmh, fogBelt ? 9 : 11);
  const clearHumidity = Math.min(peak.humidity, fogBelt ? 68 : 62);
  const peakDepression = Math.max(0, peak.temperatureC - peak.dewPointC);

  const visibilityM = mix(clearVisibility, peak.visibilityM, intensity);
  const depression = mix(clearDepression, peakDepression, intensity);
  const temperatureC = mix(peak.temperatureC + 6, peak.temperatureC, intensity);
  const dewPointC = temperatureC - depression;
  const windKmh = mix(clearWind, peak.windKmh, intensity);
  const humidity = mix(clearHumidity, peak.humidity, intensity);

  return {
    ...observation,
    temperatureC: round1(temperatureC),
    dewPointC: round1(dewPointC),
    humidity: Math.round(humidity),
    windKmh: round1(windKmh),
    visibilityM: Math.round(visibilityM),
    observedAt: `${String(hour).padStart(2, "0")}:00 IST`,
  };
}

function estimatePeak(observation: WeatherObservation, nowHour: number, fogBelt: boolean): WeatherObservation {
  const nowIntensity = Math.max(radiationFogIntensity(nowHour, fogBelt), 0.2);
  const visibilityM = Math.max(20, observation.visibilityM * nowIntensity);
  const depression = Math.max(0.2, (observation.temperatureC - observation.dewPointC) * nowIntensity);
  return {
    ...observation,
    visibilityM,
    dewPointC: observation.temperatureC - depression,
    windKmh: Math.max(0.4, observation.windKmh * (0.45 + 0.55 * nowIntensity)),
    humidity: Math.min(99, observation.humidity + (1 - nowIntensity) * 8),
  };
}

function interpolate(points: Array<[number, number]>, hour: number): number {
  for (let i = 1; i < points.length; i += 1) {
    const [h1, v1] = points[i - 1];
    const [h2, v2] = points[i];
    if (hour <= h2) {
      const t = (hour - h1) / (h2 - h1);
      return v1 + (v2 - v1) * t;
    }
  }
  return points[points.length - 1][1];
}

function mix(clearValue: number, peakValue: number, intensity: number): number {
  return clearValue + (peakValue - clearValue) * intensity;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function fogBeltMean(indices: Array<{ hubId: HubId; index: number }>): number {
  const belt = indices.filter((item) => HUB_BY_ID[item.hubId].fogBelt);
  if (belt.length === 0) return 0;
  return belt.reduce((sum, item) => sum + item.index, 0) / belt.length;
}

export function safestDepartureWindow(hours: Array<{ hour: number; fogBeltMean: number }>): {
  startHour: number;
  endHour: number;
  label: string;
  meanIndex: number;
} {
  if (hours.length === 0) {
    return { startHour: 13, endHour: 17, label: "13:00–17:00 IST", meanIndex: 0 };
  }
  const best = Math.min(...hours.map((item) => item.fogBeltMean));
  const threshold = best + 6;
  let bestStart = hours[0].hour;
  let bestEnd = hours[0].hour;
  let runStart = hours[0].hour;
  let runLen = 0;
  let bestLen = 0;
  for (const item of hours) {
    if (item.fogBeltMean <= threshold) {
      if (runLen === 0) runStart = item.hour;
      runLen += 1;
      if (runLen > bestLen) {
        bestLen = runLen;
        bestStart = runStart;
        bestEnd = item.hour;
      }
    } else {
      runLen = 0;
    }
  }
  const windowHours = hours.filter((item) => item.hour >= bestStart && item.hour <= bestEnd);
  const meanIndex = windowHours.reduce((sum, item) => sum + item.fogBeltMean, 0) / Math.max(1, windowHours.length);
  return {
    startHour: bestStart,
    endHour: bestEnd,
    label: `${String(bestStart).padStart(2, "0")}:00–${String(bestEnd).padStart(2, "0")}:00 IST`,
    meanIndex: Math.round(meanIndex),
  };
}
