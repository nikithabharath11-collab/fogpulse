#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
docker compose up -d
echo "LocalStack is starting on http://localhost:4566"
echo "Then: AWS_ENDPOINT_URL=http://localhost:4566 AWS_REGION=ap-south-1 python3 backend/local_api.py"
