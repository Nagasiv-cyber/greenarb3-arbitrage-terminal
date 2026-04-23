'use client';
// app/page.tsx — GreenArb 3.0 Main Dashboard

import React, { useCallback, useEffect, useRef, useState } from 'react';
import DashboardLayout    from '@/components/DashboardLayout';
import LiveChartComponent from '@/components/LiveChartComponent';
import HardwareGate       from '@/components/HardwareGate';
import BlockchainLedger   from '@/components/BlockchainLedger';
import GeospatialRadar, { ArcEvent, GLOBAL_HUBS } from '@/components/GeospatialRadar';
import NLPSentinel        from '@/components/NLPSentinel';
import DarkPoolLedger     from '@/components/DarkPoolLedger';
import ThermalMatrix      from '@/components/ThermalMatrix';
import { useWebSocket }   from '@/hooks/useWebSocket';
import { ChartDataPoint, EAAResult, LedgerSummary } from '@/types/market';

const MAX_CHART_POINTS = 60;

// Metric card shown in the top row
function MetricCard({
  label, value, sub, color, alert,
}: {
  label: string; value: string; sub?: string; color?: string; alert?: boolean;
}) {
  return (
    <div
      className="bg-cyber-bg2 border border-cyber-border rounded px-3 py-2 relative overflow-hidden"
      style={{ borderLeftColor: color ?? '#1e3a2a', borderLeftWidth: 3 }}
    >
      {alert && (
        <span className="absolute top-1.5 right-2 w-1.5 h-1.5 rounded-full bg-cyber-green animate-ping" />
      )}
      <div className="text-[9px] tracking-[2px] text-cyber-muted uppercase mb-1">{label}</div>
      <div className="text-lg font-bold leading-none" style={{ color: color ?? '#c8d6e5' }}>
        {value}
      </div>
      {sub && <div className="text-[9px] text-cyber-muted mt-1 tracking-widest">{sub}</div>}
    </div>
  );
}

