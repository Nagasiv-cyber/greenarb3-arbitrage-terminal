'use client';
// components/BlockchainLedger.tsx — Terminal-style SHA-256 hash stream

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { AuditResponse, BlockRecord, LedgerSummary } from '@/types/market';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000';
const API_KEY  = process.env.NEXT_PUBLIC_GREENARB_API_KEY ?? 'dev-insecure-key-change-me';

const EVENT_COLORS: Record<string, string> = {
  GENESIS:    '#4a6a5a',
  CCU_MINT:   '#ffaa44',
  EXECUTE:    '#00ff9d',
};

function shortHash(h: string) {
  return `${h.slice(0, 12)}…${h.slice(-8)}`;
}

function BlockRow({ block }: { block: BlockRecord }) {
  const color = EVENT_COLORS[block.event_type] ?? '#c8d6e5';
  const dt    = new Date(block.timestamp * 1000).toISOString().slice(11, 19);

  return (
    <div className="flex items-start gap-2 py-1.5 border-b border-cyber-bg hover:bg-cyber-bg2 transition-colors">
      <span className="text-cyber-muted text-[9px] w-5 text-right flex-shrink-0">#{block.index}</span>
      <span className="text-[9px] text-cyber-muted flex-shrink-0 w-16">{dt}Z</span>
      <span className="text-[9px] font-bold flex-shrink-0 w-20" style={{ color }}>
        {block.event_type}
      </span>
      <span className="text-[9px] text-cyber-dim font-mono truncate flex-1">
        {shortHash(block.hash)}
      </span>
      {block.event_type === 'CCU_MINT' && (
        <span className="text-[9px] text-[#ffaa44] flex-shrink-0">
          +{String(block.payload.ccu_minted_kg ?? 0.15)}kg
        </span>
      )}
    </div>
  );
}

export default function BlockchainLedger({ liveSummary }: { liveSummary?: LedgerSummary }) {
  const [audit,   setAudit]   = useState<AuditResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const fetchAudit = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/blockchain-audit?limit=50`, {
        headers: { 'X-API-Key': API_KEY },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: AuditResponse = await res.json();
      setAudit(data);
      setError(null);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAudit();
    const id = setInterval(fetchAudit, 5_000);
    return () => clearInterval(id);
  }, [fetchAudit]);

  // Auto-scroll to bottom when new blocks arrive
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [audit?.recent_blocks.length]);

  const summary = liveSummary ?? audit?.summary;
  const blocks  = audit?.recent_blocks ?? [];
  const root    = audit?.merkle_root ?? '—';

  return (
    <div className="bg-cyber-bg2 border border-cyber-border rounded p-3 flex flex-col h-full">

      {/* Header */}
      <div className="flex items-center justify-between mb-2 flex-shrink-0">
        <span className="text-cyber-green text-[10px] tracking-[3px] uppercase">
          ▸ Immutable Power Ledger
        </span>
        <div className="flex gap-3 text-[9px] text-cyber-muted">
          <span>BLOCKS: <span className="text-cyber-green">{summary?.total_blocks ?? '—'}</span></span>
          <span>CCU: <span className="text-[#ffaa44]">{summary?.total_ccu_kg?.toFixed(3) ?? '—'} kg</span></span>
          <span className={summary?.chain_valid ? 'text-cyber-green' : 'text-cyber-red'}>
            {summary?.chain_valid ? '✓ VALID' : '✕ TAMPERED'}
          </span>
        </div>
      </div>

      {/* Merkle root */}
      <div className="bg-cyber-bg border border-cyber-dim rounded px-2 py-1 mb-2 flex-shrink-0">
        <span className="text-[9px] text-cyber-muted">MERKLE ROOT: </span>
        <span className="text-[9px] text-cyber-green font-mono break-all">{root}</span>
      </div>

      {/* Column headers */}
      <div className="flex gap-2 text-[9px] text-cyber-muted border-b border-cyber-dim pb-1 mb-1 flex-shrink-0">
        <span className="w-5 text-right">#</span>
        <span className="w-16">TIME</span>
        <span className="w-20">EVENT</span>
        <span className="flex-1">SHA-256 HASH</span>
        <span>CCU</span>
      </div>

      {/* Block list — scrollable */}
      <div className="flex-1 overflow-y-auto min-h-0 scrollbar-thin">
        {loading && (
          <p className="text-cyber-muted text-[10px] text-center py-4 animate-pulse">
            Loading ledger…
          </p>
        )}
        {error && (
          <p className="text-cyber-red text-[10px] text-center py-4">{error}</p>
        )}
        {!loading && blocks.length === 0 && (
          <p className="text-cyber-muted text-[10px] text-center py-4">No blocks yet.</p>
        )}
        {[...blocks].reverse().map((b) => (
          <BlockRow key={b.index} block={b} />
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Legend */}
      <div className="flex gap-3 mt-2 pt-2 border-t border-cyber-border flex-shrink-0">
        {Object.entries(EVENT_COLORS).map(([k, c]) => (
          <div key={k} className="flex items-center gap-1">
            <span className="inline-block w-2 h-2 rounded-full" style={{ background: c }} />
            <span className="text-[9px]" style={{ color: c }}>{k}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
