"""boto3 helpers that work on AWS and LocalStack."""

from __future__ import annotations

import os
from typing import Any

import boto3


def client(service: str) -> Any:
    kwargs: dict[str, Any] = {"region_name": os.environ.get("AWS_REGION", "ap-south-1")}
    endpoint = os.environ.get("AWS_ENDPOINT_URL")
    if endpoint:
        kwargs["endpoint_url"] = endpoint
    return boto3.client(service, **kwargs)


def resource(service: str) -> Any:
    kwargs: dict[str, Any] = {"region_name": os.environ.get("AWS_REGION", "ap-south-1")}
    endpoint = os.environ.get("AWS_ENDPOINT_URL")
    if endpoint:
        kwargs["endpoint_url"] = endpoint
    return boto3.resource(service, **kwargs)
