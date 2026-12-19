export type HubId =
  | "DEL"
  | "LKO"
  | "CNB"
  | "VNS"
  | "AGR"
  | "JAI"
  | "IXC"
  | "ATQ"
  | "PAT"
  | "CCU"
  | "BLR"
  | "BOM";

export type TravelMode = "rail" | "flight";

export type WeatherMode = "live" | "fallback" | "severe";

export type FogBand = "clear" | "mist" | "moderate" | "dense" | "zero";

export interface Hub {
  id: HubId;
  name: string;
  city: string;
  lat: number;
  lon: number;
  rail: string;
  airport: string;
  fogBelt: boolean;
  catIii: boolean;
}

export interface WeatherObservation {
  hubId: HubId;
  temperatureC: number;
  dewPointC: number;
  humidity: number;
  windKmh: number;
  visibilityM: number;
  observedAt: string;
  source: "open-meteo" | "fallback-dec20" | "severe-injection" | "override";
}

export interface FogAssessment {
  hubId: HubId;
  index: number;
  band: FogBand;
  dewPointDepressionC: number;
  depressionTerm: number;
  windTerm: number;
  visibilityTerm: number;
  humidityTerm: number;
  label: string;
}

export interface Service {
  id: string;
  name: string;
  mode: TravelMode;
  from: HubId;
  to: HubId;
  depMin: number;
  arrMin: number;
  dayOffset: number;
}

export interface Corridor {
  id: string;
  from: HubId;
  to: HubId;
  mode: TravelMode;
  name: string;
  services: Service[];
}

export interface TripLeg {
  from: HubId;
  to: HubId;
  mode: TravelMode;
  serviceId: string;
  transferMin: number;
}

export interface FestiveTrip {
  id: string;
  label: string;
  date: string;
  origin: HubId;
  destination: HubId;
  via?: HubId;
  summary: string;
  legs: TripLeg[];
  alternates: Array<{
    id: string;
    label: string;
    rationale: string;
    legs: TripLeg[];
  }>;
}

export interface DelayPercentiles {
  p50: number;
  p90: number;
  mean: number;
}

export interface HistogramBin {
  startMin: number;
  endMin: number;
  count: number;
}

export interface TripSimulation {
  tripId: string;
  label: string;
  trials: number;
  connectionSurvival: number;
  destinationSurvival: number;
  delay: DelayPercentiles;
  histogram: HistogramBin[];
  missedConnectionRate: number;
  plannedArrivalMin: number;
}

export interface CorridorSimulation {
  corridorId: string;
  from: HubId;
  to: HubId;
  mode: TravelMode;
  name: string;
  delay: DelayPercentiles;
  disruptionProbability: number;
}

export interface Bottleneck {
  hubId: HubId;
  name: string;
  score: number;
  severity: number;
  expectedDelayMin: number;
  reason: string;
}

export interface ReroutePlan {
  id: string;
  label: string;
  rationale: string;
  legs: TripLeg[];
  simulation: TripSimulation;
  survivalLift: number;
}

export interface TraceStep {
  id: string;
  agent: "Fog Physics Analyst" | "Cascade Graph Simulator" | "Festive Rerouting Agent" | "Orchestrator";
  tool: string;
  status: "ok" | "fallback" | "error";
  detail: string;
  durationMs: number;
  aws?: {
    service: "Lambda" | "API Gateway" | "DynamoDB" | "S3" | "Open-Meteo";
    action: string;
    resource: string;
  };
}

export interface AwsLedgerEntry {
  id: string;
  at: string;
  service: "Lambda" | "API Gateway" | "DynamoDB" | "S3";
  action: string;
  resource: string;
  mode: "live" | "simulated-contract";
  detail: string;
}

export interface TimelineFrame {
  hour: number;
  fog: FogAssessment[];
  weather: WeatherObservation[];
  corridors: CorridorSimulation[];
  bottlenecks: Bottleneck[];
  networkDelay: DelayPercentiles;
  fogBeltMean: number;
  denseHubs: number;
}

export interface ReunionTravelerResult {
  id: string;
  name: string;
  origin: HubId;
  serviceIds: string[];
  onTimeProbability: number;
  arrivalP50: number;
  arrivalP90: number;
  plannedArrivalMin: number;
}

export interface ReunionSummary {
  destination: HubId;
  targetLabel: string;
  targetMin: number;
  trials: number;
  jointArrivalProbability: number;
  coordinatedJointProbability: number;
  jointLift: number;
  bottleneckTravelerId: string;
  travelers: ReunionTravelerResult[];
  coordinated: ReunionTravelerResult[];
  rationale: string;
}

export interface SimulationRequest {
  weatherMode: WeatherMode;
  trials?: number;
  seed?: number;
  severityOverrides?: Partial<Record<HubId, number>>;
  tripId?: string;
  origin?: HubId;
  destination?: HubId;
  via?: HubId | "";
  date?: string;
  hourIst?: number;
}

export interface SimulationResponse {
  runId: string;
  generatedAt: string;
  engine: "node-local" | "aws-sam";
  weatherMode: WeatherMode;
  weatherSource: string;
  weather: WeatherObservation[];
  fog: FogAssessment[];
  corridors: CorridorSimulation[];
  bottlenecks: Bottleneck[];
  networkDelay: DelayPercentiles;
  trip: TripSimulation | null;
  reroute: ReroutePlan | null;
  alternates: ReroutePlan[];
  trace: TraceStep[];
  awsLedger: AwsLedgerEntry[];
  trials: number;
  seed: number;
  hourIst: number;
  timeline: TimelineFrame[];
  safestDepartureWindow: { startHour: number; endHour: number; label: string; meanIndex: number };
  reunion: ReunionSummary;
  snapshotKey: string;
}
