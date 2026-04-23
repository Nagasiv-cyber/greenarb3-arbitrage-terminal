'use client';
/**
 * DarkPoolLedger.tsx — GreenArb 3.0
 * CCU Secondary Marketplace: simulated HFT order book with block-sale liquidation.
 */
import React, { useEffect, useRef, useState } from 'react';

interface Order {
  id:     number;
  label:  string;
  price:  number;
  qty:    number;
  entity: string;
}

const BUYERS = ['BlackRock ESG', 'Vanguard Carbon', 'PIMCO Climate', 'Citadel Green', 'Bridgewater ESG'];
const SELLERS = ['JPM Carbon Desk', 'Goldman ESG', 'Morgan Stanley', 'Barclays CCU', 'BofA Climate'];
const CCU_ASSETS = ['INFY-CCU', 'HDFCBANK-CCU', 'WIPRO-CCU', 'TCS-CCU', 'RELIANCE-CCU'];

let _orderId = 0;
const randOrder = (side: 'bid' | 'ask'): Order => {
  const base  = 19 + Math.random() * 8;
  const label = CCU_ASSETS[Math.floor(Math.random() * CCU_ASSETS.length)];
  return {
    id:     ++_orderId,
    label,
    price:  +base.toFixed(2),
    qty:    Math.floor(Math.random() * 50 + 1),
    entity: (side === 'bid' ? BUYERS : SELLERS)[Math.floor(Math.random() * 5)],
  };
};

interface Props {
  ccusMinted: number;
}

