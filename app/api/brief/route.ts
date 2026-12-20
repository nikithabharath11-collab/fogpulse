import { NextResponse } from "next/server";
import { briefMarkdown, getBriefForVisitor } from "@/lib/brief";
import { readVisitorId } from "@/lib/visitor";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const brief = getBriefForVisitor(readVisitorId(request));
  if (!brief) {
    return NextResponse.json({ error: "Run a simulation before exporting the survival brief." }, { status: 404 });
  }
  const format = new URL(request.url).searchParams.get("format") === "markdown" ? "markdown" : "json";
  if (format === "markdown") {
    return new NextResponse(briefMarkdown(brief), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": 'attachment; filename="fogpulse-survival-brief.md"',
      },
    });
  }
  return new NextResponse(JSON.stringify(brief, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="fogpulse-survival-brief.json"',
    },
  });
}
