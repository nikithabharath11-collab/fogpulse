import type { Hub, HubId } from "./types";

export const HUBS: Hub[] = [
  { id: "DEL", name: "New Delhi", city: "Delhi", lat: 28.6139, lon: 77.209, rail: "NDLS", airport: "DEL", fogBelt: true, catIii: true },
  { id: "LKO", name: "Lucknow", city: "Lucknow", lat: 26.8467, lon: 80.9462, rail: "LKO", airport: "LKO", fogBelt: true, catIii: false },
  { id: "CNB", name: "Kanpur", city: "Kanpur", lat: 26.4499, lon: 80.3319, rail: "CNB", airport: "KNU", fogBelt: true, catIii: false },
  { id: "VNS", name: "Varanasi", city: "Varanasi", lat: 25.3176, lon: 82.9739, rail: "BSB", airport: "VNS", fogBelt: true, catIii: false },
  { id: "AGR", name: "Agra", city: "Agra", lat: 27.1767, lon: 78.0081, rail: "AGC", airport: "AGR", fogBelt: true, catIii: false },
  { id: "JAI", name: "Jaipur", city: "Jaipur", lat: 26.9124, lon: 75.7873, rail: "JP", airport: "JAI", fogBelt: true, catIii: false },
  { id: "IXC", name: "Chandigarh", city: "Chandigarh", lat: 30.7333, lon: 76.7794, rail: "CDG", airport: "IXC", fogBelt: true, catIii: false },
  { id: "ATQ", name: "Amritsar", city: "Amritsar", lat: 31.634, lon: 74.8723, rail: "ASR", airport: "ATQ", fogBelt: true, catIii: false },
  { id: "PAT", name: "Patna", city: "Patna", lat: 25.5941, lon: 85.1376, rail: "PNBE", airport: "PAT", fogBelt: true, catIii: false },
  { id: "CCU", name: "Kolkata", city: "Kolkata", lat: 22.5726, lon: 88.3639, rail: "HWH", airport: "CCU", fogBelt: false, catIii: true },
  { id: "BLR", name: "Bengaluru", city: "Bengaluru", lat: 12.9716, lon: 77.5946, rail: "SBC", airport: "BLR", fogBelt: false, catIii: true },
  { id: "BOM", name: "Mumbai", city: "Mumbai", lat: 19.076, lon: 72.8777, rail: "CSMT", airport: "BOM", fogBelt: false, catIii: true },
];

export const HUB_BY_ID: Record<HubId, Hub> = Object.fromEntries(HUBS.map((hub) => [hub.id, hub])) as Record<HubId, Hub>;

export const HUB_IDS = HUBS.map((hub) => hub.id);

export function isHubId(value: string): value is HubId {
  return HUB_IDS.includes(value as HubId);
}

/** Simplified India outline as [lon, lat] pairs, clockwise from the north. */
export const INDIA_OUTLINE: Array<[number, number]> = [
  [74.6, 37.05],
  [76.2, 35.9],
  [78.1, 34.6],
  [79.3, 32.6],
  [80.2, 30.7],
  [81.1, 30.15],
  [84.0, 28.4],
  [87.0, 27.9],
  [88.2, 27.3],
  [88.9, 27.1],
  [89.8, 26.85],
  [92.1, 26.9],
  [94.2, 27.4],
  [96.1, 28.2],
  [97.3, 28.3],
  [96.4, 27.2],
  [95.3, 26.6],
  [94.6, 25.2],
  [93.4, 24.1],
  [93.1, 22.4],
  [92.4, 21.9],
  [91.6, 22.7],
  [89.8, 22.0],
  [88.9, 21.6],
  [87.5, 21.6],
  [86.7, 20.7],
  [85.1, 19.8],
  [83.4, 18.2],
  [82.3, 16.9],
  [80.3, 15.9],
  [80.25, 13.4],
  [79.85, 10.3],
  [79.4, 9.25],
  [78.15, 8.08],
  [77.55, 8.2],
  [76.6, 8.9],
  [75.9, 11.2],
  [74.85, 13.1],
  [74.05, 14.9],
  [73.0, 16.4],
  [72.82, 19.05],
  [72.7, 21.05],
  [70.2, 20.9],
  [69.1, 22.25],
  [68.15, 23.7],
  [68.55, 24.35],
  [70.3, 24.55],
  [71.1, 24.7],
  [70.4, 26.6],
  [71.1, 27.9],
  [72.6, 28.15],
  [73.9, 29.2],
  [74.55, 30.7],
  [74.05, 32.15],
  [74.5, 33.2],
  [73.9, 34.6],
  [74.4, 36.0],
  [74.6, 37.05],
];

export const MAP_BOUNDS = {
  minLon: 67.6,
  maxLon: 97.8,
  minLat: 7.4,
  maxLat: 37.6,
};

export function project(lon: number, lat: number, width: number, height: number): { x: number; y: number } {
  const x = ((lon - MAP_BOUNDS.minLon) / (MAP_BOUNDS.maxLon - MAP_BOUNDS.minLon)) * width;
  const y = ((MAP_BOUNDS.maxLat - lat) / (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat)) * height;
  return { x, y };
}
