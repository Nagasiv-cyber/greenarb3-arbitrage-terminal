'use client';
// components/HardwareGate.tsx — EAA Decision Gate Visual

import React from 'react';
import { EAAResult, WsStatus } from '@/types/market';

interface Props {
  eaa:    EAAResult | null;
  status: WsStatus;
  scanCount: number;
  totalCcu:  number;
}

function MetricPill({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="bg-cyber-bg border border-cyber-border rounded px-3 py-2">
      <div className="text-[9px] tracking-[2px] text-cyber-muted uppercase mb-1">{label}</div>
      <div className="text-sm font-bold" style={{ color: color ?? '#c8d6e5' }}>{value}</div>
    </div>
  );
}

export default function HardwareGate({ eaa, status, scanCount, totalCcu }: Props) {
  const isExecute  = eaa?.status === 'EXECUTE';
  const isLoading  = status !== 'authenticated' || !eaa;

  const gateColor  = isLoading ? '#4a6a5a' : isExecute ? '#00ff9d' : '#ff8c00';
  const gateBg     = isLoading ? 'bg-cyber-bg'
    : isExecute ? 'bg-[#001a0d]' : 'bg-[#1a0800]';
  const animClass  = isLoading ? ''
    : isExecute ? 'animate-pulse-green' : 'animate-pulse-red';

  const wattage    = isExecute ? 1000 : isLoading ? 0 : 150;
  const wattPct    = (wattage / 1000) * 100;

  return (
    <div className={`${gateBg} border rounded p-3 flex flex-col gap-3 h-full ${animClass}`}
      style={{ borderColor: gateColor + '66' }}>

      {/* Status banner */}
      <div className="flex items-center justify-between flex-shrink-0">
        <span className="text-[10px] tracking-[3px] uppercase text-cyber-muted">
          ▸ Hardware Gate — Alveo FPGA
        </span>
        <span className="text-[10px] tracking-widest" style={{ color: gateColor }}>
          {isLoading ? '⌛ AWAITING FEED' : isExecute ? '✅ ARMED' : '⬇ ECO MODE'}
        </span>
      </div>

      {/* Big status label */}
      <div className="text-center py-2 flex-shrink-0">
        {isLoading ? (
          <p className="text-cyber-muted text-sm tracking-widest animate-pulse">AWAITING DATA…</p>
        ) : isExecute ? (
          <>
            <p className="text-cyber-green text-base font-bold tracking-[3px]">ALPHA SECURED</p>
            <p className="text-cyber-green text-xs tracking-widest opacity-70 mt-1">
              Initiating Alveo FPGA Execution
            </p>
          </>
        ) : (
          <>
            <p className="text-cyber-orange text-base font-bold tracking-[3px]">ENERGY BLEED</p>
            <p className="text-[#ff8c00] text-xs tracking-widest opacity-70 mt-1">
              Hardware underclocked → Harvesting CCUs
            </p>
          </>
        )}
      </div>

      {/* Wattage bar */}
      <div className="flex-shrink-0">
        <div className="flex justify-between text-[9px] text-cyber-muted mb-1">
          <span>SERVER POWER</span>
          <span style={{ color: gateColor }}>{wattage}W / 1000W</span>
        </div>
        <div className="h-2 bg-cyber-bg rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-700"
            style={{
              width: `${wattPct}%`,
              background: isExecute
                ? 'linear-gradient(90deg, #00c977, #00ff9d)'
                : 'linear-gradient(90deg, #ff4b4b, #ff8c00)',
            }}
          />
        </div>
      </div>

      {/* Metric grid */}
      <div className="grid grid-cols-2 gap-2 flex-shrink-0">
        <MetricPill
          label="Net EAA"
          value={eaa ? `₹${eaa.net_eaa.toFixed(2)}` : '—'}
          color={eaa ? (eaa.net_eaa > 0 ? '#00ff9d' : '#ff4b4b') : '#4a6a5a'}
        />
        <MetricPill
          label="Gross Profit"
          value={eaa ? `₹${eaa.gross_profit.toFixed(2)}` : '—'}
          color="#c8d6e5"
        />
        <MetricPill
          label="Total Fees"
          value={eaa ? `₹${eaa.total_fees.toFixed(2)}` : '—'}
          color="#ff4b4b"
        />
        <MetricPill
          label="CCU Minted"
          value={eaa ? `${eaa.ccu_minted.toFixed(2)} kg` : '—'}
          color="#ffaa44"
        />
        <MetricPill
          label="Power Mode"
          value={eaa ? eaa.power_mode : '—'}
          color={gateColor}
        />
        <MetricPill
          label="Trade Qty"
          value={eaa ? `${eaa.trade_qty.toLocaleString()} sh` : '—'}
        />
      </div>

      {/* Session counters */}
      <div className="flex justify-between text-[9px] text-cyber-muted border-t border-cyber-border pt-2 flex-shrink-0">
        <span>SCANS: <span className="text-cyber-text">{scanCount}</span></span>
        <span>SESSION CCU: <span className="text-[#ffaa44]">{totalCcu.toFixed(2)} kg CO₂</span></span>
      </div>
    </div>
  );
}
