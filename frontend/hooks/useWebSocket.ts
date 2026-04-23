'use client';
// hooks/useWebSocket.ts — Authenticated WebSocket with auto-reconnect

import { useState, useEffect, useRef, useCallback } from 'react';
import { TickPayload, WsStatus } from '@/types/market';

const WS_URL  = process.env.NEXT_PUBLIC_WS_URL  ?? 'ws://localhost:8000/api/market-data/stream';
const API_KEY = process.env.NEXT_PUBLIC_GREENARB_API_KEY ?? 'dev-insecure-key-change-me';

const INITIAL_DELAY = 1_500;
const MAX_DELAY     = 15_000;

export function useWebSocket() {
  const [tick,   setTick]   = useState<TickPayload | null>(null);
  const [status, setStatus] = useState<WsStatus>('connecting');
  const [error,  setError]  = useState<string | null>(null);

  const wsRef       = useRef<WebSocket | null>(null);
  const delayRef    = useRef(INITIAL_DELAY);
  const timerRef    = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef  = useRef(true);

  const connect = useCallback(() => {
    if (!mountedRef.current) return;
    setStatus('connecting');

    try {
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!mountedRef.current) return;
        ws.send(API_KEY);
      };

      ws.onmessage = (ev) => {
        if (!mountedRef.current) return;
        try {
          const data = JSON.parse(ev.data as string);
          if (data.event === 'auth_ok') {
            setStatus('authenticated');
            setError(null);
            delayRef.current = INITIAL_DELAY;
          } else if (data.event === 'tick') {
            setTick(data as TickPayload);
          } else if (data.event === 'error') {
            setError(String(data.detail));
          }
        } catch { /* ignore parse errors */ }
      };

      ws.onerror = () => {
        if (!mountedRef.current) return;
        setStatus('error');
        setError('Connection error — retrying…');
      };

      ws.onclose = () => {
        if (!mountedRef.current) return;
        wsRef.current = null;
        setStatus('disconnected');
        const delay = delayRef.current;
        delayRef.current = Math.min(delay * 2, MAX_DELAY);
        timerRef.current = setTimeout(() => {
          if (mountedRef.current) connect();
        }, delay);
      };
    } catch (e) {
      setStatus('error');
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    connect();
    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, [connect]);

  return { tick, status, error };
}
