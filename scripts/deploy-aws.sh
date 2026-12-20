#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
sam build -t infrastructure/template.yaml
sam deploy --guided --region ap-south-1 --stack-name fogpulse
