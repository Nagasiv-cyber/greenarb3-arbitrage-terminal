"""
openenv_ledger.py — GreenArb 3.0 Blockchain Audit Ledger
──────────────────────────────────────────────────────────
• SHA-256 Merkle-chain blockchain for CCU (Carbon Credit Unit) events
• Every underclocked scan writes an immutable, hash-linked block
• Merkle root is computed on demand for external auditors
• Generates openenv.yaml to lock the execution environment
• Ledger is persisted to disk as JSON for crash recovery
"""

from __future__ import annotations

import hashlib
import json
import os
import time
from dataclasses import dataclass, asdict, field
from pathlib import Path
from typing import List, Optional

import yaml  # PyYAML

# ─── Config ───────────────────────────────────────────────────────────────────
LEDGER_PATH    = Path(os.getenv("LEDGER_PERSIST_PATH", "./data/ledger.json"))
OPENENV_PATH   = Path("./openenv.yaml")
GREENARB_VER   = "3.0.5-LIVE"
OPERATOR_ID    = "251501249"
OPERATOR_NAME  = "K. VISAGAN"
NODE_ID        = "REC-AIML-SEC-D"


# ─────────────────────────────────────────────────────────────────────────────
# BLOCK DATACLASS
# ─────────────────────────────────────────────────────────────────────────────

@dataclass
class Block:
    index:          int
    timestamp:      float
    event_type:     str        # "GENESIS" | "CCU_MINT" | "EXECUTE"
    payload:        dict       # arbitrary event data
    previous_hash:  str
    nonce:          int = 0
    hash:           str = field(default="", init=False)

    def __post_init__(self) -> None:
        self.hash = self._compute_hash()

    def _compute_hash(self) -> str:
        raw = json.dumps({
            "index":         self.index,
            "timestamp":     self.timestamp,
            "event_type":    self.event_type,
            "payload":       self.payload,
            "previous_hash": self.previous_hash,
            "nonce":         self.nonce,
        }, sort_keys=True)
        return hashlib.sha256(raw.encode()).hexdigest()

    def to_dict(self) -> dict:
        d = asdict(self)
        d["hash"] = self.hash
        return d


# ─────────────────────────────────────────────────────────────────────────────
# MERKLE TREE
# ─────────────────────────────────────────────────────────────────────────────

def _sha256(data: str) -> str:
    return hashlib.sha256(data.encode()).hexdigest()


def compute_merkle_root(hashes: List[str]) -> str:
    """
    Compute Merkle root of a list of hex-string hashes.
    Returns the single root hash. Returns all-zeros for empty input.
    """
    if not hashes:
        return "0" * 64

    layer = list(hashes)
    while len(layer) > 1:
        # Pad to even length
        if len(layer) % 2 != 0:
            layer.append(layer[-1])
        layer = [
            _sha256(layer[i] + layer[i + 1])
            for i in range(0, len(layer), 2)
        ]

    return layer[0]


# ─────────────────────────────────────────────────────────────────────────────
# BLOCKCHAIN
# ─────────────────────────────────────────────────────────────────────────────

