import type { FogAssessment, FogBand, HubId, WeatherObservation } from "./types";

export interface FogInputs {
  temperatureC: number;
  dewPointC: number;
  humidity: number;
  windKmh: number;
  visibilityM: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Radiation Fog Severity Index (0–100).
 *
 * Winter radiation fog over the Indo-Gangetic plain forms when the surface
 * cools to the dew point under a calm, moist boundary layer. The index blends:
 *  - dew-point depression (T − Td): saturation is the thermodynamic trigger
 *  - 10 m wind: calm air lets the nocturnal inversion trap droplets
 *  - visibility: the operational expression of fog already formed
 *  - relative humidity: a supporting moisture term
 *
 * Visibility uses a log scale so the difference between 50 m and 500 m
 * (CAT III / rail fog-device territory) weighs more than 5 km vs 8 km.
 */
export function radiationFogSeverity(input: FogInputs): Omit<FogAssessment, "hubId"> {
  const dewPointDepressionC = Math.max(0, input.temperatureC - input.dewPointC);
  const depressionTerm = clamp((3.5 - dewPointDepressionC) / 3.5, 0, 1);
  const windTerm = clamp((12 - input.windKmh) / 12, 0, 1);
  const visibility = Math.max(input.visibilityM, 20);
  const visibilityTerm = clamp(Math.log10(10000 / visibility) / Math.log10(10000 / 20), 0, 1);
  const humidityTerm = clamp((input.humidity - 75) / 25, 0, 1);

  const index = Math.round(
    100 * (0.28 * depressionTerm + 0.18 * windTerm + 0.4 * visibilityTerm + 0.14 * humidityTerm),
  );

  const band = fogBand(index);
  return {
    index,
    band,
    dewPointDepressionC: round1(dewPointDepressionC),
    depressionTerm: round3(depressionTerm),
    windTerm: round3(windTerm),
    visibilityTerm: round3(visibilityTerm),
    humidityTerm: round3(humidityTerm),
    label: bandLabel(band),
  };
}

export function fogBand(index: number): FogBand {
  if (index >= 85) return "zero";
  if (index >= 68) return "dense";
  if (index >= 48) return "moderate";
  if (index >= 28) return "mist";
  return "clear";
}

export function bandLabel(band: FogBand): string {
  switch (band) {
    case "zero":
      return "Zero-visibility radiation fog";
    case "dense":
      return "Dense fog";
    case "moderate":
      return "Moderate fog";
    case "mist":
      return "Mist / haze";
    default:
      return "Clear";
  }
}

export function assessHub(observation: WeatherObservation): FogAssessment {
  return {
    hubId: observation.hubId,
    ...radiationFogSeverity(observation),
  };
}

export function severityMap(assessments: FogAssessment[]): Record<HubId, number> {
  return Object.fromEntries(assessments.map((item) => [item.hubId, item.index])) as Record<HubId, number>;
}

/**
 * Apply a user slider (0–100) on top of the physics index.
 * The slider is the displayed severity; physics remains visible in the breakdown.
 */
export function applySeverityOverrides(
  assessments: FogAssessment[],
  overrides: Partial<Record<HubId, number>> | undefined,
): FogAssessment[] {
  if (!overrides) return assessments;
  return assessments.map((assessment) => {
    const override = overrides[assessment.hubId];
    if (override === undefined || Number.isNaN(override)) return assessment;
    const index = Math.round(clamp(override, 0, 100));
    const band = fogBand(index);
    return { ...assessment, index, band, label: bandLabel(band) };
  });
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}
