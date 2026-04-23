"""
api.py — GreenArb 3.0 FastAPI Gateway
───────────────────────────────────────
• REST endpoints: /api/market-data, /api/predictive-spread, /api/blockchain-audit
• WebSocket stream: /api/market-data/stream  (pushes ticks every ~2 seconds)
• Security: X-API-Key header validation on all endpoints
• Rate Limiting: slowapi — 60 req/min per IP by default
• CORS: configured for Next.js frontend origin
"""

from __future__ import annotations

import asyncio
import os
import time
from contextlib import asynccontextmanager
from dataclasses import asdict
from typing import AsyncGenerator

import uvicorn
from dotenv import load_dotenv
from fastapi import (
    Depends, FastAPI, HTTPException, Request, WebSocket,
    WebSocketDisconnect, status,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from openenv_ledger import ledger, generate_openenv_yaml
from predictive_router import get_spread_prediction, SpreadPrediction
from security import (
    SecurityHeadersMiddleware,
    verify_api_key,
    write_audit_event,
)

# ─── Env & Config ─────────────────────────────────────────────────────────────
load_dotenv()

GREENARB_API_KEY     = os.getenv("GREENARB_API_KEY", "dev-insecure-key-change-me")
RATE_LIMIT_PM        = os.getenv("RATE_LIMIT_PER_MINUTE", "60")
FRONTEND_ORIGIN      = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")
BACKEND_HOST         = os.getenv("BACKEND_HOST", "0.0.0.0")
BACKEND_PORT         = int(os.getenv("BACKEND_PORT", "8000"))

_scan_counter: int = 0   # session-scoped scan ID


# ─────────────────────────────────────────────────────────────────────────────
# RATE LIMITER
# ─────────────────────────────────────────────────────────────────────────────

limiter = Limiter(key_func=get_remote_address)


# ─────────────────────────────────────────────────────────────────────────────
# LIFESPAN — startup / shutdown hooks
# ─────────────────────────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator:
    # ── Startup ──
    print(f"[GreenArb 3.0] Node: {os.getenv('NODE_ID', 'REC-AIML-SEC-D')}")
    print(f"[GreenArb 3.0] Ledger Merkle Root: {ledger.merkle_root}")
    # Generate an openenv.yaml snapshot on every boot
    generate_openenv_yaml(ledger.merkle_root)
    yield
    # ── Shutdown ──
    print("[GreenArb 3.0] Shutting down gracefully.")


# ─────────────────────────────────────────────────────────────────────────────
# APP FACTORY
# ─────────────────────────────────────────────────────────────────────────────

app = FastAPI(
    title        = "GreenArb 3.0 API",
    version      = "3.0.5",
    description  = "Predictive ADR Arbitrage Engine with Blockchain CCU Audit",
    lifespan     = lifespan,
    docs_url     = "/docs",
    redoc_url    = "/redoc",
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)  # type: ignore
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins     = [FRONTEND_ORIGIN, "http://localhost:3000"],
    allow_credentials = True,
    allow_methods     = ["*"],
    allow_headers     = ["*"],
)


# ─────────────────────────────────────────────────────────────────────────────
# SECURITY — API Key Dependency
# ─────────────────────────────────────────────────────────────────────────────

# Security dependency is now imported from security.py (HMAC timing-safe)
# see: security.verify_api_key


# ─────────────────────────────────────────────────────────────────────────────
# HELPERS
# ─────────────────────────────────────────────────────────────────────────────

def _prediction_to_dict(pred: SpreadPrediction) -> dict:
    """Serialize SpreadPrediction dataclass to a clean JSON-serialisable dict."""
    return {
        "timestamp":            pred.tick.timestamp,
        "nse_price_inr":        pred.tick.nse_price_inr,
        "nyse_price_inr":       pred.tick.nyse_price_inr,
        "usd_inr_rate":         pred.tick.usd_inr_rate,
        "gross_spread":         pred.tick.gross_spread,
        "data_status":          pred.tick.data_status,
        "filtered_spread":      pred.filtered_spread,
        "predicted_spread_5s":  pred.predicted_spread_5s,
        "spread_history":       pred.spread_history[-20:],   # cap at last 20
        "kalman_history":       pred.kalman_history[-20:],
        "latency_ms":           pred.latency_ms,
        "eaa": {
            "gross_profit":  pred.eaa.gross_profit,
            "total_fees":    pred.eaa.total_fees,
            "net_eaa":       pred.eaa.net_eaa,
            "status":        pred.eaa.status,
            "power_mode":    pred.eaa.power_mode,
            "ccu_minted":    pred.eaa.ccu_minted,
            "trade_qty":     pred.eaa.trade_qty,
        },
    }


async def _run_scan_and_ledger() -> dict:
    """Fetch prediction, update blockchain, return serialisable dict."""
    global _scan_counter
    _scan_counter += 1

    pred = await get_spread_prediction()

    if pred.eaa.status == "EXECUTE":
        ledger.record_execute(
            spread   = pred.tick.gross_spread,
            net_eaa  = pred.eaa.net_eaa,
            scan_id  = _scan_counter,
        )
    else:
        ledger.mint_ccu(
            spread          = pred.tick.gross_spread,
            net_eaa         = pred.eaa.net_eaa,
            wattage_saved_w = 850.0,   # simulated: 1000W − 150W = 850W saved
            ccu_kg          = pred.eaa.ccu_minted,
            scan_id         = _scan_counter,
        )

    return _prediction_to_dict(pred)


