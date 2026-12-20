import type { Corridor, HubId, Service, TravelMode } from "./types";

interface CorridorSeed {
  from: HubId;
  to: HubId;
  mode: TravelMode;
  name: string;
  services: Array<{ id: string; name: string; dep: string; arr: string; dayOffset?: number }>;
}

function minutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function corridorId(from: HubId, to: HubId, mode: TravelMode): string {
  return `${mode}:${from}-${to}`;
}

function expand(seed: CorridorSeed): Corridor[] {
  const forwardServices: Service[] = seed.services.map((service) => ({
    id: service.id,
    name: service.name,
    mode: seed.mode,
    from: seed.from,
    to: seed.to,
    depMin: minutes(service.dep),
    arrMin: minutes(service.arr),
    dayOffset: service.dayOffset ?? (minutes(service.arr) < minutes(service.dep) ? 1 : 0),
  }));

  const reverseServices: Service[] = seed.services.map((service, index) => {
    const duration = durationOf(forwardServices[index]);
    const depMin = (forwardServices[index].depMin + 45) % (24 * 60);
    const arrMin = (depMin + duration) % (24 * 60);
    return {
      id: `${service.id}-R`,
      name: `${service.name} (return)`,
      mode: seed.mode,
      from: seed.to,
      to: seed.from,
      depMin,
      arrMin,
      dayOffset: depMin + duration >= 24 * 60 ? 1 : 0,
    };
  });

  return [
    {
      id: corridorId(seed.from, seed.to, seed.mode),
      from: seed.from,
      to: seed.to,
      mode: seed.mode,
      name: seed.name,
      services: forwardServices,
    },
    {
      id: corridorId(seed.to, seed.from, seed.mode),
      from: seed.to,
      to: seed.from,
      mode: seed.mode,
      name: seed.name,
      services: reverseServices,
    },
  ];
}

export function durationOf(service: Service): number {
  return service.arrMin + service.dayOffset * 24 * 60 - service.depMin;
}

