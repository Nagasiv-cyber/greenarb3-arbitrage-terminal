"""
predictive_router.py — GreenArb 3.0 Predictive Spread Engine
─────────────────────────────────────────────────────────────
• Asynchronously fetches live INFY ADR (NYSE) vs NSE spot prices
• Runs a 1-D Kalman Filter to predict the spread 5 seconds ahead
• Pure-NumPy implementation (Numba disabled: blocked by App Control on host)
• Calculates Efficiency-Adjusted Alpha (EAA)
• Returns a fully typed SpreadPrediction dataclass
"""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass, field
from typing import Deque, List, Tuple
from collections import deque

import numpy as np
import yfinance as yf

# ─── Constants ────────────────────────────────────────────────────────────────
NSE_TICKER      = "INFY.NS"
NYSE_TICKER     = "INFY"
FX_TICKER       = "INR=X"

FEE_RATE                   = 0.0005   # 0.05% institutional round-trip fee
ENERGY_COST_INR            = 0.50     # compute energy cost per scan (INR)
CO2_PER_UNDERCLOCK_KG      = 0.15     # kg CO₂ saved per underclocked scan
EAA_EXECUTE_THRESHOLD      = 50.0     # INR — minimum Net EAA to execute
TRADE_QTY                  = 1_000    # default share block size

# Kalman filter tuning
KALMAN_PROCESS_NOISE   = 1e-4    # Q — how fast the spread can drift
KALMAN_MEASURE_NOISE   = 0.5     # R — how noisy the raw observations are
KALMAN_HISTORY_SIZE    = 60      # ticks to keep in sliding window


# ─────────────────────────────────────────────────────────────────────────────
# NUMBA-ACCELERATED KALMAN FILTER CORE
# ─────────────────────────────────────────────────────────────────────────────

def _kalman_step(
    x_est: float,
    p_est: float,
    z: float,
    Q: float,
    R: float,
) -> Tuple[float, float]:
    """
    Single Kalman Filter predict + update step (constant-velocity model).
    Returns (new_x_est, new_p_est).
    """
    x_pred = x_est
    p_pred = p_est + Q
    K      = p_pred / (p_pred + R)
    x_new  = x_pred + K * (z - x_pred)
    p_new  = (1.0 - K) * p_pred
    return x_new, p_new


def _run_kalman_batch(observations: np.ndarray, Q: float, R: float) -> np.ndarray:
    """
    Run Kalman filter over a full array of observations.
    Returns filtered state estimates (same length as observations).
    """
    n      = len(observations)
    states = np.empty(n)
    x      = float(observations[0])
    p      = 1.0
    for i in range(n):
        x, p       = _kalman_step(x, p, float(observations[i]), Q, R)
        states[i]  = x
    return states


def _predict_next(
    states: np.ndarray,
    n_steps: int,
    Q: float,
    R: float,
) -> float:
    """
    From the final filtered state, extrapolate n_steps ahead.
    Constant-velocity model: predicted state stays at current estimate.
    Returns scalar predicted spread.
    """
    x = float(states[-1])
    p = Q
    for _ in range(n_steps):
        p = p + Q   # covariance grows; state stays constant
    return x


# ─────────────────────────────────────────────────────────────────────────────
# DATA STRUCTURES
# ─────────────────────────────────────────────────────────────────────────────

@dataclass
class MarketTick:
    timestamp:       float
    nse_price_inr:   float
    nyse_price_inr:  float
    usd_inr_rate:    float
    gross_spread:    float
    data_status:     str       # "LIVE" | "DELAYED/CLOSED"


@dataclass
class EAAResult:
    gross_profit:  float
    total_fees:    float
    net_eaa:       float
    status:        str         # "EXECUTE" | "REJECT - UNDERCLOCKING"
    power_mode:    str
    ccu_minted:    float
    trade_qty:     int = TRADE_QTY


@dataclass
class SpreadPrediction:
    tick:                MarketTick
    eaa:                 EAAResult
    filtered_spread:     float         # Kalman-smoothed current spread
    predicted_spread_5s: float         # predicted spread ~5s ahead
    spread_history:      List[float]   # last N raw observations
    kalman_history:      List[float]   # last N filtered values
    latency_ms:          float         # total compute latency


# ─────────────────────────────────────────────────────────────────────────────
# MARKET DATA FETCHER
# ─────────────────────────────────────────────────────────────────────────────

def _safe_price(symbol: str) -> float | None:
    """Synchronously fetch latest price with 3-layer fallback."""
    try:
        tkr   = yf.Ticker(symbol)
        info  = tkr.fast_info
        price = getattr(info, "last_price",     None)
        if not price:
            price = getattr(info, "previous_close", None)
        if not price:
            hist  = tkr.history(period="1d", interval="1m")
            if not hist.empty:
                price = float(hist["Close"].iloc[-1])
        return float(price) if price else None
    except Exception:
        return None


