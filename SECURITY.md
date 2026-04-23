# GreenArb 3.0 — Security Policy

> **Operator:** K. VISAGAN &nbsp;|&nbsp; **Node:** REC-AIML-SEC-D &nbsp;|&nbsp; **Kernel:** GREENARB-V3.0.5-LIVE

---

## Security Architecture Overview

GreenArb 3.0 implements defence-in-depth across four layers:

```
Internet → [Nginx: Rate Limit + TLS + Headers] → [FastAPI: HMAC Auth + Threat Detection] → [Ledger: SHA-256 Chain] → [Audit Log: JSONL]
```

---

## Layer 1: Network Security (Nginx)

### Rate Limiting
| Zone | Limit | Burst |
|------|-------|-------|
| API endpoints `/api/*` | 60 req/min per IP | 20 |
| WebSocket `/api/market-data/stream` | 10 connections/min | 5 |
| Max concurrent connections | 50 per IP | — |

### HTTP Security Headers

Every response includes:

| Header | Value |
|--------|-------|
| `X-Frame-Options` | `DENY` |
| `X-Content-Type-Options` | `nosniff` |
| `X-XSS-Protection` | `1; mode=block` |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Content-Security-Policy` | Restrict to `self` + Google Fonts only |
| `Permissions-Policy` | Deny geo, mic, camera |
| `Cache-Control` | `no-store` on API responses |

### TLS Configuration (Production)

```bash
# Generate certificate via Let's Encrypt
certbot certonly --standalone -d greenarb.yourdomain.com
# Certs will be at /etc/letsencrypt/live/greenarb.yourdomain.com/
# Mount into nginx container — see docker-compose.prod.yml
```

---

## Layer 2: Application Security (FastAPI)

### API Key Authentication

All endpoints (except `/health`) require:
```
X-API-Key: <64-char hex secret>
```

**Implementation** (`security.py`):
- Key is **never compared directly** — HMAC-SHA256 derivation prevents timing attacks
- `hmac.compare_digest()` used for constant-time comparison
- 401 if header absent, 403 if invalid

**Generate a secure key:**
```bash
openssl rand -hex 32
```

### Threat Detection

Incoming request paths and headers are scanned for:
- SQL injection patterns (`UNION SELECT`, `DROP TABLE`)
- Path traversal (`../`, `..\`)
- XSS probes (`<script>`)
- Shell injection (`;ls`, `;cat`)

Blocked requests return `400 Bad Request` before reaching any handler.

### WebSocket Authentication

```
1. Client connects to ws://host/api/market-data/stream
2. Client sends API key as raw text (first message, within 5s)
3. Server validates — closes with code 4001 if invalid
4. Server sends {"event": "auth_ok"} on success
5. Tick stream begins
```

---

## Layer 3: Data Integrity (Blockchain Ledger)

Every CCU mint and trade execution is written as a SHA-256 linked block:

```
Block N hash = SHA-256(index + timestamp + event_type + payload + prev_hash + nonce)
```

**Merkle Tree:**
- All block hashes are combined into a Merkle tree
- Root is exposed at `GET /api/blockchain-audit`
- Root is embedded in `openenv.yaml` at every boot
- Auditors can independently compute the root and verify chain integrity

**Tamper Detection:**
- On every restart, the full chain is loaded and integrity-validated
- Any hash mismatch → server logs a `WARNING` and re-initialises

---

## Layer 4: Audit Trail

### Structured Audit Log (`data/audit.jsonl`)

Every API request is logged as a JSONL record:
```json
{"ts":"2026-04-23T14:00:00Z","event":"API_CALL","request_id":"uuid","client_ip":"1.2.3.4","endpoint":"/api/predictive-spread"}
```

Compatible with: **Splunk**, **ELK Stack**, **CloudWatch Logs**, **Datadog**.

---

## Secrets Management

### Rules
1. **Never hardcode** API keys or exchange credentials in source code
2. **Never commit `.env`** — only `.env.example` is committed
3. **Rotate keys** every 90 days or immediately after any suspected exposure
4. In production, use **Docker Secrets** or a vault (HashiCorp Vault / AWS Secrets Manager)

### Docker Secrets (Production)
```yaml
# In docker-compose.prod.yml
secrets:
  greenarb_api_key:
    external: true  # managed by docker swarm secrets

# Usage: docker secret create greenarb_api_key <(echo -n "your-key")
```

---

## Dependency Security

```bash
# Audit Python dependencies
pip-audit -r backend/requirements.txt

# Audit Node dependencies
cd frontend && npm audit

# Fix non-breaking vulnerabilities
npm audit fix
```

---

## Reporting Vulnerabilities

To report a security issue in GreenArb 3.0, contact the operator directly:

**Operator:** K. VISAGAN &nbsp;|&nbsp; **ID:** 251501249 &nbsp;|&nbsp; **Node:** REC-AIML-SEC-D

Please include:
- Affected component and version
- Steps to reproduce
- Potential impact assessment

---

## Compliance & ESG Audit

GreenArb's CCU (Carbon Credit Unit) accounting follows:

| Standard | Scope |
|----------|-------|
| **VCS** (Verified Carbon Standard) | Carbon credit methodology |
| **ISO/IEC 14064-3** | GHG verification |
| **SHA-256 Merkle Chain** | Tamper-evident ledger |
| **openenv.yaml** | Execution environment attestation |

Auditors should:
1. Call `POST /api/generate-openenv` to regenerate the snapshot
2. Compare `merkle_root` in `openenv.yaml` with `GET /api/blockchain-audit`
3. Verify `chain_valid: true` in the audit response
4. Request the `data/audit.jsonl` file for full request-level tracing
