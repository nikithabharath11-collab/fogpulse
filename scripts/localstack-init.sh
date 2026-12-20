#!/usr/bin/env bash
set -euo pipefail

export AWS_DEFAULT_REGION=ap-south-1
export AWS_ACCESS_KEY_ID=test
export AWS_SECRET_ACCESS_KEY=test

awslocal dynamodb create-table \
  --table-name FogPulseCorridors \
  --attribute-definitions AttributeName=corridorId,AttributeType=S AttributeName=recordType,AttributeType=S \
  --key-schema AttributeName=corridorId,KeyType=HASH AttributeName=recordType,KeyType=RANGE \
  --billing-mode PAY_PER_REQUEST || true

awslocal s3 mb s3://fogpulse-simulation-snapshots || true

echo "FogPulse LocalStack resources are ready."
