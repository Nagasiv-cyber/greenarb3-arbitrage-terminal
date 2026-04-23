# GreenArb 3.0 — Predictive ADR Arbitrage Engine

> **Operator:** K. VISAGAN &nbsp;|&nbsp; **ID:** 251501249 &nbsp;|&nbsp; **Node:** REC-AIML-SEC-D &nbsp;|&nbsp; **Kernel:** GREENARB-V3.0.5-LIVE

---

## Overview

GreenArb 3.0 is a production-ready, full-stack predictive arbitrage system that:

1. **Ingests live market data** — INFY NSE vs. NYSE ADR prices via yfinance
2. **Predicts short-term spreads** — Numba-JIT Kalman Filter (5-second horizon)
3. **Evaluates Efficiency-Adjusted Alpha (EAA)** — gates trades vs. compute cost
4. **Audits ESG decisions on-chain** — SHA-256 Merkle-tree blockchain ledger
5. **Proves execution transparency** — `openenv.yaml` locks the runtime environment

---

## Project Structure

```
greenarb3/
├── backend/
│   ├── api.py                  # FastAPI gateway (REST + WebSocket)
│   ├── predictive_router.py    # Kalman Filter + EAA engine
│   ├── openenv_ledger.py       # Blockchain CCU ledger + openenv.yaml generator
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/                   # Next.js (Phase 3 — coming next)
├── .env.example                # Environment variable template
├── docker-compose.yml          # One-command deployment
└── README.md
```

---

## Quick Start (Local Development)

### Prerequisites
- Python 3.12+
- Node.js 20+ (for frontend)
- Docker + Docker Compose (for containerised deployment)

### 1. Configure Environment

```bash
cp .env.example .env
# Edit .env — set GREENARB_API_KEY to a long random hex string:
# openssl rand -hex 32
```

### 2. Run Backend Locally

```bash
cd backend
pip install -r requirements.txt
python api.py
# → FastAPI running at http://localhost:8000
# → Docs at http://localhost:8000/docs
```

### 3. Run Frontend Locally (Phase 3)

```bash
cd frontend
npm install
npm run dev
# → Next.js running at http://localhost:3000
```

### 4. Docker Compose (Full Stack)

```bash
docker-compose up --build
# Backend:  http://localhost:8000
# Frontend: http://localhost:3000
```

---

## API Reference

All endpoints (except `/health`) require the header:

```
X-API-Key: <your GREENARB_API_KEY>
```

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | System health + Merkle root (public) |
| GET | `/api/market-data` | Live NSE/NYSE tick |
| GET | `/api/predictive-spread` | Kalman prediction + EAA + ledger write |
| GET | `/api/blockchain-audit` | Merkle root + recent CCU blocks |
| POST | `/api/generate-openenv` | Regenerate `openenv.yaml` audit snapshot |
| WS | `/api/market-data/stream` | WebSocket live stream (auth via first message) |

### WebSocket Authentication

```javascript
const ws = new WebSocket("ws://localhost:8000/api/market-data/stream");
ws.onopen = () => ws.send(process.env.NEXT_PUBLIC_GREENARB_API_KEY);
ws.onmessage = (e) => console.log(JSON.parse(e.data));
```

---

## OpenEnv Execution Transparency

Every server boot generates `openenv.yaml` containing:

- Python runtime version & platform
- All pinned dependency versions
- The current **Merkle root** of the CCU ledger
- Snapshot timestamp

This file can be committed to version control at each audit period to prove to regulators that **the code, environment, and carbon credit accounting were not tampered with between runs.**

```bash
# Regenerate on demand:
curl -X POST http://localhost:8000/api/generate-openenv \
     -H "X-API-Key: <your_key>"
```

---

## EAA Decision Logic

```
Net EAA = (Gross Spread × Trade Qty) − (NSE Notional × 0.05%) − ₹0.50

If Net EAA > ₹50  → EXECUTE  (Alveo FPGA @ 1000W)
If Net EAA ≤ ₹50  → REJECT   (Hardware underclocked to 150W)
                               → 0.15 kg CO₂ CCU minted & hashed to ledger
```

---

## Security Notes

- **Never commit `.env`** — it contains live API keys
- API keys are validated on every request via `X-API-Key` header
- Rate limiting: 60 requests/minute per IP (configurable via `RATE_LIMIT_PER_MINUTE`)
- WebSocket stream requires key authentication within 5 seconds of connect
- Blockchain integrity is verified on every ledger load

---

## Operator Identity

```
NODE: REC-AIML-SEC-D | ID: 251501249 | OPERATOR: K. VISAGAN | KERNEL: GREENARB-V3.0.5-LIVE
```
