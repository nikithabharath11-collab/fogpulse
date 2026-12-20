# FogPulse

FogPulse models India's December–January travel network as a directed dependency graph, scores winter radiation fog at 12 hubs, and runs a Monte Carlo delay cascade so festive travelers can see whether a connection survives — and which rail or flight corridor restores it.

Built for **Winter Hacks (Bharat Builds on AWS)**. Theme: winter and the festive season.

- Live app: https://fogpulse.apps.grok.bot
- AWS API (live, read-only): https://ei7343idy5.execute-api.ap-south-1.amazonaws.com/prod
- AWS telemetry, severe fog (live, read-only): https://ei7343idy5.execute-api.ap-south-1.amazonaws.com/prod/telemetry?mode=severe
- Demo video (2:36, unlisted on YouTube): https://youtu.be/g6rByT0MhA8
- Write-up: [submission/WRITEUP.md](submission/WRITEUP.md)
- Development commit history (12 commits, Dec 19–20, 2026): [`development-history`](https://github.com/nikithabharath11-collab/fogpulse/tree/development-history)

## Problem

Every winter, radiation fog settles over the Indo-Gangetic plain. Visibility at Amritsar, Delhi, Kanpur, Lucknow, and Patna can fall below 50 m before dawn. A late Vande Bharat into Kanpur misses the single afternoon flight to Bengaluru, and the delay walks downstream into Christmas and New Year journeys.

FogPulse answers three questions:

1. How severe is radiation fog at each hub right now?
2. How does that fog cascade across rail and flight connections?
3. Which buffered multi-modal reroute restores connection survival?

## Architecture

```mermaid
flowchart LR
  UI[FogPulse web app] --> API[Node API / API Gateway]
  OM[Open-Meteo] --> T[Telemetry Lambda]
  API --> T
  API --> C[Cascade Lambda]
  API --> R[Strands rerouter Lambda]
  T --> DDB[(DynamoDB FogPulseCorridors)]
  C --> DDB
  R --> DDB
  R --> S3[(S3 fogpulse-simulation-snapshots)]
  SNAP[Snapshot Lambda] --> S3
  R --> A1[Fog Physics Analyst]
  A1 --> A2[Cascade Graph Simulator]
  A2 --> A3[Festive Rerouting Agent]
```

The published web app runs a TypeScript engine with no secrets. `POST /api/simulate` validates the request, rate-limits callers, and always uses that local engine, so anonymous visitors cannot trigger Lambda, DynamoDB, or S3. Each browser gets its own survival-brief export. The same physics and cascade also ship as Python Lambdas. On the SAM API, the POST routes require an API key, while the read-only GET routes are public.

The AWS view shows the architecture, the SAM template, and the Strands orchestrator, and it labels the public run's AWS ledger as simulated.

The SAM stack `fogpulse` is deployed in a live AWS account in `ap-south-1` (Mumbai) and is `CREATE_COMPLETE`. It created API Gateway (API ID `ei7343idy5`), four Lambda functions (`fogpulse-telemetry`, `fogpulse-cascade`, `fogpulse-strands-rerouter`, and `fogpulse-snapshot`), the DynamoDB table `FogPulseCorridors`, and the S3 bucket `fogpulse-simulation-snapshots-470914318399`.

The two read-only AWS endpoints are public and open in a browser without an API key:

- AWS API root, live Open-Meteo observations and fog data for 12 hubs: https://ei7343idy5.execute-api.ap-south-1.amazonaws.com/prod
- AWS telemetry, injected severe North India cold wave: https://ei7343idy5.execute-api.ap-south-1.amazonaws.com/prod/telemetry?mode=severe

Opened in a web browser, each of these endpoints shows a readable FogPulse page with a table of the fog data for 12 hubs, plus a link to the FogPulse live app. Clients that do not ask for HTML, and any request with `format=json` added to the address, receive the same data as JSON.

The API ID is `ei7343idy5`, with the letter i. `GET /` and `GET /telemetry` need no API key and are throttled at 2 requests per second with a burst of 5. `POST /cascade`, `POST /simulate`, `POST /reroute`, and `POST /snapshot` still require an API key and return HTTP 403 without one. The public GET settings were changed in the API Gateway console, outside CloudFormation; `infrastructure/template.yaml` now describes the same setup, so a stack update from this template keeps the public reads open.

The public website stays separate from that API: it runs its simulation locally, and the AWS ledger it displays is a simulated contract trace. Screenshots of the live stack and of both public responses are in [`submission/evidence/live-aws/`](submission/evidence/live-aws/).

Before the live deployment, the same SAM stack was rehearsed on LocalStack. That earlier rehearsal is recorded in `submission/evidence/`: API Gateway rejected calls without an API key, the Strands Lambda ran, DynamoDB stored 12 hub snapshots, and S3 stored the snapshot objects.

## Standout features

- **24-hour radiation-fog time-lapse.** Scrub or play Christmas Eve from 00:00 to 23:00 IST. The curve thickens after midnight, peaks from 04:00 to 08:30 across the Indo-Gangetic plain, and burns off after 10:30, updating visibility, fog overlays, corridor delays, and the safest departure window.
- **Family Reunion Sync.** Bengaluru, Mumbai, Kolkata, and Lucknow converge on New Delhi for Christmas Eve 20:00 IST. Monte Carlo trials score joint on-time arrival, name the bottleneck traveler, and apply a coordinated Strands reroute.
- **S3 survival brief and code drawer.** Export the same JSON/Markdown payload archived to `fogpulse-simulation-snapshots`, and inspect the Strands orchestrator and SAM template in the AWS view.
- **Connection Decision Advisor.** Enter two festive legs, the first leg's current delay, the age of that delay update, and the platform or terminal change time. FogPulse uses the Monte Carlo engine to decide whether to keep the connection, treat it as at risk, or switch to the next service, and it shows the 70% alert threshold plus how a stale or missing delay update lowers confidence.
- **Bilingual family update.** The decision desk writes a short English and Hindi note with the trip, expected arrival, delay risk, and recommended reroute. Copy it for family waiting at home. FogPulse does not send the message.
- **Fog stress test.** Raise fog severity to see when the planned connection stops being reliable. The desk lists every plan the Strands rerouting agent considered, why each was chosen or rejected, and the survival probability of each.
- **Guided demo.** Start guided demo walks a judge through the fog corridor map, the connection decision, the festive reroute, and the AWS view, with Back, Next, and Exit. The four steps are meant to fit a demo video under 3 minutes.

## What the demo shows

- Live Open-Meteo visibility, temperature, dew point, humidity, and wind for New Delhi, Lucknow, Kanpur, Varanasi, Agra, Jaipur, Chandigarh, Amritsar, Patna, Kolkata, Bengaluru, and Mumbai. If the API is unreachable, FogPulse falls back to Dec 20 cold-wave telemetry.
- A Radiation Fog Severity Index from dew-point depression, calm wind, humidity, and log-scaled visibility.
- An India winter fog corridor map with animated fog overlays, colour-coded rail and flight edges, and clickable hubs.
- Chaos controls: live weather, Dec 20 fallback, a severe cold-wave injection (fog-belt visibility under 50 m), and per-hub severity sliders.
- 800-trial Monte Carlo propagation with P50/P90 delay, connection-survival probability, delay histogram, and bottleneck ranking.
- Festive trips such as New Delhi → Kanpur → Bengaluru on 24 Dec, plus a Strands reroute that replaces the tight Kanpur flight with a buffered Delhi–Bengaluru trunk.
- A multi-agent trace of tool calls. On the public site those DynamoDB and S3 entries are simulated contract traces.
- An AWS architecture view with the data flow, SAM template, Strands orchestrator, and the recorded LocalStack execution.

## AWS services and open-source tools

| Piece | Role |
| --- | --- |
| AWS Lambda | Telemetry ingestion, Monte Carlo cascade, Strands rerouter, S3 snapshot archiver |
| Amazon API Gateway | REST API for `/telemetry`, `/cascade`, `/simulate`, `/reroute`, `/snapshot` |
| Amazon DynamoDB | `FogPulseCorridors` stores the latest hub fog and corridor items |
| Amazon S3 | `fogpulse-simulation-snapshots` archives each run. The deployed bucket name adds the account id so it stays globally unique |
| AWS SAM CLI | `infrastructure/template.yaml` |
| AWS Strands Agents | `backend/agents/strands_orchestrator.py` |
| LocalStack | Local Lambda, API Gateway, DynamoDB, and S3 |
| Open-Meteo | Keyless live weather |
| Next.js, React, TypeScript | Web app and local API |

Deployed region: `ap-south-1` (Mumbai).

## Radiation fog index

```
depression = max(0, T - Td)
RFSI = 100 * (0.28 * depressionTerm + 0.18 * windTerm + 0.40 * visibilityTerm + 0.14 * humidityTerm)
```

Visibility uses a log scale so 50 m versus 500 m matters more than 5 km versus 8 km. Fog-belt severity is strongest from 04:00 to 09:30 and eases through the afternoon, which is why a dawn connection is fragile and a buffered evening trunk is not.

## Run the web app

```bash
npm install
npm test
npm run dev
```

Open `http://127.0.0.1:43123`.

```bash
npm run build
npm start
```

The public web route does not forward simulation requests to API Gateway. To use the Lambda path, open the public read-only AWS endpoints above, or call the POST routes of the SAM API directly with an API key.

## Run the AWS stack locally

```bash
docker compose up -d
python3 -m venv .venv
. .venv/bin/activate
pip install -r backend/requirements.txt
cd backend
PYTHONPATH=. AWS_ENDPOINT_URL=http://localhost:4566 AWS_REGION=ap-south-1 \
  CORRIDORS_TABLE=FogPulseCorridors SNAPSHOT_BUCKET=fogpulse-simulation-snapshots \
  python local_api.py
```

LocalStack listens on `http://localhost:4566`. The init script creates `FogPulseCorridors` and `fogpulse-simulation-snapshots`.

To let Strands call Amazon Bedrock for a narration, set `FOGPULSE_ENABLE_STRANDS_LLM=1` with AWS credentials. The survival numbers always come from the deterministic tools, with or without a model.

## Deploy with SAM

```bash
sam build -t infrastructure/template.yaml
sam deploy --guided --region ap-south-1 --stack-name fogpulse
```

Or `./scripts/deploy-aws.sh`.

## Tests

```bash
npm test
cd backend && PYTHONPATH=. pytest -q
```

The TypeScript tests cover the fog index, slider overrides, Monte Carlo determinism, P90 ≥ P50, the Christmas Eve Kanpur connection collapsing under a severe cold wave while the buffered reroute holds, the 24-hour radiation-fog curve, Family Reunion Sync joint arrival, the connection decision advisor, the bilingual family update, the fog stress test, the guided demo order, and the public simulation route staying local with bounded input. The Python tests cover the same physics, cascade, diurnal peak and burn-off, joint reunion score, and Strands stress ranking used by Lambda.

## AI coding tool disclosure

This repository was built with AI coding tools: Grok Build and a Cursor cloud agent. The assistant scaffolded the web app, simulation engine, SAM template, Strands orchestrator, tests, and this README. A human remains responsible for the submission, the demo, and any later edits. No private credentials are stored in the repo.

## License

MIT. See [LICENSE](LICENSE).