const SEEDS: CorridorSeed[] = [
  {
    from: "DEL",
    to: "CNB",
    mode: "rail",
    name: "Vande Bharat / Kanpur corridor",
    services: [
      { id: "VB-22436", name: "22436 Vande Bharat", dep: "06:00", arr: "11:10" },
      { id: "SH-12004", name: "12004 Lucknow Swarna Shatabdi", dep: "06:10", arr: "11:20" },
      { id: "RJ-12302", name: "12302 Howrah Rajdhani", dep: "16:50", arr: "21:32" },
      { id: "ND-12418", name: "12418 Prayagraj Express", dep: "22:10", arr: "04:55", dayOffset: 1 },
    ],
  },
  {
    from: "DEL",
    to: "LKO",
    mode: "rail",
    name: "Lucknow Mail corridor",
    services: [
      { id: "SH-12004L", name: "12004 Swarna Shatabdi", dep: "06:10", arr: "12:40" },
      { id: "LM-12230", name: "12230 Lucknow Mail", dep: "22:00", arr: "06:40", dayOffset: 1 },
    ],
  },
  {
    from: "DEL",
    to: "AGR",
    mode: "rail",
    name: "Gatimaan corridor",
    services: [
      { id: "GT-12050", name: "12050 Gatimaan Express", dep: "08:10", arr: "09:50" },
      { id: "VB-20172", name: "20172 Vande Bharat", dep: "06:00", arr: "07:40" },
    ],
  },
  {
    from: "DEL",
    to: "JAI",
    mode: "rail",
    name: "Jaipur Vande Bharat corridor",
    services: [
      { id: "VB-20978", name: "20978 Ajmer Vande Bharat", dep: "06:10", arr: "10:05" },
      { id: "SH-12015", name: "12015 Ajmer Shatabdi", dep: "06:05", arr: "10:40" },
    ],
  },
  {
    from: "DEL",
    to: "IXC",
    mode: "rail",
    name: "Chandigarh Shatabdi corridor",
    services: [
      { id: "SH-12005", name: "12005 Kalka Shatabdi", dep: "07:40", arr: "10:50" },
      { id: "VB-22447", name: "22447 Vande Bharat", dep: "07:00", arr: "10:05" },
    ],
  },
  {
    from: "DEL",
    to: "ATQ",
    mode: "rail",
    name: "Amritsar Shatabdi corridor",
    services: [
      { id: "SH-12013", name: "12013 Amritsar Shatabdi", dep: "07:20", arr: "13:25" },
      { id: "SH-12029", name: "12029 Swarna Shatabdi", dep: "07:20", arr: "13:30" },
    ],
  },
  {
    from: "CNB",
    to: "LKO",
    mode: "rail",
    name: "Kanpur–Lucknow hop",
    services: [
      { id: "KE-12034", name: "12034 Kanpur–Lucknow", dep: "12:15", arr: "13:40" },
      { id: "KE-14218", name: "14218 Unchahar Express", dep: "18:40", arr: "20:15" },
    ],
  },
  {
    from: "AGR",
    to: "CNB",
    mode: "rail",
    name: "Agra–Kanpur chord",
    services: [{ id: "AG-12180", name: "12180 Intercity", dep: "13:20", arr: "16:10" }],
  },
  {
    from: "LKO",
    to: "VNS",
    mode: "rail",
    name: "Lucknow–Varanasi corridor",
    services: [
      { id: "VB-22416", name: "22416 Vande Bharat", dep: "15:10", arr: "19:05" },
      { id: "LN-14208", name: "14208 Padmavat Express", dep: "21:10", arr: "03:40", dayOffset: 1 },
    ],
  },
  {
    from: "CNB",
    to: "VNS",
    mode: "rail",
    name: "Kanpur–Varanasi corridor",
    services: [{ id: "CN-12562", name: "12562 Swatantrata Senani", dep: "12:40", arr: "18:10" }],
  },
  {
    from: "VNS",
    to: "PAT",
    mode: "rail",
    name: "Varanasi–Patna corridor",
    services: [{ id: "VP-15128", name: "15128 Kashi Vishwanath", dep: "16:20", arr: "21:05" }],
  },
  {
    from: "PAT",
    to: "CCU",
    mode: "rail",
    name: "Patna–Howrah corridor",
    services: [
      { id: "RJ-12306", name: "12306 Rajdhani", dep: "19:40", arr: "05:05", dayOffset: 1 },
      { id: "PN-12368", name: "12368 Vikramshila", dep: "13:15", arr: "21:50" },
    ],
  },
  {
    from: "DEL",
    to: "PAT",
    mode: "rail",
    name: "Delhi–Patna Rajdhani corridor",
    services: [{ id: "RJ-12310", name: "12310 Rajendra Nagar Rajdhani", dep: "17:05", arr: "05:40", dayOffset: 1 }],
  },
  {
    from: "IXC",
    to: "ATQ",
    mode: "rail",
    name: "Chandigarh–Amritsar chord",
    services: [{ id: "CA-14632", name: "14632 Intercity", dep: "14:10", arr: "18:40" }],
  },
  {
    from: "LKO",
    to: "PAT",
    mode: "rail",
    name: "Lucknow–Patna corridor",
    services: [{ id: "LP-12528", name: "12528 Rapti Sagar", dep: "19:15", arr: "04:50", dayOffset: 1 }],
  },
  {
    from: "DEL",
    to: "BLR",
    mode: "flight",
    name: "Delhi–Bengaluru trunk",
    services: [
      { id: "6E-2134", name: "6E 2134 DEL–BLR", dep: "07:15", arr: "10:05" },
      { id: "AI-507", name: "AI 507 DEL–BLR", dep: "11:00", arr: "13:50" },
      { id: "UK-811", name: "UK 811 DEL–BLR", dep: "16:40", arr: "19:30" },
      { id: "6E-6082", name: "6E 6082 DEL–BLR", dep: "21:15", arr: "00:05", dayOffset: 1 },
      { id: "6E-6199", name: "6E 6199 DEL–BLR late bank", dep: "23:55", arr: "02:40", dayOffset: 1 },
      { id: "6E-6205", name: "6E 6205 DEL–BLR overnight recovery", dep: "01:40", arr: "04:25", dayOffset: 0 },
    ],
  },
  {
    from: "DEL",
    to: "BOM",
    mode: "flight",
    name: "Delhi–Mumbai trunk",
    services: [
      { id: "6E-201", name: "6E 201 DEL–BOM", dep: "08:00", arr: "10:10" },
      { id: "AI-665", name: "AI 665 DEL–BOM", dep: "14:20", arr: "16:30" },
      { id: "UK-995", name: "UK 995 DEL–BOM", dep: "20:10", arr: "22:20" },
      { id: "6E-889", name: "6E 889 DEL–BOM late bank", dep: "23:35", arr: "01:45", dayOffset: 1 },
    ],
  },
  {
    from: "DEL",
    to: "CCU",
    mode: "flight",
    name: "Delhi–Kolkata trunk",
    services: [
      { id: "AI-402", name: "AI 402 DEL–CCU", dep: "09:10", arr: "11:25" },
      { id: "6E-512", name: "6E 512 DEL–CCU", dep: "18:05", arr: "20:20" },
      { id: "AI-406", name: "AI 406 DEL–CCU late bank", dep: "22:40", arr: "00:55", dayOffset: 1 },
    ],
  },
  {
    from: "DEL",
    to: "LKO",
    mode: "flight",
    name: "Delhi–Lucknow shuttle",
    services: [
      { id: "6E-2011", name: "6E 2011 DEL–LKO", dep: "09:40", arr: "10:50" },
      { id: "AI-411", name: "AI 411 DEL–LKO", dep: "17:30", arr: "18:40" },
    ],
  },
  {
    from: "DEL",
    to: "VNS",
    mode: "flight",
    name: "Delhi–Varanasi shuttle",
    services: [{ id: "6E-2181", name: "6E 2181 DEL–VNS", dep: "10:20", arr: "11:40" }],
  },
  {
    from: "DEL",
    to: "PAT",
    mode: "flight",
    name: "Delhi–Patna shuttle",
    services: [{ id: "6E-2291", name: "6E 2291 DEL–PAT", dep: "12:05", arr: "13:40" }],
  },
  {
    from: "DEL",
    to: "JAI",
    mode: "flight",
    name: "Delhi–Jaipur shuttle",
    services: [{ id: "6E-741", name: "6E 741 DEL–JAI", dep: "11:15", arr: "12:10" }],
  },
  {
    from: "DEL",
    to: "ATQ",
    mode: "flight",
    name: "Delhi–Amritsar shuttle",
    services: [{ id: "AI-469", name: "AI 469 DEL–ATQ", dep: "13:00", arr: "14:15" }],
  },
  {
    from: "DEL",
    to: "IXC",
    mode: "flight",
    name: "Delhi–Chandigarh shuttle",
    services: [{ id: "AI-471", name: "AI 471 DEL–IXC", dep: "15:40", arr: "16:35" }],
  },
  {
    from: "BOM",
    to: "BLR",
    mode: "flight",
    name: "Mumbai–Bengaluru trunk",
    services: [
      { id: "6E-531", name: "6E 531 BOM–BLR", dep: "12:40", arr: "14:25" },
      { id: "AI-639", name: "AI 639 BOM–BLR", dep: "18:10", arr: "19:55" },
      { id: "UK-852", name: "UK 852 BOM–BLR", dep: "21:30", arr: "23:15" },
    ],
  },
  {
    from: "CCU",
    to: "BLR",
    mode: "flight",
    name: "Kolkata–Bengaluru trunk",
    services: [{ id: "6E-611", name: "6E 611 CCU–BLR", dep: "14:50", arr: "17:25" }],
  },
  {
    from: "LKO",
    to: "BLR",
    mode: "flight",
    name: "Lucknow–Bengaluru festive",
    services: [
      { id: "6E-2741", name: "6E 2741 LKO–BLR", dep: "14:10", arr: "16:40" },
      { id: "6E-2743", name: "6E 2743 LKO–BLR", dep: "20:25", arr: "22:55" },
    ],
  },
  {
    from: "CNB",
    to: "BLR",
    mode: "flight",
    name: "Kanpur–Bengaluru festive",
    services: [{ id: "6E-2884", name: "6E 2884 KNU–BLR", dep: "13:30", arr: "15:50" }],
  },
  {
    from: "JAI",
    to: "BOM",
    mode: "flight",
    name: "Jaipur–Mumbai festive",
    services: [{ id: "6E-455", name: "6E 455 JAI–BOM", dep: "16:20", arr: "18:05" }],
  },
  {
    from: "PAT",
    to: "BLR",
    mode: "flight",
    name: "Patna–Bengaluru festive",
    services: [{ id: "6E-2910", name: "6E 2910 PAT–BLR", dep: "15:05", arr: "17:40" }],
  },
];