# ─────────────────────────────────────────────────────────────────────────────
# REST ENDPOINTS
# ─────────────────────────────────────────────────────────────────────────────

@app.get("/health", tags=["System"])
async def health_check() -> dict:
    """Public health endpoint — no API key required."""
    return {
        "status":        "online",
        "kernel":        "GREENARB-V3.0.5-LIVE",
        "node":          "REC-AIML-SEC-D",
        "operator":      "K. VISAGAN",
        "uptime_blocks": len(ledger.chain),
        "merkle_root":   ledger.merkle_root,
    }


@app.get("/api/market-data", tags=["Market Data"])
@limiter.limit(f"{RATE_LIMIT_PM}/minute")
async def get_market_data(
    request:  Request,
    _api_key: str = Depends(verify_api_key),
) -> JSONResponse:
    """
    Returns a single live market tick: NSE price, NYSE ADR price (INR),
    USD/INR FX rate, and raw gross spread.
    """
    pred = await get_spread_prediction()
    tick = pred.tick
    return JSONResponse({
        "timestamp":       tick.timestamp,
        "nse_price_inr":   tick.nse_price_inr,
        "nyse_price_inr":  tick.nyse_price_inr,
        "usd_inr_rate":    tick.usd_inr_rate,
        "gross_spread":    tick.gross_spread,
        "data_status":     tick.data_status,
        "latency_ms":      pred.latency_ms,
    })


@app.get("/api/predictive-spread", tags=["Prediction"])
@limiter.limit(f"{RATE_LIMIT_PM}/minute")
async def get_predictive_spread(
    request:  Request,
    _api_key: str = Depends(verify_api_key),
) -> JSONResponse:
    """
    Full EAA + Kalman prediction endpoint.
    Returns current tick, filtered spread, 5-second-ahead prediction,
    EAA decision, and blockchain block written.
    """
    payload = await _run_scan_and_ledger()
    payload["ledger_summary"] = ledger.summary()
    return JSONResponse(payload)


@app.get("/api/blockchain-audit", tags=["Audit"])
@limiter.limit(f"{RATE_LIMIT_PM}/minute")
async def get_blockchain_audit(
    request:  Request,
    _api_key: str = Depends(verify_api_key),
    limit:    int = 20,
) -> JSONResponse:
    """
    Returns the Merkle root and the most recent blockchain blocks.
    Auditors can independently verify the chain using the SHA-256 hashes.
    """
    limit = max(1, min(limit, 100))   # clamp 1–100
    return JSONResponse({
        "merkle_root":    ledger.merkle_root,
        "summary":        ledger.summary(),
        "recent_blocks":  ledger.recent_blocks(limit),
    })


@app.post("/api/generate-openenv", tags=["Audit"])
@limiter.limit("10/minute")
async def generate_openenv(
    request:  Request,
    _api_key: str = Depends(verify_api_key),
) -> JSONResponse:
    """
    Generates (or regenerates) the openenv.yaml execution snapshot
    and returns it as a string. Call this before each audit submission.
    """
    yaml_str = generate_openenv_yaml(ledger.merkle_root)
    return JSONResponse({
        "message":     "openenv.yaml generated",
        "merkle_root": ledger.merkle_root,
        "yaml":        yaml_str,
    })


# ─────────────────────────────────────────────────────────────────────────────
# WEBSOCKET STREAM — /api/market-data/stream
# ─────────────────────────────────────────────────────────────────────────────

@app.websocket("/api/market-data/stream")
async def market_data_stream(websocket: WebSocket) -> None:
    """
    WebSocket endpoint that pushes a new market tick + EAA decision every 2 s.
    Clients must send the API key as the first message after connecting,
    otherwise the connection is closed with a 4001 code.
    """
    await websocket.accept()

    try:
        # ── Auth handshake ────────────────────────────────────────────────────
        auth_msg = await asyncio.wait_for(websocket.receive_text(), timeout=5.0)
        if auth_msg.strip() != GREENARB_API_KEY:
            await websocket.close(code=4001, reason="Invalid API key")
            return

        await websocket.send_json({"event": "auth_ok", "kernel": "GREENARB-V3.0.5-LIVE"})

        # ── Streaming loop ────────────────────────────────────────────────────
        while True:
            try:
                payload = await _run_scan_and_ledger()
                payload["event"]          = "tick"
                payload["ledger_summary"] = ledger.summary()
                await websocket.send_json(payload)
            except Exception as e:
                await websocket.send_json({"event": "error", "detail": str(e)})

            await asyncio.sleep(2.0)   # ~0.5 ticks/s  (yfinance is not L1 feed)

    except asyncio.TimeoutError:
        await websocket.close(code=4008, reason="Auth timeout")
    except WebSocketDisconnect:
        pass
    except Exception as e:
        print(f"[ws] Stream error: {e}")


# ─────────────────────────────────────────────────────────────────────────────
# ENTRY POINT
# ─────────────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    uvicorn.run(
        "api:app",
        host    = BACKEND_HOST,
        port    = BACKEND_PORT,
        reload  = False,
        workers = 1,   # single-process keeps the in-memory Kalman state consistent
        log_level = "info",
    )
