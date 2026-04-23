'use client';
// components/LiveChartComponent.tsx — Actual vs Filtered vs Predicted Spread

import React from 'react';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend, ReferenceLine,
} from 'recharts';
import { ChartDataPoint } from '@/types/market';

interface Props {
  data:       ChartDataPoint[];
  nsePrice:   number;
  nysePrice:  number;
  fxRate:     number;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-cyber-bg2 border border-cyber-dim p-2 text-xs font-mono">
      <p className="text-cyber-muted mb-1">{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} style={{ color: p.color }}>
          {p.name}: ₹{Number(p.value).toFixed(2)}
        </p>
      ))}
    </div>
  );
};

export default function LiveChartComponent({ data, nsePrice, nysePrice, fxRate }: Props) {
  const latest = data[data.length - 1];

  return (
    <div className="bg-cyber-bg2 border border-cyber-border rounded p-3 flex flex-col h-full">

      {/* Header row */}
      <div className="flex items-center justify-between mb-2 flex-shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-cyber-green text-xs tracking-[3px] uppercase">▸ Spread Analysis</span>
          <span className="text-[10px] text-cyber-muted tracking-widest">INFY NSE vs NYSE ADR</span>
        </div>
        <div className="flex gap-4 text-[10px] font-mono">
          <span className="text-cyber-muted">NSE: <span className="text-cyber-text">₹{nsePrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span></span>
          <span className="text-cyber-muted">NYSE: <span className="text-cyber-text">₹{nysePrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span></span>
          <span className="text-cyber-muted">FX: <span className="text-cyber-text">{fxRate.toFixed(4)}</span></span>
        </div>
      </div>

      {/* Metric pills */}
      <div className="flex gap-3 mb-3 flex-shrink-0">
        {[
          { label: 'RAW',       key: 'raw',       color: '#c8d6e5' },
          { label: 'FILTERED',  key: 'filtered',  color: '#00ff9d' },
          { label: 'PRED +5s',  key: 'predicted', color: '#ffaa44' },
        ].map(({ label, key, color }) => (
          <div key={key} className="flex items-center gap-1.5">
            <span style={{ background: color }} className="inline-block w-5 h-0.5 rounded" />
            <span className="text-[10px] tracking-widest" style={{ color }}>{label}</span>
            {latest && (
              <span className="text-[10px] text-cyber-text ml-1">
                ₹{Number(latest[key as keyof ChartDataPoint]).toFixed(2)}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Chart */}
      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1a2a22" strokeOpacity={0.5} />
            <XAxis
              dataKey="time"
              tick={{ fill: '#4a6a5a', fontSize: 9, fontFamily: 'Share Tech Mono' }}
              tickLine={false}
              axisLine={{ stroke: '#1a2a22' }}
              interval="preserveStartEnd"
            />
            <YAxis
              tick={{ fill: '#4a6a5a', fontSize: 9, fontFamily: 'Share Tech Mono' }}
              tickLine={false}
              axisLine={{ stroke: '#1a2a22' }}
              tickFormatter={(v) => `₹${v.toFixed(1)}`}
            />
            <Tooltip content={<CustomTooltip />} />
            <ReferenceLine y={0} stroke="#ff4b4b44" strokeDasharray="4 4" />
            <Line
              type="monotone" dataKey="raw"
              stroke="#c8d6e5" strokeWidth={1.5} dot={false}
              name="Raw Spread" isAnimationActive={false}
            />
            <Line
              type="monotone" dataKey="filtered"
              stroke="#00ff9d" strokeWidth={2} dot={false}
              name="Kalman Filtered" isAnimationActive={false}
            />
            <Line
              type="monotone" dataKey="predicted"
              stroke="#ffaa44" strokeWidth={1.5} strokeDasharray="6 3" dot={false}
              name="Predicted +5s" isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
