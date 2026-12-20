import { describe, expect, it } from "vitest";
import { projectObservations, radiationFogIntensity, safestDepartureWindow } from "../lib/diurnalFog";
import { assessHub } from "../lib/fogPhysics";
import { SEVERE_COLD_WAVE, fallbackObservations } from "../lib/weather";

describe("diurnal radiation fog curve", () => {
  it("thickens after midnight and peaks between 04:00 and 08:30 IST", () => {
    expect(radiationFogIntensity(2)).toBeGreaterThan(radiationFogIntensity(0));
    expect(radiationFogIntensity(4)).toBeGreaterThan(radiationFogIntensity(2));
    expect(radiationFogIntensity(6)).toBeGreaterThanOrEqual(radiationFogIntensity(4));
    expect(radiationFogIntensity(8)).toBeGreaterThan(0.9);
    expect(radiationFogIntensity(6)).toBeGreaterThan(radiationFogIntensity(12));
  });

  it("burns fog off after 10:30 IST", () => {
    expect(radiationFogIntensity(12)).toBeLessThan(radiationFogIntensity(10));
    expect(radiationFogIntensity(16)).toBeLessThan(radiationFogIntensity(10.5));
    expect(radiationFogIntensity(16)).toBeLessThan(0.35);
  });

  it("lifts Kanpur visibility and lowers the fog index by late afternoon", () => {
    const peak = fallbackObservations(SEVERE_COLD_WAVE, "severe-injection");
    const dawn = projectObservations(peak, 6, "severe");
    const afternoon = projectObservations(peak, 16, "severe");
    const kanpurDawn = dawn.find((item) => item.hubId === "CNB")!;
    const kanpurAfternoon = afternoon.find((item) => item.hubId === "CNB")!;
    expect(kanpurDawn.visibilityM).toBeLessThan(50);
    expect(kanpurAfternoon.visibilityM).toBeGreaterThan(kanpurDawn.visibilityM + 1000);
    expect(assessHub(kanpurAfternoon).index).toBeLessThan(assessHub(kanpurDawn).index - 20);
  });

  it("places the safest departure window after the morning burn-off", () => {
    const hours = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      fogBeltMean: Math.round(radiationFogIntensity(hour) * 100),
    }));
    const window = safestDepartureWindow(hours);
    expect(window.startHour).toBeGreaterThanOrEqual(12);
    expect(window.endHour).toBeLessThanOrEqual(20);
  });
});
