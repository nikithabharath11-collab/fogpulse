import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "fogpulse",
    engine: process.env.AWS_API_URL ? "aws-preferred" : "node-local",
  });
}
