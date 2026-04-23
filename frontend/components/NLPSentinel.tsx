'use client';
/**
 * NLPSentinel.tsx — GreenArb 3.0
 * Macro-Event Sentiment Engine: streams financial headlines,
 * computes rolling sentiment vector, triggers volatility alerts.
 */
import React, { useEffect, useRef, useState } from 'react';

const HEADLINES = [
  { text: 'Fed signals two additional rate cuts in H2 2025 — dovish pivot confirmed', base: 0.72 },
  { text: 'India NSE halts trading circuit breaker triggered by FII sell-off', base: -0.85 },
  { text: 'Infosys Q4 beats estimates: EPS ₹22.4 vs ₹20.1 expected', base: 0.68 },
  { text: 'SEC launches probe into cross-border ADR arbitrage practices', base: -0.61 },
  { text: 'SEBI proposes T+0 settlement for Nifty 50 constituents by Q3', base: 0.45 },
  { text: 'Global credit tightening fears resurface as ECB holds rates', base: -0.38 },
  { text: 'USD/INR approaches 84.20 — RBI likely to intervene via OMO', base: -0.29 },
  { text: 'HDFC Bank ADR premium hits 6-month high on strong NIM guidance', base: 0.81 },
  { text: 'Crude oil spikes 4.2% on OPEC+ surprise output cut announcement', base: -0.55 },
  { text: 'Wipro wins $1.2B AI infrastructure deal with US defense contractor', base: 0.77 },
  { text: 'China PMI contracts for third consecutive month — EM contagion risk', base: -0.73 },
  { text: 'Reliance Industries to spin off Jio Financial — ADR implications positive', base: 0.62 },
  { text: 'Bank of Japan unexpectedly widens YCC band — yen carry unwind risk', base: -0.44 },
  { text: 'Tata Motors EV division IPO files S-1 with NYSE — $8B valuation', base: 0.88 },
  { text: 'CPI data hotter than expected: 3.8% vs 3.5% forecast — risk-off mode', base: -0.79 },
];

interface HeadlineEntry {
  id:        number;
  text:      string;
  sentiment: number;
  ts:        string;
}

export default function NLPSentinel() {
  const [feed,    setFeed]    = useState<HeadlineEntry[]>([]);
  const [rolling, setRolling] = useState(0);
  const ptrRef = useRef(0);
  const idRef  = useRef(0);

  useEffect(() => {
    // Fire first headline immediately
    const push = () => {
      const h   = HEADLINES[ptrRef.current % HEADLINES.length];
      const s   = +(h.base + (Math.random() * 0.2 - 0.1)).toFixed(3);
      const entry: HeadlineEntry = {
        id:        ++idRef.current,
        text:      h.text,
        sentiment: s,
        ts:        new Date().toLocaleTimeString('en-GB', { hour12: false }),
      };
      ptrRef.current++;
      setFeed(prev => {
        const next = [...prev.slice(-9), entry];
        const window5 = next.slice(-5);
        setRolling(+(window5.reduce((a, b) => a + b.sentiment, 0) / window5.length).toFixed(3));
        return next;
      });
    };
    push();
    const t = setInterval(push, 4000);
    return () => clearInterval(t);
  }, []);

  const isVolatile = rolling < -0.3;
  const isBull     = rolling > 0;
  const statusColor = isVolatile ? '#ff4b4b' : isBull ? '#00ff9d' : '#ffaa44';
  const statusText  = isVolatile
    ? '⚠ VOLATILITY DETECTED — Raising Execution Threshold'
    : isBull
    ? '✅ MACRO STABLE — Normal EAA Gate Active'
    : '⏳ SENTIMENT NEUTRAL — Monitoring…';

  // Gauge bar: rolling mapped from [-1,+1] → [0%,100%]
  const gaugeWidth = Math.round(((rolling + 1) / 2) * 100);

  return (
    <div style={{
      background:     'rgba(11,15,18,0.72)',
      backdropFilter: 'blur(14px)',
      border:         `1px solid ${statusColor}44`,
      borderLeft:     `3px solid ${statusColor}`,
      borderRadius:   8,
      padding:        '14px 16px',
      fontFamily:     'Share Tech Mono, monospace',
      height:         '100%',
      display:        'flex',
      flexDirection:  'column',
      boxShadow:      `0 0 30px ${statusColor}11`,
    }}>
      {/* Header */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
        <div style={{ fontSize:10, letterSpacing:3, color:'#00ff9d', textTransform:'uppercase' }}>
          ⚡ NLP SENTINEL — Macro Sentiment Engine
        </div>
        <div style={{ fontSize:9, color:'#4a6a5a', letterSpacing:1 }}>
          WINDOW: 5 TICKS · 4s INTERVAL
        </div>
      </div>

      {/* Status banner */}
      <div style={{
        background: `${statusColor}18`,
        border:     `1px solid ${statusColor}55`,
        borderRadius: 4,
        padding:    '6px 10px',
        fontSize:   10,
        fontWeight: 'bold',
        color:      statusColor,
        letterSpacing: 1,
        marginBottom: 10,
        animation:  isVolatile ? 'none' : 'none',
      }}>
        {statusText}
      </div>

      {/* Rolling sentiment gauge */}
      <div style={{ marginBottom: 12 }}>
        <div style={{ display:'flex', justifyContent:'space-between', fontSize:9, color:'#4a6a5a', marginBottom:4 }}>
          <span>BEAR -1.0</span>
          <span style={{ color: statusColor, fontWeight:'bold' }}>
            ROLLING AVG: {rolling >= 0 ? '+' : ''}{rolling}
          </span>
          <span>BULL +1.0</span>
        </div>
        <div style={{ background:'#0d1318', borderRadius:3, height:8, overflow:'hidden', border:'1px solid #1e3a2a' }}>
          <div style={{
            width:      `${gaugeWidth}%`,
            height:     '100%',
            background: `linear-gradient(90deg, #ff4b4b, ${statusColor})`,
            transition: 'width 0.6s ease',
            borderRadius: 3,
          }} />
        </div>
      </div>

      {/* Headline feed */}
      <div style={{ flex:1, overflowY:'auto', display:'flex', flexDirection:'column', gap:4 }}>
        {[...feed].reverse().map((h) => {
          const sc = h.sentiment > 0.2 ? '#00ff9d' : h.sentiment < -0.2 ? '#ff4b4b' : '#ffaa44';
          return (
            <div key={h.id} style={{
              display:       'flex',
              alignItems:    'flex-start',
              gap:           8,
              padding:       '5px 8px',
              background:    '#0d131844',
              borderRadius:  3,
              borderLeft:    `2px solid ${sc}`,
              fontSize:      9,
            }}>
              <span style={{ color:'#2a4a3a', flexShrink:0, marginTop:1 }}>{h.ts}</span>
              <span style={{ color:'#8aadaa', flex:1, lineHeight:1.5 }}>{h.text}</span>
              <span style={{ color:sc, fontWeight:'bold', flexShrink:0 }}>
                {h.sentiment >= 0 ? '+' : ''}{h.sentiment}
              </span>
            </div>
          );
        })}
        {feed.length === 0 && (
          <div style={{ color:'#2a4a3a', fontSize:9, textAlign:'center', marginTop:20 }}>
            ⌛ INITIALIZING SENTIMENT FEED…
          </div>
        )}
      </div>
    </div>
  );
}
