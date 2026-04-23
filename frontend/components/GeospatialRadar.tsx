'use client';
/**
 * GeospatialRadar.tsx — GreenArb 3.0
 * Event-queue driven WebGL globe. Parent owns arc state — no internal timeouts.
 */

import React, { useEffect, useRef, useMemo } from 'react';
import dynamic from 'next/dynamic';

const Globe = dynamic(() => import('react-globe.gl'), { ssr: false });

// ── Static coordinates ────────────────────────────────────────────────────────
export const GLOBAL_HUBS = [
  { id: 'NYSE', label: 'NYSE · New York',  lat: 40.7128, lng: -74.0060,  color: '#00ff9d', size: 0.6 },
  { id: 'LSE',  label: 'LSE · London',     lat: 51.5074, lng: -0.1278,   color: '#cc44ff', size: 0.6 },
  { id: 'NSE',  label: 'NSE · Mumbai',     lat: 19.0760, lng: 72.8777,   color: '#00ccff', size: 0.6 },
  { id: 'TSE',  label: 'TSE · Tokyo',      lat: 35.6762, lng: 139.6503,  color: '#ffaa44', size: 0.6 },
  { id: 'HKEX', label: 'HKEX · Hong Kong', lat: 22.3193, lng: 114.1694,  color: '#ff4b4b', size: 0.6 },
];

// ── Types ─────────────────────────────────────────────────────────────────────
export interface ArcEvent {
  id:     string;
  source: string;
  target: string;
  color:  string;
}

interface GlobeArc extends ArcEvent {
  startLat: number;
  startLng: number;
  endLat:   number;
  endLng:   number;
  altitude: number;
}

