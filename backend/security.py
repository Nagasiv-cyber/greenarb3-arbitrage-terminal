"""
backend/security.py — GreenArb 3.0 Security Hardening Layer
─────────────────────────────────────────────────────────────
Provides:
  • HMAC-SHA256 API key validation (timing-safe)
  • Security response headers middleware
  • Request ID injection for audit tracing
  • Input sanitisation helpers
  • Suspicious-pattern detection (SQLi / path-traversal probes)
"""

from __future__ import annotations

import hashlib
import hmac
import os
import re
import uuid
from typing import Callable

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

# ─── Secrets ──────────────────────────────────────────────────────────────────
_RAW_KEY: str = os.getenv("GREENARB_API_KEY", "dev-insecure-key-change-me")

# Derive a stable HMAC key from the raw API key so we never compare
# the raw value directly (prevents timing side-channels).
_HMAC_KEY: bytes = hashlib.sha256(_RAW_KEY.encode()).digest()


# ─── Suspicious input patterns ────────────────────────────────────────────────
_THREAT_PATTERNS: list[re.Pattern[str]] = [
    re.compile(r"(union\s+select|drop\s+table|insert\s+into)", re.I),  # SQLi
    re.compile(r"\.\./|\.\.\\"),                                         # path traversal
    re.compile(r"<script[\s>]", re.I),                                   # XSS probe
    re.compile(r";\s*(ls|cat|rm|wget|curl)\s", re.I),                   # shell injection
]


def verify_api_key_hmac(provided_key: str) -> bool:
    """
    Timing-safe HMAC comparison.
    Derives the HMAC of the provided key and compares against the stored key's HMAC.
    This prevents timing attacks even if an attacker can measure response time.
    """
    provided_hmac = hmac.new(_HMAC_KEY, provided_key.encode(), hashlib.sha256).digest()
    stored_hmac   = hmac.new(_HMAC_KEY, _RAW_KEY.encode(),    hashlib.sha256).digest()
    return hmac.compare_digest(provided_hmac, stored_hmac)


def sanitise_string(value: str, max_len: int = 256) -> str:
    """
    Strip control characters and truncate to a safe length.
    Raises ValueError if a threat pattern is detected.
    """
    cleaned = re.sub(r"[\x00-\x1f\x7f]", "", value)[:max_len]
    for pat in _THREAT_PATTERNS:
        if pat.search(cleaned):
            raise ValueError(f"Blocked: suspicious pattern detected in input.")
    return cleaned


# ─────────────────────────────────────────────────────────────────────────────
# SECURITY HEADERS MIDDLEWARE
# ─────────────────────────────────────────────────────────────────────────────

class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """
    Injects production-grade HTTP security headers on every response
    and adds a unique X-Request-ID for distributed audit tracing.
    """

    HEADERS: dict[str, str] = {
        "X-Content-Type-Options":  "nosniff",
        "X-Frame-Options":         "DENY",
        "X-XSS-Protection":        "1; mode=block",
        "Referrer-Policy":         "strict-origin-when-cross-origin",
        "Permissions-Policy":      "geolocation=(), microphone=(), camera=()",
        "Cache-Control":           "no-store",
        "Pragma":                  "no-cache",
        # Strict-Transport-Security — only relevant behind HTTPS termination
        "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
    }

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        # Inject audit request ID before the handler runs
        request_id = str(uuid.uuid4())
        request.state.request_id = request_id

        # Block obviously suspicious URLs early
        raw_path = request.url.path + str(request.url.query)
        for pat in _THREAT_PATTERNS:
            if pat.search(raw_path):
                return JSONResponse(
                    status_code = 400,
                    content     = {"error": "bad_request", "detail": "Blocked: invalid characters in request."},
                )

        response = await call_next(request)

        # Attach security headers
        for header, value in self.HEADERS.items():
            response.headers[header] = value

        # Attach request ID for tracing
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Powered-By"] = "GreenArb-V3.0.5"   # Override server banner

        return response


# ─────────────────────────────────────────────────────────────────────────────
# API KEY DEPENDENCY (drop-in replacement for api.py)
# ─────────────────────────────────────────────────────────────────────────────

from fastapi import HTTPException, status

def verify_api_key(request: Request) -> str:
    """
    FastAPI dependency: extracts X-API-Key header and performs
    HMAC timing-safe comparison. Raises 401/403 on failure.
    """
    key = request.headers.get("X-API-Key", "")
    if not key:
        raise HTTPException(
            status_code = status.HTTP_401_UNAUTHORIZED,
            detail      = "X-API-Key header is required.",
            headers     = {"WWW-Authenticate": "ApiKey"},
        )
    if not verify_api_key_hmac(key):
        raise HTTPException(
            status_code = status.HTTP_403_FORBIDDEN,
            detail      = "Invalid API key.",
        )
    return key


# ─────────────────────────────────────────────────────────────────────────────
# AUDIT LOG HELPER
# ─────────────────────────────────────────────────────────────────────────────

import time
import json
from pathlib import Path

AUDIT_LOG_PATH = Path(os.getenv("AUDIT_LOG_PATH", "./data/audit.jsonl"))


def write_audit_event(
    event_type: str,
    request_id: str,
    client_ip:  str,
    endpoint:   str,
    extra:      dict | None = None,
) -> None:
    """
    Append a structured audit event to a JSONL file.
    Each line is a valid JSON object — easy to stream into SIEM tools.
    """
    record = {
        "ts":           time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "event":        event_type,
        "request_id":   request_id,
        "client_ip":    client_ip,
        "endpoint":     endpoint,
        **(extra or {}),
    }
    try:
        AUDIT_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
        with AUDIT_LOG_PATH.open("a", encoding="utf-8") as f:
            f.write(json.dumps(record) + "\n")
    except Exception as e:
        print(f"[security] Audit write failed: {e}")