export default function DarkPoolLedger({ ccusMinted }: Props) {
  const [bids,         setBids]         = useState<Order[]>([]);
  const [asks,         setAsks]         = useState<Order[]>([]);
  const [revenue,      setRevenue]      = useState(0);
  const [notification, setNotification] = useState('');
  const [lastSale,     setLastSale]     = useState<{qty:number, price:number, asset:string} | null>(null);
  const prevCcu = useRef(0);
  const notifTimer = useRef<NodeJS.Timeout | null>(null);

  // Seed initial order book
  useEffect(() => {
    setBids(Array.from({ length: 6 }, () => randOrder('bid')).sort((a,b)=>b.price-a.price));
    setAsks(Array.from({ length: 6 }, () => randOrder('ask')).sort((a,b)=>a.price-b.price));
  }, []);

  // Churn order book every 1.8s
  useEffect(() => {
    const t = setInterval(() => {
      setBids(prev => {
        const next = [...prev.slice(-5), randOrder('bid')].sort((a,b)=>b.price-a.price);
        return next.slice(0, 6);
      });
      setAsks(prev => {
        const next = [...prev.slice(-5), randOrder('ask')].sort((a,b)=>a.price-b.price);
        return next.slice(0, 6);
      });
    }, 1800);
    return () => clearInterval(t);
  }, []);

  // Block-sale trigger on new CCU minted
  useEffect(() => {
    if (ccusMinted > 0 && ccusMinted > prevCcu.current) {
      const diff  = ccusMinted - prevCcu.current;
      const price = +(22 + Math.random() * 4).toFixed(2);
      const asset = CCU_ASSETS[Math.floor(Math.random() * CCU_ASSETS.length)];
      const saleRev = diff * price;
      setRevenue(r => +(r + saleRev).toFixed(2));
      setLastSale({ qty: diff, price, asset });
      if (notifTimer.current) clearTimeout(notifTimer.current);
      setNotification(`EXECUTING DARK POOL LIQUIDATION: ${diff.toFixed(2)} CCU → $${saleRev.toFixed(2)}`);
      notifTimer.current = setTimeout(() => setNotification(''), 3500);
    }
    prevCcu.current = ccusMinted;
  }, [ccusMinted]);

  const topBid  = bids[0]?.price  ?? 0;
  const topAsk  = asks[0]?.price  ?? 0;
  const spread  = +(topAsk - topBid).toFixed(2);

  return (
    <div style={{
      background:     'rgba(11,15,18,0.72)',
      backdropFilter: 'blur(14px)',
      border:         '1px solid rgba(0,255,157,0.15)',
      borderLeft:     '3px solid #00ff9d',
      borderRadius:   8,
      padding:        '14px 16px',
      fontFamily:     'Share Tech Mono, monospace',
      height:         '100%',
      display:        'flex',
      flexDirection:  'column',
    }}>
      {/* Header */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8 }}>
        <div style={{ fontSize:10, letterSpacing:3, color:'#00ff9d', textTransform:'uppercase' }}>
          ♻ DARK POOL LEDGER — CCU Secondary Market
        </div>
        <div style={{ fontSize:9, color:'#4a6a5a' }}>SPREAD: ${spread.toFixed(2)}</div>
      </div>

      {/* Revenue metric */}
      <div style={{
        background:   'linear-gradient(135deg,#001a0d,#002a14)',
        border:       '1px solid #00ff9d33',
        borderRadius: 6,
        padding:      '8px 12px',
        marginBottom: 8,
        textAlign:    'center',
      }}>
        <div style={{ fontSize:8, letterSpacing:3, color:'#4a8a6a', marginBottom:2 }}>
          SECONDARY ESG REVENUE YIELD
        </div>
        <div style={{ fontSize:26, fontWeight:'bold', color:'#00ff9d', textShadow:'0 0 12px #00ff9d66' }}>
          ${revenue.toLocaleString('en-US', { minimumFractionDigits:2, maximumFractionDigits:2 })}
        </div>
        {lastSale && (
          <div style={{ fontSize:8, color:'#4a6a5a', marginTop:2 }}>
            LAST: {lastSale.qty.toFixed(2)} {lastSale.asset} @ ${lastSale.price}
          </div>
        )}
      </div>

      {/* Liquidation notification */}
      {notification && (
        <div style={{
          background:   'rgba(0,255,157,0.1)',
          border:       '1px solid #00ff9d',
          borderRadius: 4,
          padding:      '5px 10px',
          fontSize:     9,
          color:        '#00ff9d',
          letterSpacing:1,
          fontWeight:   'bold',
          marginBottom: 8,
          animation:    'none',
        }}>
          ▶ {notification}
        </div>
      )}

      {/* Order book */}
      <div style={{ flex:1, display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, minHeight:0 }}>
        {/* Bids */}
        <div>
          <div style={{ fontSize:8, color:'#00ff9d', letterSpacing:2, marginBottom:5 }}>
            ▼ BIDS (BUY)
          </div>
          <div style={{ display:'flex', flexDirection:'column', gap:2 }}>
            {bids.map((b, i) => (
              <div key={b.id} style={{
                display:       'flex',
                justifyContent:'space-between',
                fontSize:      8,
                padding:       '3px 6px',
                borderRadius:  2,
                background:    `rgba(0,255,157,${0.04 + (5-i)*0.015})`,
                borderLeft:    '2px solid #00ff9d',
              }}>
                <span style={{ color:'#00ff9d', fontWeight:'bold' }}>${b.price}</span>
                <span style={{ color:'#4a8a6a' }}>{b.qty}</span>
                <span style={{ color:'#2a4a3a', overflow:'hidden', maxWidth:80, whiteSpace:'nowrap', textOverflow:'ellipsis' }}>
                  {b.entity}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Asks */}
        <div>
          <div style={{ fontSize:8, color:'#ff4b4b', letterSpacing:2, marginBottom:5 }}>
            ▲ ASKS (SELL)
          </div>
          <div style={{ display:'flex', flexDirection:'column', gap:2 }}>
            {asks.map((a, i) => (
              <div key={a.id} style={{
                display:       'flex',
                justifyContent:'space-between',
                fontSize:      8,
                padding:       '3px 6px',
                borderRadius:  2,
                background:    `rgba(255,75,75,${0.04 + i*0.015})`,
                borderLeft:    '2px solid #ff4b4b',
              }}>
                <span style={{ color:'#ff4b4b', fontWeight:'bold' }}>${a.price}</span>
                <span style={{ color:'#8a4a4a' }}>{a.qty}</span>
                <span style={{ color:'#4a2a2a', overflow:'hidden', maxWidth:80, whiteSpace:'nowrap', textOverflow:'ellipsis' }}>
                  {a.entity}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Mid-price */}
      <div style={{
        marginTop:   8,
        textAlign:   'center',
        fontSize:    9,
        color:       '#4a6a5a',
        letterSpacing: 2,
      }}>
        MID: ${(((topBid + topAsk) / 2) || 0).toFixed(2)} · CCUs MINTED: {ccusMinted.toFixed(4)} kg
      </div>
    </div>
  );
}
