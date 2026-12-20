# YouTube

Title: FogPulse: winter fog delay cascade and festive reroute on AWS

Description:
FogPulse shows how dawn radiation fog over North India breaks festive rail and flight connections, then recommends a safer reroute.

Live app: https://fogpulse.apps.grok.bot

The video shows the fog corridor map, the 24-hour scrubber, the festive reroute, the connection decision desk, the English and Hindi family update, Family Reunion Sync, the survival brief export, and the guided demo. The AWS section shows the data flow, the SAM template, the Strands orchestrator, and a LocalStack rehearsal of API Gateway, Lambda, DynamoDB, and S3. The public site itself runs the simulation locally. Separately, the SAM stack is deployed in a live AWS account in ap-south-1, and its read-only endpoints are public: https://ei7343idy5.execute-api.ap-south-1.amazonaws.com/prod and https://ei7343idy5.execute-api.ap-south-1.amazonaws.com/prod/telemetry?mode=severe. Opened in a browser, both show a readable FogPulse page with the fog data for 12 hubs.

Built for Winter Hacks. AI coding tools used: Grok Build and a Cursor cloud agent.

Video: https://youtu.be/g6rByT0MhA8
