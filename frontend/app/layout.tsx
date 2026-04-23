// app/layout.tsx — Next.js root layout
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title:       'GreenArb 3.0 — Live ADR Arbitrage Engine',
  description: 'Predictive NSE vs NYSE arbitrage with Kalman Filter, EAA gate, and blockchain CCU audit. Operator: K. VISAGAN',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
