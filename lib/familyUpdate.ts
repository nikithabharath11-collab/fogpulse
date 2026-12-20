import { HUB_BY_ID } from "./hubs";
import type { FestiveTrip, SimulationResponse, TripSimulation } from "./types";

const REROUTE_HI: Record<string, string> = {
  "preposition-cnb": "23 दिसंबर को कानपुर पहले पहुँचें और अगले दिन सुरक्षित उड़ान लें",
  "delhi-trunk": "दिल्ली लौटकर बेंगलुरु की रात वाली उड़ान लें",
  "atq-dawn": "अमृतसर से भोर से पहले निकलें और मुंबई की देर वाली उड़ान रखें",
  "vns-rail-trunk": "लखनऊ होकर रेल से दिल्ली जाएँ, फिर बेंगलुरु की उड़ान लें",
  "lko-dawn": "लखनऊ की भोर वाली ट्रेन लें और कोलकाता की देर वाली उड़ान रखें",
  "pat-rajdhani": "राजधानी से दिल्ली जाएँ और अगली शाम मुंबई उड़ें",
};

const REROUTE_EN: Record<string, string> = {
  "preposition-cnb": "reach Kanpur on 23 December and take the safer flight the next day",
  "delhi-trunk": "return to Delhi and take the overnight flight to Bengaluru",
  "atq-dawn": "leave Amritsar before dawn and keep the later flight to Mumbai",
  "vns-rail-trunk": "take the train through Lucknow to Delhi, then the flight to Bengaluru",
  "lko-dawn": "take the dawn train from Lucknow and keep the later flight to Kolkata",
  "pat-rajdhani": "take the Rajdhani to Delhi and fly to Mumbai the next evening",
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

const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_HI = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];

export interface FamilyUpdate {
  english: string;
  hindi: string;
  combined: string;
}

export function buildFamilyUpdate(result: SimulationResponse, trip: FestiveTrip): FamilyUpdate {
  const plannedSurvival = result.trip?.connectionSurvival ?? 0;
  const plan = result.reroute?.simulation ?? result.trip;
  const arrival = plan ? friendlyArrival(trip.date, plan) : null;
  const stops = [trip.legs[0]?.from ?? trip.origin, ...trip.legs.map((leg) => leg.to)];
  const via = stops.slice(1, -1).map((hub) => HUB_BY_ID[hub].name);
  const viaHi = stops.slice(1, -1).map((hub) => HUB_HI[hub]);
  const route = `${HUB_BY_ID[stops[0]].name} to ${HUB_BY_ID[stops[stops.length - 1]].name}${via.length ? ` via ${via.join(" and ")}` : ""}`;
  const routeHi = `${HUB_HI[stops[0]]} से ${viaHi.length ? `${viaHi.join(" और ")} होते हुए ` : ""}${HUB_HI[stops[stops.length - 1]]}`;
  const dateEn = friendlyDate(trip.date, 0, "en");
  const dateHi = friendlyDate(trip.date, 0, "hi");
  const riskEn = riskSentence(plannedSurvival, "en");
  const riskHi = riskSentence(plannedSurvival, "hi");
  const reroute = result.reroute;
  const planEn = reroute ? (REROUTE_EN[reroute.id] ?? reroute.label) : "stay with the planned trip";
  const planHi = reroute ? (REROUTE_HI[reroute.id] ?? "सुझाया गया सुरक्षित रास्ता लें") : "योजना वाली यात्रा पर ही रहें";

  const english = [
    "Hi,",
    "",
    `We are travelling ${route} on ${dateEn}.`,
    riskEn,
    reroute
      ? `The safer plan is to ${planEn}.`
      : "We are staying with the planned trip.",
    arrival
      ? `We expect to arrive around ${arrival.en}.`
      : "We will share the arrival time as soon as it is clear.",
    "",
    "We will write again if the time changes.",
  ].join("\n");

  const hindi = [
    "नमस्ते,",
    "",
    `हम ${dateHi} को ${routeHi} जा रहे हैं।`,
    riskHi,
    reroute
      ? `सुरक्षित योजना यह है कि हम ${planHi}।`
      : "हम योजना वाली यात्रा पर ही रहेंगे।",
    arrival
      ? `हमें ${arrival.hi} पहुँचने की उम्मीद है।`
      : "समय साफ़ होते ही पहुँचने का समय बताएँगे।",
    "",
    "समय बदले तो फिर बताएँगे।",
  ].join("\n");

  return { english, hindi, combined: `${english}\n\n${hindi}` };
}

function friendlyArrival(tripDate: string, plan: TripSimulation): { en: string; hi: string } {
  const total = plan.plannedArrivalMin + plan.delay.p50;
  const dayOffset = Math.floor(total / (24 * 60));
  const minuteOfDay = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  return {
    en: `${friendlyClock(minuteOfDay, "en")} IST on ${friendlyDate(tripDate, dayOffset, "en")}`,
    hi: `${friendlyDate(tripDate, dayOffset, "hi")} को ${friendlyClock(minuteOfDay, "hi")}`,
  };
}

function friendlyClock(minuteOfDay: number, language: "en" | "hi"): string {
  const hour24 = Math.floor(minuteOfDay / 60);
  const minute = minuteOfDay % 60;
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const stamp = `${hour12}:${String(minute).padStart(2, "0")}`;
  if (language === "hi") {
    const part = hour24 < 12 ? "सुबह" : hour24 < 17 ? "दोपहर" : hour24 < 21 ? "शाम" : "रात";
    return `${part} लगभग ${stamp} बजे`;
  }
  const part = hour24 < 12 ? "AM" : "PM";
  return `${stamp} ${part}`;
}

function friendlyDate(iso: string, dayOffset: number, language: "en" | "hi"): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, (month || 1) - 1, (day || 1) + dayOffset));
  const months = language === "hi" ? MONTHS_HI : MONTHS_EN;
  return `${date.getUTCDate()} ${months[date.getUTCMonth()]}`;
}

function riskSentence(survival: number, language: "en" | "hi"): string {
  if (survival < 0.4) {
    return language === "hi"
      ? "आज कोहरा बहुत घना है, इसलिए योजना वाला कनेक्शन टूटने की पूरी संभावना है।"
      : "The fog is heavy, so the planned connection is unlikely to hold.";
  }
  if (survival < 0.75) {
    return language === "hi"
      ? "कोहरे की वजह से कनेक्शन छूटने का खतरा है, इसलिए हम समय पर नज़र रख रहे हैं।"
      : "There is a real chance the connection is missed, so we are watching the timing closely.";
  }
  return language === "hi"
    ? "कनेक्शन बनने की संभावना अच्छी है, और देरी का खतरा कम है।"
    : "The connection looks likely to hold, and the delay risk is low.";
}
