'use client';
// components/DashboardLayout.tsx — Bloomberg Terminal Shell (scrollable)

import React, { useState, useEffect } from 'react';
import { WsStatus } from '@/types/market';

interface Props {
  children:    React.ReactNode;
  status:      WsStatus;
  latency:     number;
  totalBlocks: number;
  merkleRoot:  string;
}

const STATUS_STYLES: Record<WsStatus, string> = {
  authenticated: 'text-cyber-green',
  connecting:    'text-cyber-orange animate-pulse',
  disconnected:  'text-cyber-red',
  error:         'text-cyber-red animate-pulse',
};

const STATUS_LABELS: Record<WsStatus, string> = {
  authenticated: '● LIVE',
  connecting:    '◌ CONNECTING',
  disconnected:  '○ OFFLINE',
  error:         '✕ ERROR',
};

export default function DashboardLayout({ children, status, latency, totalBlocks, merkleRoot }: Props) {
  const [now, setNow] = useState('');

  useEffect(() => {
    const fmt = () => new Date().toISOString().replace('T', ' ').slice(0, 19) + 'Z';
    setNow(fmt());
    const id = setInterval(() => setNow(fmt()), 1_000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="min-h-screen bg-cyber-bg font-mono text-cyber-text flex flex-col">

      {/* ── Scanline overlay ─────────────────────────────────────── */}
      <div
        className="pointer-events-none fixed inset-0 z-50 opacity-[0.03]"
        style={{
          backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 2px, #00ff9d 2px, #00ff9d 3px)',
          backgroundSize: '100% 4px',
        }}
      />

      {/* ── Sticky Header ────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 border-b border-cyber-dim bg-cyber-bg2 px-4 py-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-4">
            <span className="text-cyber-green text-sm tracking-[4px] uppercase font-bold">
              ⚡ GreenArb 3.0
            </span>
            <span className="text-cyber-muted text-xs">|</span>
            <span className="text-cyber-text text-xs tracking-[2px] uppercase opacity-70">
              Live ADR Arbitrage: NSE vs NYSE
            </span>
          </div>
          <div className="flex items-center gap-4 text-xs tracking-widest flex-wrap">
            <span className={STATUS_STYLES[status]}>{STATUS_LABELS[status]}</span>
            <span className="text-cyber-muted">
              LAT: <span className="text-cyber-text">{latency.toFixed(0)}ms</span>
            </span>
            <span className="text-cyber-muted">
              BLOCKS: <span className="text-cyber-green">{totalBlocks}</span>
            </span>
            <span className="text-cyber-muted">
              FEED: <span className="text-cyber-text">yFinance</span>
            </span>
          </div>
        </div>
        <div className="mt-1 text-[10px] text-cyber-muted tracking-widest truncate">
          MERKLE ROOT: <span className="text-cyber-dim">{merkleRoot || '—'}</span>
        </div>
      </header>

      {/* ── Scrollable Main Content ───────────────────────────────── */}
      <main className="flex-1 p-3">
        {children}
      </main>

      {/* ── Footer ───────────────────────────────────────────────── */}
      <footer className="border-t border-cyber-dim bg-cyber-bg2 px-4 py-2">
        <div className="flex items-center justify-between flex-wrap gap-2 text-[10px] tracking-[2px] text-cyber-muted">
          <span>
            NODE: REC-AIML-SEC-D &nbsp;|&nbsp; ID: 251501249 &nbsp;|&nbsp;
            OPERATOR: K. VISAGAN &nbsp;|&nbsp; KERNEL: GREENARB-V3.0.5-LIVE
          </span>
          <span className="text-cyber-dim">{now}</span>
        </div>
      </footer>
    </div>
  );
}