export const CORRIDORS: Corridor[] = SEEDS.flatMap(expand);

// Extra festive return banks that the symmetric reverse generator does not invent.
appendServices("ATQ", "DEL", "rail", [
  { id: "PB-12460", name: "12460 Amritsar dawn express", mode: "rail", from: "ATQ", to: "DEL", depMin: 4 * 60 + 40, arrMin: 11 * 60 + 10, dayOffset: 0 },
]);
appendServices("LKO", "DEL", "rail", [
  { id: "ND-12229", name: "12229 Lucknow dawn mail", mode: "rail", from: "LKO", to: "DEL", depMin: 5 * 60 + 10, arrMin: 12 * 60 + 5, dayOffset: 0 },
  { id: "ND-12231", name: "12231 Lucknow afternoon intercity", mode: "rail", from: "LKO", to: "DEL", depMin: 13 * 60 + 20, arrMin: 20 * 60 + 10, dayOffset: 0 },
  { id: "ND-12233", name: "12233 Lucknow night mail", mode: "rail", from: "LKO", to: "DEL", depMin: 21 * 60 + 40, arrMin: 5 * 60 + 15, dayOffset: 1 },
]);
appendServices("VNS", "LKO", "rail", [
  { id: "VB-22415", name: "22415 Vande Bharat", mode: "rail", from: "VNS", to: "LKO", depMin: 6 * 60 + 20, arrMin: 10 * 60 + 15, dayOffset: 0 },
]);
appendServices("BLR", "DEL", "flight", [
  { id: "6E-4418", name: "6E 4418 BLR–DEL reunion bank", mode: "flight", from: "BLR", to: "DEL", depMin: 15 * 60 + 30, arrMin: 18 * 60 + 20, dayOffset: 0 },
]);
appendServices("CCU", "DEL", "flight", [
  { id: "6E-5520", name: "6E 5520 CCU–DEL reunion bank", mode: "flight", from: "CCU", to: "DEL", depMin: 15 * 60 + 40, arrMin: 18 * 60 + 5, dayOffset: 0 },
]);
appendServices("CNB", "DEL", "rail", [
  { id: "SH-12009", name: "12009 Kanpur Shatabdi", mode: "rail", from: "CNB", to: "DEL", depMin: 10 * 60 + 40, arrMin: 15 * 60 + 50, dayOffset: 0 },
  { id: "VB-22435", name: "22435 Vande Bharat", mode: "rail", from: "CNB", to: "DEL", depMin: 15 * 60, arrMin: 20 * 60 + 10, dayOffset: 0 },
  { id: "RJ-12301", name: "12301 Howrah Rajdhani", mode: "rail", from: "CNB", to: "DEL", depMin: 23 * 60 + 40, arrMin: 5 * 60 + 50, dayOffset: 1 },
]);