export default function Page() {
  const { tick, status, error } = useWebSocket();

  // Rolling chart data buffer
  const chartRef  = useRef<ChartDataPoint[]>([]);
  const [chartData, setChartData] = useState<ChartDataPoint[]>([]);

  // Session state
  const [scanCount, setScanCount] = useState(0);
  const [totalCcu,  setTotalCcu]  = useState(0);
  const [eaa,       setEaa]       = useState<EAAResult | null>(null);
  const [ledgerSum, setLedgerSum] = useState<LedgerSummary | undefined>();
  const [nsePrice,  setNsePrice]  = useState(0);
  const [nysePrice, setNysePrice] = useState(0);
  const [fxRate,    setFxRate]    = useState(0);
  const [spread,    setSpread]    = useState(0);
  const [latency,   setLatency]   = useState(0);
  const [merkle,    setMerkle]    = useState('');
  const [blocks,    setBlocks]    = useState(0);
  // ── Arc event queue — parent owns lifecycle, globe is purely presentational ──
  const [liveArcs,     setLiveArcs]     = useState<ArcEvent[]>([]);
  // ── Active-trade counter for ThermalMatrix ───────────────────────────────
  const [activeTrades, setActiveTrades] = useState(0);

  // Independent arc decay — each arc removes only itself after 1500ms
  const spawnArc = useCallback((color: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    // Select two different random hubs
    const h1 = Math.floor(Math.random() * GLOBAL_HUBS.length);
    let h2 = Math.floor(Math.random() * GLOBAL_HUBS.length);
    while (h1 === h2) h2 = Math.floor(Math.random() * GLOBAL_HUBS.length);
    
    const arc: ArcEvent = { id, source: GLOBAL_HUBS[h1].id, target: GLOBAL_HUBS[h2].id, color };
    setLiveArcs(prev => [...prev, arc]);
    setTimeout(() => {
      setLiveArcs(prev => prev.filter(a => a.id !== id));
    }, 1500);
  }, []);

  useEffect(() => {
    if (!tick || tick.event !== 'tick') return;

    // Update metrics
    setNsePrice(tick.nse_price_inr);
    setNysePrice(tick.nyse_price_inr);
    setFxRate(tick.usd_inr_rate);
    setSpread(tick.gross_spread);
    setLatency(tick.latency_ms);
    setEaa(tick.eaa);

    if (tick.ledger_summary) {
      setLedgerSum(tick.ledger_summary);
      setMerkle(tick.ledger_summary.merkle_root);
      setBlocks(tick.ledger_summary.total_blocks);
    }

    // Session counters
    setScanCount((c) => c + 1);
    if (tick.eaa.ccu_minted > 0) {
      setTotalCcu((c) => +(c + tick.eaa.ccu_minted).toFixed(4));
    }
    // Fire globe arc + increment active-trade counter on every EXECUTE
    if (tick.eaa?.status === 'EXECUTE') {
      const ARC_COLORS = ['#00ff9d', '#00ccff', '#ffaa44'];
      spawnArc(ARC_COLORS[Math.floor(Date.now() / 1000) % ARC_COLORS.length]);
      setActiveTrades(n => n + 1);
      setTimeout(() => setActiveTrades(n => Math.max(0, n - 1)), 4000);
    }

    // Chart accumulation
    const pt: ChartDataPoint = {
      time:      new Date(tick.timestamp * 1000).toLocaleTimeString('en-GB', { hour12: false }),
      raw:       tick.gross_spread,
      filtered:  tick.filtered_spread,
      predicted: tick.predicted_spread_5s,
    };
    chartRef.current = [...chartRef.current.slice(-(MAX_CHART_POINTS - 1)), pt];
    setChartData([...chartRef.current]);
  }, [tick]);

  // Derived display strings
  const spreadStr = spread >= 0 ? `₹+${spread.toFixed(2)}` : `₹${spread.toFixed(2)}`;
  const eaaStr    = eaa ? (eaa.net_eaa >= 0 ? `₹+${eaa.net_eaa.toFixed(2)}` : `₹${eaa.net_eaa.toFixed(2)}`) : '—';
  const spreadCol = spread >= 0 ? '#00ff9d' : '#ff4b4b';
  const eaaCol    = !eaa ? '#4a6a5a' : eaa.net_eaa > 50 ? '#00ff9d' : '#ff4b4b';

  return (
    <DashboardLayout
      status      = {status}
      latency     = {latency}
      totalBlocks = {blocks}
      merkleRoot  = {merkle}
    >
      {/* ── Responsive scrollable grid ─────────────────────────────────────── */}
      <div className="grid gap-3" style={{ gridTemplateColumns: '1fr 380px' }}>

        {/* ── Top metric row (spans full width) ─────────────────────── */}
        <div className="col-span-2 grid grid-cols-2 md:grid-cols-4 gap-3">
          <MetricCard
            label="INFY · NSE Spot"
            value={nsePrice ? `₹${nsePrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '—'}
            sub="National Stock Exchange · INR"
            color="#00ff9d"
            alert={status === 'authenticated'}
          />
          <MetricCard
            label="INFY · NYSE ADR → INR"
            value={nysePrice ? `₹${nysePrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '—'}
            sub={`FX: ${fxRate.toFixed(4)} USD/INR · 1 ADR = 1 share`}
            color="#c8d6e5"
          />
          <MetricCard
            label="Gross Spread"
            value={spread ? spreadStr : '—'}
            sub="NYSE − NSE · Raw delta"
            color={spreadCol}
          />
          <MetricCard
            label="Net EAA"
            value={eaaStr}
            sub={`After fees & compute · ${eaa?.trade_qty?.toLocaleString() ?? '1 000'} sh`}
            color={eaaCol}
          />
        </div>

        {/* ── Left column: Chart ─────────────────────────────────────── */}
        <div style={{ height: 480 }}>
          <LiveChartComponent
            data      = {chartData}
            nsePrice  = {nsePrice}
            nysePrice = {nysePrice}
            fxRate    = {fxRate}
          />
        </div>

        {/* ── Right column: Gate + Ledger ───────────────────────────── */}
        <div className="flex flex-col gap-3">
          <HardwareGate
            eaa       = {eaa}
            status    = {status}
            scanCount = {scanCount}
            totalCcu  = {totalCcu}
          />
          <div style={{ height: 400 }}>
            <BlockchainLedger liveSummary={ledgerSum} />
          </div>
        </div>

      </div>

      {/* ── NLP Sentinel + Dark Pool Ledger ──────────────────────────────────── */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginTop:12 }}>
        <div style={{ height:340 }}>
          <NLPSentinel />
        </div>
        <div style={{ height:340 }}>
          <DarkPoolLedger ccusMinted={totalCcu} />
        </div>
      </div>

      {/* ── Geospatial Radar + Thermal Matrix ───────────────────────────────── */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 420px', gap:12, marginTop:12 }}>
        <GeospatialRadar
          activeArcs={liveArcs}
          eaaValue={eaaStr}
          latencyMs={latency || 42}
          height={500}
        />
        <ThermalMatrix activeTrades={activeTrades} />
      </div>

      {/* Error toast */}
      {error && (
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 bg-cyber-bg2 border border-cyber-red text-cyber-red text-xs px-4 py-2 rounded z-50 tracking-widest">
          ⚠ {error}
        </div>
      )}
    </DashboardLayout>
  );
}
