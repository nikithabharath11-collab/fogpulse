import { describe, expect, it } from "vitest";
import { applySeverityOverrides, assessHub, fogBand, radiationFogSeverity } from "../lib/fogPhysics";
import { FALLBACK_DEC20, SEVERE_COLD_WAVE, fallbackObservations } from "../lib/weather";

describe("radiation fog severity", () => {
  it("scores calm, saturated, near-zero visibility air as zero-visibility fog", () => {
    const result = radiationFogSeverity({
      temperatureC: 6.1,
      dewPointC: 5.9,
      humidity: 98,
      windKmh: 0.9,
      visibilityM: 30,
    });
    expect(result.dewPointDepressionC).toBeLessThan(0.5);
    expect(result.index).toBeGreaterThanOrEqual(85);
    expect(result.band).toBe("zero");
  });

  it("scores a dry, breezy, high-visibility afternoon as clear", () => {
    const result = radiationFogSeverity({
      temperatureC: 22,
      dewPointC: 12,
      humidity: 55,
      windKmh: 14,
      visibilityM: 9000,
    });
    expect(result.index).toBeLessThan(25);
    expect(result.band).toBe("clear");
  });

  it("ranks the Dec 20 fog belt above Bengaluru and Mumbai", () => {
    const observations = fallbackObservations(FALLBACK_DEC20, "fallback-dec20");
    const fog = observations.map(assessHub);
    const kanpur = fog.find((item) => item.hubId === "CNB");
    const bengaluru = fog.find((item) => item.hubId === "BLR");
    const mumbai = fog.find((item) => item.hubId === "BOM");
    expect(kanpur && bengaluru && mumbai).toBeTruthy();
    expect(kanpur!.index).toBeGreaterThan(bengaluru!.index + 30);
    expect(kanpur!.index).toBeGreaterThan(mumbai!.index + 30);
  });

  it("pushes every fog-belt hub into severe fog under the cold-wave injection", () => {
    const observations = fallbackObservations(SEVERE_COLD_WAVE, "severe-injection");
    for (const observation of observations) {
      if (observation.hubId === "BLR" || observation.hubId === "BOM" || observation.hubId === "CCU") continue;
      expect(observation.visibilityM).toBeLessThan(50);
      expect(assessHub(observation).index).toBeGreaterThanOrEqual(80);
    }
  });

  it("lets a hub slider override the displayed severity band", () => {
    const fog = fallbackObservations(FALLBACK_DEC20, "fallback-dec20").map(assessHub);
    const overridden = applySeverityOverrides(fog, { BLR: 92 });
    const bengaluru = overridden.find((item) => item.hubId === "BLR");
    expect(bengaluru?.index).toBe(92);
    expect(bengaluru?.band).toBe("zero");
    expect(fogBand(10)).toBe("clear");
  });
});