function appendServices(from: HubId, to: HubId, mode: TravelMode, services: Service[]) {
  const corridor = CORRIDORS.find((item) => item.from === from && item.to === to && item.mode === mode);
  if (!corridor) return;
  corridor.services.push(...services);
  corridor.services.sort((a, b) => a.depMin - b.depMin);
}

const CORRIDOR_INDEX = new Map(CORRIDORS.map((corridor) => [corridor.id, corridor]));
const SERVICE_INDEX = new Map<string, Service>();
for (const corridor of CORRIDORS) {
  for (const service of corridor.services) SERVICE_INDEX.set(service.id, service);
}

export function getCorridor(from: HubId, to: HubId, mode: TravelMode): Corridor | undefined {
  return CORRIDOR_INDEX.get(corridorId(from, to, mode));
}

export function getService(serviceId: string): Service | undefined {
  return SERVICE_INDEX.get(serviceId);
}

export function neighbors(hub: HubId): Array<{ to: HubId; mode: TravelMode; corridor: Corridor }> {
  return CORRIDORS.filter((corridor) => corridor.from === hub).map((corridor) => ({
    to: corridor.to,
    mode: corridor.mode,
    corridor,
  }));
}

/** Minimum connection time in minutes, including station-to-airport transfers. */
export function transferMinutes(arriveMode: TravelMode, departMode: TravelMode, hub: HubId): number {
  if (arriveMode === departMode && arriveMode === "rail") return 30;
  if (arriveMode === departMode && arriveMode === "flight") return 75;
  if (hub === "DEL") return 150;
  if (hub === "BOM" || hub === "BLR" || hub === "CCU") return 120;
  return 90;
}

export function formatClock(totalMin: number): string {
  const day = Math.floor(totalMin / (24 * 60));
  const minuteOfDay = ((totalMin % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(minuteOfDay / 60);
  const m = minuteOfDay % 60;
  const clock = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  return day > 0 ? `${clock}+${day}` : clock;
}
