'use client';
/**
 * ThermalMatrix.tsx — GreenArb 3.0
 * Bare-Metal AMD MI325X Hardware Telemetry: 8 nodes, thermal simulation.
 */
import React, { useEffect, useState } from 'react';

const NODE_LABELS = [
  'MI325X-01','MI325X-02','MI325X-03','MI325X-04',
  'MI325X-05','MI325X-06','MI325X-07','MI325X-08',
];
const NODE_ROLES = [
  'EAA GATE','BROWNIAN','SPREAD CALC','FX ENGINE',
  'CCU MINT','LEDGER','PREDICTOR','WATCHDOG',
];
const BASE_TEMP  = 45;
const PEAK_TEMP  = 85;
const RISE_RATE  = 2.5;   // °C per tick when active
const COOL_RATE  = 1.2;   // °C per tick when idle

interface Props {
  activeTrades: number;
}

function tempToColor(t: number): string {
  // 45 → deep blue, 60 → purple, 75 → orange-red, 85 → bright red
  if (t <= 50)  return 'rgba(0,40,140,0.85)';
  if (t <= 60)  return 'rgba(60,0,140,0.85)';
  if (t <= 70)  return 'rgba(140,0,100,0.85)';
  if (t <= 78)  return 'rgba(200,40,0,0.85)';
  return 'rgba(255,75,75,0.85)';
}

function tempToGlow(t: number): string {
  if (t <= 50)  return '0 0 12px rgba(0,80,255,0.4)';
  if (t <= 60)  return '0 0 14px rgba(120,0,255,0.45)';
  if (t <= 70)  return '0 0 16px rgba(255,80,0,0.5)';
  return '0 0 22px rgba(255,75,75,0.7)';
}

function tempToTextColor(t: number): string {
  if (t <= 50)  return '#4488ff';
  if (t <= 60)  return '#aa44ff';
  if (t <= 70)  return '#ff8800';
  return '#ff4b4b';
}

export default function ThermalMatrix({ activeTrades }: Props) {
  const [temps, setTemps] = useState<number[]>(Array(8).fill(BASE_TEMP));

  useEffect(() => {
    const t = setInterval(() => {
      setTemps(prev => prev.map(temp => {
        if (activeTrades > 0) {
          const rise = RISE_RATE * (0.5 + Math.random());
          return Math.min(PEAK_TEMP, +(temp + rise).toFixed(1));
        } else {
          const cool = COOL_RATE * (0.5 + Math.random());
          return Math.max(BASE_TEMP, +(temp - cool).toFixed(1));
        }
      }));
    }, 700);
    return () => clearInterval(t);
  }, [activeTrades]);

  const maxTemp  = Math.max(...temps);
  const avgTemp  = +(temps.reduce((a,b)=>a+b,0) / 8).toFixed(1);
  const isCritical = maxTemp >= 80;
  const masterColor = isCritical ? '#ff4b4b' : '#4488ff';
  const masterText  = isCritical
    ? '🔴 THERMAL DEGRADATION WARNING'
    : '🔵 THERMAL STABLE';

  return (
    <div style={{
      background:     'rgba(11,15,18,0.72)',
      backdropFilter: 'blur(14px)',
      border:         `1px solid ${masterColor}33`,
      borderLeft:     `3px solid ${masterColor}`,
      borderRadius:   8,
      padding:        '14px 16px',
      fontFamily:     'Share Tech Mono, monospace',
    }}>
      {/* Header */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
        <div style={{ fontSize:10, letterSpacing:3, color:'#00ff9d', textTransform:'uppercase' }}>
          🖥 THERMAL MATRIX — AMD MI325X Array
        </div>
        <div style={{ fontSize:9, color:'#4a6a5a' }}>8 NODES · 700ms POLL</div>
      </div>

      {/* Master status */}
      <div style={{
        background:   `${masterColor}18`,
        border:       `1px solid ${masterColor}55`,
        borderRadius: 4,
        padding:      '5px 10px',
        fontSize:     10,
        color:        masterColor,
        fontWeight:   'bold',
        letterSpacing:1,
        marginBottom: 10,
        display:      'flex',
        justifyContent:'space-between',
      }}>
        <span>{masterText}</span>
        <span style={{ color:'#4a6a5a' }}>
          AVG: {avgTemp}°C · PEAK: {maxTemp}°C
        </span>
      </div>

      {/* 2×4 node grid */}
      <div style={{
        display:             'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        gap:                 8,
      }}>
        {temps.map((temp, i) => {
          const bg    = tempToColor(temp);
          const glow  = tempToGlow(temp);
          const tc    = tempToTextColor(temp);
          const pct   = Math.round(((temp - BASE_TEMP) / (PEAK_TEMP - BASE_TEMP)) * 100);
          return (
            <div key={i} style={{
              background:   bg,
              border:       `1px solid ${tc}55`,
              borderRadius: 6,
              padding:      '10px 8px',
              textAlign:    'center',
              boxShadow:    glow,
              transition:   'background 0.4s, box-shadow 0.4s',
            }}>
              <div style={{ fontSize:8, color:'#c8d6e5', letterSpacing:1, marginBottom:4 }}>
                {NODE_LABELS[i]}
              </div>
              <div style={{ fontSize:18, fontWeight:'bold', color:tc, lineHeight:1.1 }}>
                {temp}°
              </div>
              <div style={{ fontSize:7, color:`${tc}aa`, marginTop:2 }}>
                {NODE_ROLES[i]}
              </div>
              {/* Mini thermal bar */}
              <div style={{ marginTop:5, background:'rgba(0,0,0,0.4)', borderRadius:2, height:3, overflow:'hidden' }}>
                <div style={{
                  width:      `${pct}%`,
                  height:     '100%',
                  background: tc,
                  transition: 'width 0.4s ease',
                }} />
              </div>
              <div style={{ fontSize:7, color:`${tc}88`, marginTop:2 }}>{pct}%</div>
            </div>
          );
        })}
      </div>

      {/* Power summary */}
      <div style={{
        marginTop:    10,
        display:      'flex',
        justifyContent:'space-between',
        fontSize:     8,
        color:        '#4a6a5a',
        letterSpacing:1,
        borderTop:    '1px solid #1a2a22',
        paddingTop:   8,
      }}>
        <span>ACTIVE TRADES: <span style={{ color:'#00ff9d' }}>{activeTrades}</span></span>
        <span>ESTIMATED DRAW: <span style={{ color: isCritical ? '#ff4b4b' : '#4488ff' }}>
          {isCritical ? '~8 × 1000W' : '~8 × 150W'}
        </span></span>
        <span>MODE: <span style={{ color: activeTrades > 0 ? '#ff4b4b' : '#4488ff' }}>
          {activeTrades > 0 ? 'PEAK' : 'ECO'}
        </span></span>
      </div>
    </div>
  );
}
