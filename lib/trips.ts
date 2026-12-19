import type { FestiveTrip, HubId, TripLeg } from "./types";

export const FESTIVE_TRIPS: FestiveTrip[] = [
  {
    id: "del-cnb-blr",
    label: "New Delhi → Kanpur → Bengaluru",
    date: "2026-12-24",
    origin: "DEL",
    destination: "BLR",
    via: "CNB",
    summary: "Christmas Eve run: Vande Bharat into the fog belt, then the single afternoon Kanpur–Bengaluru flight.",
    legs: [
      { from: "DEL", to: "CNB", mode: "rail", serviceId: "VB-22436", transferMin: 0 },
      { from: "CNB", to: "BLR", mode: "flight", serviceId: "6E-2884", transferMin: 90 },
    ],
    alternates: [
      {
        id: "preposition-cnb",
        label: "Pre-position Kanpur on 23 Dec, fly out on a buffered 24 Dec bank",
        rationale:
          "Move the fog-belt rail leg to the night of 23 Dec so a multi-hour Rajdhani delay still leaves an overnight buffer before the Kanpur departure, with a same-day Lucknow recovery if KNU is below minima.",
        legs: [
          { from: "DEL", to: "CNB", mode: "rail", serviceId: "ND-12418", transferMin: 0 },
          { from: "CNB", to: "LKO", mode: "rail", serviceId: "KE-12034", transferMin: 40 },
          { from: "LKO", to: "BLR", mode: "flight", serviceId: "6E-2743", transferMin: 90 },
        ],
      },
      {
        id: "delhi-trunk",
        label: "Return to Delhi and take the CAT III Delhi–Bengaluru trunk",
        rationale:
          "After the Kanpur stop, ride the afternoon Vande Bharat back to Delhi and take the overnight CAT III Delhi–Bengaluru departure. The long buffer absorbs a fog delay that would miss the single Kanpur flight.",
        legs: [
          { from: "DEL", to: "CNB", mode: "rail", serviceId: "ND-12418", transferMin: 0 },
          { from: "CNB", to: "DEL", mode: "rail", serviceId: "VB-22435", transferMin: 45 },
          { from: "DEL", to: "BLR", mode: "flight", serviceId: "6E-6205", transferMin: 150 },
        ],
      },
    ],
  },
  {
    id: "atq-del-bom",
    label: "Amritsar → New Delhi → Mumbai",
    date: "2026-12-25",
    origin: "ATQ",
    destination: "BOM",
    via: "DEL",
    summary: "Christmas Day: Shatabdi across Punjab fog, then a tight Delhi–Mumbai connection.",
    legs: [
      { from: "ATQ", to: "DEL", mode: "rail", serviceId: "SH-12013-R", transferMin: 0 },
      { from: "DEL", to: "BOM", mode: "flight", serviceId: "UK-995", transferMin: 150 },
    ],
    alternates: [
      {
        id: "atq-dawn",
        label: "Leave Amritsar before dawn and keep the late Mumbai bank",
        rationale: "A pre-dawn departure reaches Delhi with enough slack for the afternoon Mumbai flight, and the 23:35 bank recovers a fog delay.",
        legs: [
          { from: "ATQ", to: "DEL", mode: "rail", serviceId: "PB-12460", transferMin: 0 },
          { from: "DEL", to: "BOM", mode: "flight", serviceId: "UK-995", transferMin: 150 },
        ],
      },
    ],
  },
  {
    id: "vns-del-blr",
    label: "Varanasi → New Delhi → Bengaluru",
    date: "2026-12-26",
    origin: "VNS",
    destination: "BLR",
    via: "DEL",
    summary: "Year-end travel out of the eastern fog belt with a Delhi connection.",
    legs: [
      { from: "VNS", to: "DEL", mode: "flight", serviceId: "6E-2181-R", transferMin: 0 },
      { from: "DEL", to: "BLR", mode: "flight", serviceId: "UK-811", transferMin: 80 },
    ],
    alternates: [
      {
        id: "vns-rail-trunk",
        label: "Rail via Lucknow into Delhi, then the CAT III Bengaluru trunk",
        rationale: "Varanasi departures cancel in dense fog. The rail bridge into Delhi keeps a same-day path onto the high-frequency DEL–BLR bank.",
        legs: [
          { from: "VNS", to: "LKO", mode: "rail", serviceId: "VB-22415", transferMin: 0 },
          { from: "LKO", to: "DEL", mode: "rail", serviceId: "ND-12233", transferMin: 40 },
          { from: "DEL", to: "BLR", mode: "flight", serviceId: "AI-507", transferMin: 150 },
        ],
      },
    ],
  },
  {
    id: "lko-del-ccu",
    label: "Lucknow → New Delhi → Kolkata",
    date: "2026-12-31",
    origin: "LKO",
    destination: "CCU",
    via: "DEL",
    summary: "New Year's Eve: Lucknow fog into a Delhi–Kolkata festive connection.",
    legs: [
      { from: "LKO", to: "DEL", mode: "rail", serviceId: "SH-12004L-R", transferMin: 0 },
      { from: "DEL", to: "CCU", mode: "flight", serviceId: "6E-512", transferMin: 150 },
    ],
    alternates: [
      {
        id: "lko-dawn",
        label: "Take the dawn Lucknow mail and the late Kolkata bank",
        rationale: "An earlier arrival in Delhi absorbs fog delay, and the 22:40 Kolkata departure is the recovery bank.",
        legs: [
          { from: "LKO", to: "DEL", mode: "rail", serviceId: "ND-12229", transferMin: 0 },
          { from: "DEL", to: "CCU", mode: "flight", serviceId: "AI-406", transferMin: 150 },
        ],
      },
    ],
  },
  {
    id: "pat-del-bom",
    label: "Patna → New Delhi → Mumbai",
    date: "2027-01-01",
    origin: "PAT",
    destination: "BOM",
    via: "DEL",
    summary: "New Year morning out of Patna, connecting in Delhi for Mumbai.",
    legs: [
      { from: "PAT", to: "DEL", mode: "flight", serviceId: "6E-2291-R", transferMin: 0 },
      { from: "DEL", to: "BOM", mode: "flight", serviceId: "UK-995", transferMin: 80 },
    ],
    alternates: [
      {
        id: "pat-rajdhani",
        label: "Ride the Rajdhani into Delhi and fly Mumbai the next evening",
        rationale: "Patna departures cancel below 200 m. The overnight Rajdhani reaches Delhi with a full day of buffer before the Mumbai trunk.",
        legs: [
          { from: "PAT", to: "DEL", mode: "rail", serviceId: "RJ-12310-R", transferMin: 0 },
          { from: "DEL", to: "BOM", mode: "flight", serviceId: "UK-995", transferMin: 150 },
        ],
      },
    ],
  },
];

export function findTrip(tripId: string | undefined): FestiveTrip | undefined {
  return FESTIVE_TRIPS.find((trip) => trip.id === tripId);
}

export function customTrip(origin: HubId, destination: HubId, via: HubId | undefined, date: string): FestiveTrip {
  const legs: TripLeg[] = via && via !== origin && via !== destination
    ? [
        { from: origin, to: via, mode: "rail", serviceId: "", transferMin: 0 },
        { from: via, to: destination, mode: "flight", serviceId: "", transferMin: 120 },
      ]
    : [{ from: origin, to: destination, mode: origin === "DEL" || destination === "DEL" ? "flight" : "rail", serviceId: "", transferMin: 0 }];

  return {
    id: `custom-${origin}-${via ?? "direct"}-${destination}`,
    label: via ? `${origin} → ${via} → ${destination}` : `${origin} → ${destination}`,
    date,
    origin,
    destination,
    via,
    summary: "Custom festive itinerary assembled from the winter corridor graph.",
    legs,
    alternates: [],
  };
}
