import { formatClock } from "./graph";
import { HUB_BY_ID } from "./hubs";
import type { FestiveTrip, SimulationResponse } from "./types";

const REROUTE_HI: Record<string, string> = {
  "preposition-cnb": "23 दिसंबर को कानपुर पहले पहुँचें और 24 दिसंबर की सुरक्षित उड़ान लें",
  "delhi-trunk": "दिल्ली लौटकर CAT III दिल्ली–बेंगलुरु उड़ान लें",
  "atq-dawn": "अमृतसर से भोर से पहले निकलें और मुंबई की देर वाली उड़ान रखें",
  "vns-rail-trunk": "लखनऊ होकर रेल से दिल्ली जाएँ, फिर बेंगलुरु की CAT III उड़ान लें",
  "lko-dawn": "लखनऊ की भोर वाली मेल और कोलकाता की देर वाली उड़ान लें",
  "pat-rajdhani": "राजधानी से दिल्ली जाएँ और अगली शाम मुंबई उड़ें",
};

const HUB_HI: Record<string, string> = {
  DEL: "नई दिल्ली",
  LKO: "लखनऊ",
  CNB: "कानपुर",
  VNS: "वाराणसी",
  AGR: "आगरा",
  JAI: "जयपुर",
  IXC: "चंडीगढ़",
  ATQ: "अमृतसर",
  PAT: "पटना",
  CCU: "कोलकाता",
  BLR: "बेंगलुरु",
  BOM: "मुंबई",
};

export interface FamilyUpdate {
  english: string;
  hindi: string;
  combined: string;
}

export function buildFamilyUpdate(result: SimulationResponse, trip: FestiveTrip): FamilyUpdate {
  const survival = result.trip?.connectionSurvival ?? 0;
  const risk = riskLabel(survival);
  const arrival = expectedArrival(result, "en");
  const arrivalHi = expectedArrival(result, "hi");
  const reroute = result.reroute;
  const route = trip.legs
    .map((leg, index) => (index === 0 ? `${HUB_BY_ID[leg.from].name} → ${HUB_BY_ID[leg.to].name}` : HUB_BY_ID[leg.to].name))
    .join(" → ");
  const routeHi = trip.legs
    .map((leg, index) => (index === 0 ? `${HUB_HI[leg.from]} → ${HUB_HI[leg.to]}` : HUB_HI[leg.to]))
    .join(" → ");

  const english = [
    "FogPulse family update",
    `Trip: ${route} on ${trip.date}.`,
    `Expected arrival: ${arrival}.`,
    `Delay risk: ${risk.english} (${(survival * 100).toFixed(1)}% chance the planned connection holds).`,
    reroute
      ? `Recommended reroute: ${reroute.label}. Connection survival ${(reroute.simulation.connectionSurvival * 100).toFixed(1)}%.`
      : "Recommended reroute: none. The planned trip is the better option.",
    `Fog clock: ${String(result.hourIst).padStart(2, "0")}:00 IST.`,
  ].join("\n");

  const hindi = [
    "FogPulse परिवार संदेश",
    `यात्रा: ${routeHi}, ${trip.date}.`,
    `अनुमानित आगमन: ${arrivalHi}.`,
    `देरी का जोखिम: ${risk.hindi} (योजना वाला कनेक्शन ${(survival * 100).toFixed(1)}% मामलों में बना रहता है).`,
    reroute
      ? `सुझाया गया नया मार्ग: ${REROUTE_HI[reroute.id] ?? reroute.label}. कनेक्शन बचने की संभावना ${(reroute.simulation.connectionSurvival * 100).toFixed(1)}%.`
      : "सुझाया गया नया मार्ग: कोई नहीं. वर्तमान यात्रा बेहतर है.",
    `कोहरे का समय: ${String(result.hourIst).padStart(2, "0")}:00 IST.`,
  ].join("\n");

  return { english, hindi, combined: `${english}\n\n${hindi}` };
}

function expectedArrival(result: SimulationResponse, language: "en" | "hi"): string {
  if (!result.trip) return language === "hi" ? "अभी गणना नहीं हुई" : "not scored yet";
  const planned = `${formatClock(result.trip.plannedArrivalMin)} IST`;
  if (result.trip.connectionSurvival < 0.4) {
    if (language === "hi") {
      return `${planned}, यदि कनेक्शन बना रहे. कोहरे के कारण P50 देरी ${result.trip.delay.p50} मिनट है, इसलिए आगमन अनिश्चित मानें`;
    }
    return `${planned} if the connection holds. The fog cascade P50 delay is ${result.trip.delay.p50} min, so treat arrival as uncertain`;
  }
  const arrivalMin = result.trip.plannedArrivalMin + result.trip.delay.p50;
  if (language === "hi") {
    return `${formatClock(arrivalMin)} IST, जिसमें P50 देरी ${result.trip.delay.p50} मिनट शामिल है`;
  }
  return `${formatClock(arrivalMin)} IST, including the P50 delay of ${result.trip.delay.p50} min`;
}

function riskLabel(survival: number): { english: string; hindi: string } {
  if (survival < 0.4) return { english: "high", hindi: "अधिक" };
  if (survival < 0.75) return { english: "medium", hindi: "मध्यम" };
  return { english: "low", hindi: "कम" };
}
