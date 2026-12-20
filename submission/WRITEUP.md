# FogPulse

Live app: https://fogpulse.apps.grok.bot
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
2. API Gateway accepts `/telemetry`, `/cascade`, `/simulate`, `/reroute`, and `/snapshot` only with an API key.
3. Lambda runs the cascade and the Strands orchestrator in `backend/agents/strands_orchestrator.py`.
4. The festive rerouting agent writes hub snapshots to DynamoDB table `FogPulseCorridors`.
5. The snapshot Lambda archives each run to S3 bucket `fogpulse-simulation-snapshots`.

There is no live AWS account deployment behind the public site. The public AWS ledger is a simulated contract trace. The same SAM stack was deployed to LocalStack, and that rehearsal is recorded in `submission/evidence/`:

- Calls without an API key returned HTTP 403.
- The Strands rerouter Lambda returned original survival 0.0% and reroute survival 99.5%.
- DynamoDB stored 12 hub snapshots.
- S3 stored the snapshot objects, including `snapshots/fp-1797742298.json`.

Strands Agents supply the three-agent tool pipeline. Bedrock narration stays off unless `FOGPULSE_ENABLE_STRANDS_LLM=1` and AWS credentials are present. The survival numbers come from the deterministic tools either way.

## AI coding tool disclosure

FogPulse was built with AI coding tools: Grok Build and a Cursor cloud agent. Those tools scaffolded the web app, simulation engine, SAM template, Strands orchestrator, tests, and documentation. A human remains responsible for the submission, the demo video, and any later edits. No private credentials are stored in the repository.