async def fetch_market_tick() -> MarketTick:
    """
    Async wrapper: runs blocking yfinance calls in thread pool
    so FastAPI's event loop is never blocked.
    """
    loop = asyncio.get_event_loop()

    nse_price_inr,  nyse_price_usd, usd_inr_rate = await asyncio.gather(
        loop.run_in_executor(None, _safe_price, NSE_TICKER),
        loop.run_in_executor(None, _safe_price, NYSE_TICKER),
        loop.run_in_executor(None, _safe_price, FX_TICKER),
    )

    status = "LIVE"
    if nse_price_inr is None:
        nse_price_inr = 1_425.50;  status = "DELAYED/CLOSED"
    if nyse_price_usd is None:
        nyse_price_usd = 17.35;    status = "DELAYED/CLOSED"
    if usd_inr_rate is None:
        usd_inr_rate = 83.50;      status = "DELAYED/CLOSED"

    nyse_price_inr = nyse_price_usd * usd_inr_rate
    gross_spread   = nyse_price_inr - nse_price_inr

    return MarketTick(
        timestamp      = time.time(),
        nse_price_inr  = round(nse_price_inr,  2),
        nyse_price_inr = round(nyse_price_inr, 2),
        usd_inr_rate   = round(usd_inr_rate,   4),
        gross_spread   = round(gross_spread,   2),
        data_status    = status,
    )


# ─────────────────────────────────────────────────────────────────────────────
# EAA GATE
# ─────────────────────────────────────────────────────────────────────────────

def compute_eaa(gross_spread: float, nse_price: float, trade_qty: int = TRADE_QTY) -> EAAResult:
    gross_profit = gross_spread  * trade_qty
    total_fees   = nse_price     * trade_qty * FEE_RATE
    net_eaa      = gross_profit  - total_fees - ENERGY_COST_INR

    if net_eaa > EAA_EXECUTE_THRESHOLD:
        return EAAResult(
            gross_profit = round(gross_profit, 2),
            total_fees   = round(total_fees,   2),
            net_eaa      = round(net_eaa,      2),
            status       = "EXECUTE",
            power_mode   = "1000W (Peak)",
            ccu_minted   = 0.0,
        )
    else:
        return EAAResult(
            gross_profit = round(gross_profit, 2),
            total_fees   = round(total_fees,   2),
            net_eaa      = round(net_eaa,      2),
            status       = "REJECT - UNDERCLOCKING",
            power_mode   = "150W (Eco)",
            ccu_minted   = CO2_PER_UNDERCLOCK_KG,
        )


# ─────────────────────────────────────────────────────────────────────────────
# KALMAN STATE — Persistent sliding window (in-process singleton)
# ─────────────────────────────────────────────────────────────────────────────

_spread_window: Deque[float] = deque(maxlen=KALMAN_HISTORY_SIZE)
_kalman_window: Deque[float] = deque(maxlen=KALMAN_HISTORY_SIZE)
_kalman_x: float = 0.0
_kalman_p: float = 1.0


def _update_kalman(new_spread: float) -> Tuple[float, float]:
    """
    Update the global Kalman state with a new observation.
    Returns (filtered_spread, predicted_5s_ahead).
    """
    global _kalman_x, _kalman_p

    _spread_window.append(new_spread)

    # Step the Kalman filter
    _kalman_x, _kalman_p = _kalman_step(
        _kalman_x, _kalman_p,
        new_spread,
        KALMAN_PROCESS_NOISE,
        KALMAN_MEASURE_NOISE,
    )
    _kalman_window.append(_kalman_x)

    # Predict 5 ticks ahead (each tick ≈ 1s under live polling)
    predicted = _predict_next(
        np.array(list(_kalman_window), dtype=np.float64),
        n_steps   = 5,
        Q         = KALMAN_PROCESS_NOISE,
        R         = KALMAN_MEASURE_NOISE,
    )

    return round(float(_kalman_x), 4), round(float(predicted), 4)


# ─────────────────────────────────────────────────────────────────────────────
# MAIN PUBLIC FUNCTION
# ─────────────────────────────────────────────────────────────────────────────

async def get_spread_prediction() -> SpreadPrediction:
    """
    Full pipeline:
    1. Fetch live tick asynchronously.
    2. Run Kalman filter update (Numba-accelerated).
    3. Compute EAA gate.
    4. Return typed SpreadPrediction.
    """
    t0   = time.perf_counter()
    tick = await fetch_market_tick()

    # Seed Kalman with price-equivalent if window is empty
    global _kalman_x
    if len(_spread_window) == 0:
        _kalman_x = tick.gross_spread

    filtered, predicted = _update_kalman(tick.gross_spread)
    eaa                 = compute_eaa(tick.gross_spread, tick.nse_price_inr)
    latency             = (time.perf_counter() - t0) * 1000  # ms

    return SpreadPrediction(
        tick                = tick,
        eaa                 = eaa,
        filtered_spread     = filtered,
        predicted_spread_5s = predicted,
        spread_history      = list(_spread_window),
        kalman_history      = list(_kalman_window),
        latency_ms          = round(latency, 2),
    )
