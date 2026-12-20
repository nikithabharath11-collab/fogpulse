import { describe, expect, it } from "vitest";
import { DEMO_STEPS } from "../lib/demoTour";

describe("guided demo", () => {
  it("walks a judge from the fog map to the AWS view in four steps", () => {
    expect(DEMO_STEPS.map((step) => step.tab)).toEqual(["corridor", "desk", "trip", "aws"]);
    expect(DEMO_STEPS.every((step) => step.body.includes("AWS") || step.body.includes("Lambda") || step.body.includes("Strands") || step.body.includes("DynamoDB"))).toBe(true);
    expect(DEMO_STEPS[0].target).toBe("demo-map");
    expect(DEMO_STEPS[3].target).toBe("demo-aws");
  });
});