interface Props {
  activeArcs: ArcEvent[];
  eaaValue?:  string;
  latencyMs?: number;
  height?:    number;
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function GeospatialRadar({
  activeArcs,
  eaaValue  = '—',
  latencyMs = 42,
  height    = 520,
}: Props) {
  const globeRef = useRef<any>(null);

  // Initial camera — over Atlantic to see NY, London, Mumbai
  useEffect(() => {
    const g = globeRef.current;
    if (!g) return;
    g.pointOfView({ lat: 30, lng: -20, altitude: 2.4 }, 0);
    const ctrl = g.controls();
    ctrl.autoRotate      = true;
    ctrl.autoRotateSpeed = 0.25;
    ctrl.enableDamping   = true;
  }, []);

  // Map ArcEvent → GlobeArc with random altitude spread (fiber-optic bundle effect)
  // useMemo keeps Three.js render cycle decoupled from React re-renders
  const globeArcs: GlobeArc[] = useMemo(() =>
    activeArcs.map(a => {
      const src = GLOBAL_HUBS.find(h => h.id === a.source) || GLOBAL_HUBS[0];
      const tgt = GLOBAL_HUBS.find(h => h.id === a.target) || GLOBAL_HUBS[2];
      return {
        ...a,
        startLat: src.lat,
        startLng: src.lng,
        endLat:   tgt.lat,
        endLng:   tgt.lng,
        altitude: 0.3 + Math.random() * 0.2,   // 0.30 – 0.50 random spread
      };
    }),
  [activeArcs]);

  const inFlight  = activeArcs.length;
  const telActive = inFlight > 0;
  const latestArc = activeArcs[activeArcs.length - 1];
  const currentRoute = latestArc ? `${latestArc.source} ⟶ ${latestArc.target}` : 'None';

  return (
    <div
      className="relative rounded-lg overflow-hidden"
      style={{
        height,
        background: 'linear-gradient(180deg,#060a0f 0%,#0b0f12 100%)',
        border:     '1px solid rgba(0,255,157,0.15)',
        boxShadow:  '0 0 40px rgba(0,255,157,0.05)',
      }}
    >
      {/* ── Globe ──────────────────────────────────────────────────────── */}
      <Globe
        ref={globeRef}
        width={undefined as any}
        height={height}
        backgroundColor="rgba(0,0,0,0)"
        globeImageUrl="//unpkg.com/three-globe/example/img/earth-dark.jpg"
        bumpImageUrl="//unpkg.com/three-globe/example/img/earth-topology.png"
        backgroundImageUrl="//unpkg.com/three-globe/example/img/night-sky.png"

        /* Markers */
        pointsData={GLOBAL_HUBS}
        pointLat="lat"
        pointLng="lng"
        pointColor="color"
        pointAltitude={0.015}
        pointRadius="size"
        pointResolution={32}
        pointLabel={(d: any) =>
          `<div style="font-family:Share Tech Mono,monospace;font-size:11px;color:#00ff9d;background:rgba(11,15,18,0.9);padding:4px 8px;border:1px solid #00ff9d44;border-radius:4px;">${d.label}</div>`
        }

        /* Pulse rings */
        ringsData={GLOBAL_HUBS}
        ringLat="lat"
        ringLng="lng"
        ringColor={(d: any) => (t: number) =>
          `rgba(${d.color === '#00ff9d' ? '0,255,157' : '0,204,255'},${Math.max(0, 1 - t)})`
        }
        ringMaxRadius={4}
        ringPropagationSpeed={2}
        ringRepeatPeriod={1200}

        /* Arcs — driven purely by parent state */
        arcsData={globeArcs}
        arcStartLat="startLat"
        arcStartLng="startLng"
        arcEndLat="endLat"
        arcEndLng="endLng"
        arcColor={(a: any) => [a.color, a.color]}
        arcAltitude="altitude"
        arcStroke={0.55}
        arcDashLength={0.4}
        arcDashGap={0.2}
        arcDashAnimateTime={1100}
        arcLabel={(a: any) =>
          `<div style="font-family:Share Tech Mono,monospace;font-size:10px;color:#00ff9d;background:rgba(11,15,18,0.9);padding:3px 7px;border-radius:3px;">${a.id.slice(-6)} · ${latencyMs}ms</div>`
        }

        atmosphereColor="rgba(0,255,157,0.15)"
        atmosphereAltitude={0.12}
      />

      {/* ── Top-left badge ──────────────────────────────────────────────── */}
      <div style={{
        position:'absolute',top:12,left:14,
        fontFamily:'Share Tech Mono,monospace',fontSize:11,
        color:'#00ff9d',letterSpacing:2,textTransform:'uppercase',
        textShadow:'0 0 10px #00ff9d88',
      }}>
        ⚡ GEOSPATIAL ARB RADAR
        <span style={{marginLeft:10,color:'#4a6a5a'}}>
          ARCS IN FLIGHT: {inFlight}
        </span>
      </div>

      {/* ── Telemetry card ───────────────────────────────────────────────── */}
      <div style={{
        position:'absolute',bottom:16,left:14,minWidth:280,
        background:'rgba(11,15,18,0.72)',
        backdropFilter:'blur(12px)',
        WebkitBackdropFilter:'blur(12px)',
        border:`1px solid ${telActive ? 'rgba(0,255,157,0.5)' : 'rgba(0,255,157,0.1)'}`,
        borderLeft:`3px solid ${telActive ? '#00ff9d' : '#1e3a2a'}`,
        borderRadius:6,padding:'10px 14px',
        fontFamily:'Share Tech Mono,monospace',
        transition:'border-color .4s,box-shadow .4s',
        boxShadow: telActive
          ? '0 0 30px rgba(0,255,157,0.2),inset 0 0 20px rgba(0,255,157,0.04)'
          : '0 0 8px rgba(0,0,0,0.4)',
      }}>
        <div style={{fontSize:8,color:'#4a6a5a',letterSpacing:3,marginBottom:5}}>
          ▸ TELEMETRY OVERLAY
        </div>
        <div style={{fontSize:11,color:'#c8d6e5',marginBottom:3}}>
          <span style={{color:'#00ff9d'}}>Route:</span>&nbsp; {telActive ? currentRoute : 'Scanning...'}
        </div>
        <div style={{fontSize:11,color:'#c8d6e5',marginBottom:3}}>
          <span style={{color:'#00ff9d'}}>Swarm Routes In Flight:</span>&nbsp;
          <span style={{color: telActive ? '#00ccff' : '#4a6a5a',fontWeight:'bold'}}>
            {inFlight}
          </span>
        </div>
        <div style={{fontSize:11,color:'#c8d6e5',marginBottom:3}}>
          <span style={{color:'#00ff9d'}}>Net EAA:</span>&nbsp;
          <span style={{color: telActive ? '#00ff9d' : '#4a6a5a'}}>{eaaValue}</span>
        </div>
        <div style={{
          fontSize:10,fontWeight:'bold',letterSpacing:1,marginTop:4,
          color:      telActive ? '#00ff9d' : '#2a4a3a',
          textShadow: telActive ? '0 0 8px #00ff9d88' : 'none',
          transition:'color .4s',
        }}>
          {inFlight === 0
            ? 'Status: Scanning Order Books…'
            : `[${currentRoute}] Latency: ${latencyMs}ms | ARBITRAGE LOCKED ✅`
          }
        </div>
      </div>

      {/* ── Coordinate legends ───────────────────────────────────────────── */}
      <div style={{
        position:'absolute',bottom:16,right:12,
        fontFamily:'Share Tech Mono,monospace',fontSize:9,
        color:'#2a4a3a',letterSpacing:1,textAlign:'right',lineHeight:1.8,
      }}>
        {GLOBAL_HUBS.map(h => (
          <div key={h.id} style={{color: `${h.color}77`}}>
            ● {h.id.padEnd(5)} {Math.abs(h.lat).toFixed(2)}°{h.lat >= 0 ? 'N' : 'S'} {Math.abs(h.lng).toFixed(2)}°{h.lng >= 0 ? 'E' : 'W'}
          </div>
        ))}
      </div>
    </div>
  );
}
