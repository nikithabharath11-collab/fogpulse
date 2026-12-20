# FogPulse

Live app: https://fogpulse.apps.grok.bot
AWS API (live, read-only): https://ei7343idy5.execute-api.ap-south-1.amazonaws.com/prod
AWS telemetry, severe fog (live, read-only): https://ei7343idy5.execute-api.ap-south-1.amazonaws.com/prod/telemetry?mode=severe
Public repository: https://github.com/nikithabharath11-collab/fogpulse (full 12-commit history on branch [`development-history`](https://github.com/nikithabharath11-collab/fogpulse/tree/development-history))
Demo video (2:36, unlisted on YouTube): https://youtu.be/g6rByT0MhA8

## Problem

Every winter, radiation fog settles over the Indo-Gangetic plain before dawn. Visibility at Delhi, Kanpur, Lucknow, Amritsar, and Patna can fall below 50 metres. A late train into Kanpur misses the afternoon flight to Bengaluru, and the delay follows the traveler into Christmas and New Year journeys. Families waiting at the other end need a clear arrival time, not a raw delay percentile.

## What we built

FogPulse scores radiation fog at 12 hubs, runs a Monte Carlo delay cascade across rail and flight connections, and recommends a buffered festive reroute. The demo includes:

- An India fog corridor map and a 24-hour Christmas Eve scrubber
- A connection decision desk with a keep, at-risk, or switch answer
- An English and Hindi family update that states one expected arrival
- A fog stress test that shows when the planned connection stops being reliable
- Family Reunion Sync for four travelers converging on New Delhi
- A survival brief export for the current visitor
- A guided judge walkthrough

The public site runs the TypeScript engine. `POST /api/simulate` validates the request, rate-limits callers, and does not forward anonymous traffic to AWS.

## Where AWS fits

The AWS design is a SAM stack in `infrastructure/template.yaml`:

1. Open-Meteo weather enters the telemetry Lambda, which scores radiation fog.
2. API Gateway serves `GET /` and `GET /telemetry` without an API key, throttled at 2 requests per second with a burst of 5. `POST /cascade`, `POST /simulate`, `POST /reroute`, and `POST /snapshot` require an API key.
3. Lambda runs the cascade and the Strands orchestrator in `backend/agents/strands_orchestrator.py`.
4. The festive rerouting agent writes hub snapshots to DynamoDB table `FogPulseCorridors`.
5. The snapshot Lambda archives each run to S3 bucket `fogpulse-simulation-snapshots`.

The stack is deployed in a live AWS account. CloudFormation stack `fogpulse` in `ap-south-1` (Mumbai) is `CREATE_COMPLETE`, with API Gateway (API ID `ei7343idy5`), the four Lambda functions, DynamoDB table `FogPulseCorridors`, and S3 bucket `fogpulse-simulation-snapshots-470914318399`.

The read-only endpoints open without an API key and return HTTP 200 with observations and fog data for 12 hubs:

- https://ei7343idy5.execute-api.ap-south-1.amazonaws.com/prod returns live Open-Meteo telemetry.
- https://ei7343idy5.execute-api.ap-south-1.amazonaws.com/prod/telemetry?mode=severe returns the injected severe North India cold wave.

Opened in a web browser, each endpoint shows a readable FogPulse page with a table of the fog data for 12 hubs and a link to the FogPulse live app. Clients that do not ask for HTML, and requests with `format=json`, receive the same data as JSON.

The API ID is `ei7343idy5`, with the letter i. The four POST endpoints still return HTTP 403 without an API key. The public GET settings were changed in the API Gateway console, outside CloudFormation; the SAM template in this repository now matches them.

The public site does not call this API. It runs its simulation locally, and the AWS ledger it displays is a simulated contract trace. Screenshots of the live stack and of both public responses are in `submission/evidence/live-aws/`.

Before the live deployment, the same SAM stack was rehearsed on LocalStack, and that earlier rehearsal is recorded in `submission/evidence/`:

- Calls without an API key returned HTTP 403.
- The Strands rerouter Lambda returned original survival 0.0% and reroute survival 99.5%.
- DynamoDB stored 12 hub snapshots.
- S3 stored the snapshot objects, including `snapshots/fp-1797742298.json`.

Strands Agents supply the three-agent tool pipeline. Bedrock narration stays off unless `FOGPULSE_ENABLE_STRANDS_LLM=1` and AWS credentials are present. The survival numbers come from the deterministic tools either way.

## AI coding tool disclosure

FogPulse was built with AI coding tools: Grok Build and a Cursor cloud agent. Those tools scaffolded the web app, simulation engine, SAM template, Strands orchestrator, tests, and documentation. A human remains responsible for the submission, the demo video, and any later edits. No private credentials are stored in the repository.
