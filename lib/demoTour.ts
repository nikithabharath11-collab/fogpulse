export interface DemoStep {
  id: string;
  tab: "corridor" | "desk" | "trip" | "aws";
  target: string;
  title: string;
  body: string;
}

export const DEMO_STEPS: DemoStep[] = [
  {
    id: "corridor",
    tab: "corridor",
    target: "demo-map",
    title: "Fog corridor map",
    body: "This map shows radiation fog across the Indo-Gangetic plain at 06:00 IST. Scrub the Christmas Eve timeline to watch visibility and corridor delays change. The public site scores this locally. The SAM telemetry Lambda and DynamoDB store the same kind of hub snapshot when the stack runs.",
  },
  {
    id: "decision",
    tab: "desk",
    target: "demo-advisor",
    title: "Connection decision",
    body: "The advisor checks the Kanpur connection with the current delay and the platform change time. In this fog the answer is to switch to the next service. The public site runs that Monte Carlo cascade locally. The cascade Lambda uses the same scoring path.",
  },
  {
    id: "reroute",
    tab: "trip",
    target: "demo-reroute",
    title: "Festive reroute",
    body: "The planned Kanpur flight collapses in dense fog. The Strands festive rerouting agent compares the alternatives and keeps the Delhi overnight flight, which still reaches Bengaluru. The public site runs that ranking locally. The same Strands tools run on the fogpulse-strands-rerouter Lambda in the SAM stack.",
  },
  {
    id: "aws",
    tab: "aws",
    target: "demo-aws",
    title: "AWS view",
    body: "This view shows the AWS data flow, the SAM template, and the Strands orchestrator. The public demo uses the local engine. A recorded LocalStack run shows API Gateway, Lambda, DynamoDB, and S3 executing, and unauthenticated calls being rejected. Separately, the FogPulse SAM stack is deployed in a live AWS account in ap-south-1, and its read-only endpoints are public.",
  },
];