class GreenArbChain:
    """
    Append-only SHA-256 linked blockchain for CCU audit events.
    Thread-safe via asyncio — do not call from multiple threads simultaneously.
    """

    def __init__(self) -> None:
        self.chain: List[Block] = []
        self._load_or_init()

    # ── Persistence ──────────────────────────────────────────────────────────

    def _load_or_init(self) -> None:
        """Load existing ledger from disk, or create genesis block."""
        if LEDGER_PATH.exists():
            try:
                data   = json.loads(LEDGER_PATH.read_text(encoding="utf-8"))
                blocks = data.get("chain", [])
                self.chain = [self._block_from_dict(b) for b in blocks]
                # Validate integrity on load
                if not self._is_valid():
                    raise ValueError("Ledger integrity check failed — chain tampered.")
                return
            except Exception as e:
                print(f"[ledger] WARNING: Could not load ledger: {e}. Re-initialising.")

        self._create_genesis()

    def _save(self) -> None:
        LEDGER_PATH.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "version":      GREENARB_VER,
            "node":         NODE_ID,
            "operator":     OPERATOR_NAME,
            "merkle_root":  self.merkle_root,
            "chain":        [b.to_dict() for b in self.chain],
        }
        LEDGER_PATH.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    @staticmethod
    def _block_from_dict(d: dict) -> Block:
        b = Block(
            index         = d["index"],
            timestamp     = d["timestamp"],
            event_type    = d["event_type"],
            payload       = d["payload"],
            previous_hash = d["previous_hash"],
            nonce         = d.get("nonce", 0),
        )
        # Override hash from disk (already computed on creation)
        b.hash = d["hash"]
        return b

    # ── Genesis ───────────────────────────────────────────────────────────────

    def _create_genesis(self) -> None:
        genesis = Block(
            index         = 0,
            timestamp     = time.time(),
            event_type    = "GENESIS",
            payload       = {
                "message":   "GreenArb 3.0 CCU Ledger — Genesis Block",
                "version":   GREENARB_VER,
                "operator":  OPERATOR_NAME,
                "node":      NODE_ID,
            },
            previous_hash = "0" * 64,
        )
        self.chain = [genesis]
        self._save()

    # ── Add Block ─────────────────────────────────────────────────────────────

    def add_block(
        self,
        event_type:    str,
        payload:       dict,
    ) -> Block:
        """
        Append a new block to the chain and persist to disk.
        Returns the newly created block.
        """
        prev   = self.chain[-1]
        block  = Block(
            index         = len(self.chain),
            timestamp     = time.time(),
            event_type    = event_type,
            payload       = payload,
            previous_hash = prev.hash,
        )
        self.chain.append(block)
        self._save()
        return block

    # ── CCU Mint (Convenience) ────────────────────────────────────────────────

    def mint_ccu(
        self,
        spread:          float,
        net_eaa:         float,
        wattage_saved_w: float,
        ccu_kg:          float,
        scan_id:         int,
    ) -> Block:
        """
        Record a Carbon Credit Unit minting event (triggered by underclocking).
        """
        return self.add_block(
            event_type = "CCU_MINT",
            payload    = {
                "scan_id":         scan_id,
                "spread_inr":      spread,
                "net_eaa_inr":     net_eaa,
                "wattage_saved_w": wattage_saved_w,
                "ccu_minted_kg":   ccu_kg,
                "timestamp_iso":   time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            },
        )

    # ── Execute Record ────────────────────────────────────────────────────────

    def record_execute(
        self,
        spread:   float,
        net_eaa:  float,
        scan_id:  int,
    ) -> Block:
        """
        Record a successful trade execution event.
        """
        return self.add_block(
            event_type = "EXECUTE",
            payload    = {
                "scan_id":        scan_id,
                "spread_inr":     spread,
                "net_eaa_inr":    net_eaa,
                "power_mode":     "1000W (Peak)",
                "timestamp_iso":  time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            },
        )

    # ── Integrity Check ───────────────────────────────────────────────────────

    def _is_valid(self) -> bool:
        for i in range(1, len(self.chain)):
            curr = self.chain[i]
            prev = self.chain[i - 1]
            if curr.previous_hash != prev.hash:
                return False
            if curr.hash != curr._compute_hash():
                return False
        return True

    # ── Merkle Root ───────────────────────────────────────────────────────────

    @property
    def merkle_root(self) -> str:
        return compute_merkle_root([b.hash for b in self.chain])

    # ── Summary ───────────────────────────────────────────────────────────────

    def summary(self) -> dict:
        ccu_blocks  = [b for b in self.chain if b.event_type == "CCU_MINT"]
        exec_blocks = [b for b in self.chain if b.event_type == "EXECUTE"]
        total_ccu   = sum(b.payload.get("ccu_minted_kg", 0.0) for b in ccu_blocks)

        return {
            "total_blocks":    len(self.chain),
            "ccu_events":      len(ccu_blocks),
            "execute_events":  len(exec_blocks),
            "total_ccu_kg":    round(total_ccu, 4),
            "merkle_root":     self.merkle_root,
            "chain_valid":     self._is_valid(),
            "latest_hash":     self.chain[-1].hash if self.chain else "N/A",
        }

    def recent_blocks(self, n: int = 20) -> List[dict]:
        return [b.to_dict() for b in reversed(self.chain[-n:])]


# ─────────────────────────────────────────────────────────────────────────────
# OPENENV.YAML GENERATOR
# ─────────────────────────────────────────────────────────────────────────────

def generate_openenv_yaml(merkle_root: str) -> str:
    """
    Generate an openenv.yaml snapshot that captures the current execution
    environment. This file can be committed alongside each audit period so
    that auditors can verify exactly what code & dependencies were running.
    """
    import sys, platform

    config = {
        "openenv": {
            "version":   "1.0",
            "kernel":    f"GREENARB-V{GREENARB_VER}",
            "node":      NODE_ID,
            "operator":  OPERATOR_NAME,
            "operator_id": OPERATOR_ID,
        },
        "runtime": {
            "python":    sys.version,
            "platform":  platform.platform(),
            "processor": platform.processor(),
        },
        "ledger": {
            "merkle_root":     merkle_root,
            "snapshot_time":   time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "ledger_path":     str(LEDGER_PATH),
        },
        "dependencies": {
            "fastapi":       ">=0.111.0",
            "uvicorn":       ">=0.29.0",
            "yfinance":      ">=0.2.40",
            "scikit-learn":  ">=1.4.0",
            "numba":         ">=0.59.0",
            "numpy":         ">=1.26.0",
            "pandas":        ">=2.0.0",
            "pyyaml":        ">=6.0.1",
            "slowapi":       ">=0.1.9",
        },
        "security": {
            "api_key_auth":   True,
            "rate_limiting":  True,
            "chain_algo":     "SHA-256",
            "merkle_tree":    True,
        },
    }

    yaml_str = yaml.dump(config, default_flow_style=False, sort_keys=False)

    try:
        OPENENV_PATH.write_text(yaml_str, encoding="utf-8")
    except Exception as e:
        print(f"[ledger] Could not write openenv.yaml: {e}")

    return yaml_str


# ─────────────────────────────────────────────────────────────────────────────
# MODULE-LEVEL SINGLETON (imported by api.py)
# ─────────────────────────────────────────────────────────────────────────────

ledger = GreenArbChain()
