// types/market.ts — GreenArb 3.0 shared data contracts

export interface EAAResult {
  gross_profit: number;
  total_fees:   number;
  net_eaa:      number;
  status:       'EXECUTE' | 'REJECT - UNDERCLOCKING';
  power_mode:   string;
  ccu_minted:   number;
  trade_qty:    number;
}

export interface LedgerSummary {
  total_blocks:   number;
  ccu_events:     number;
  execute_events: number;
  total_ccu_kg:   number;
  merkle_root:    string;
  chain_valid:    boolean;
  latest_hash:    string;
}

export interface TickPayload {
  event:               string;
  timestamp:           number;
  nse_price_inr:       number;
  nyse_price_inr:      number;
  usd_inr_rate:        number;
  gross_spread:        number;
  data_status:         string;
  filtered_spread:     number;
  predicted_spread_5s: number;
  spread_history:      number[];
  kalman_history:      number[];
  latency_ms:          number;
  eaa:                 EAAResult;
  ledger_summary?:     LedgerSummary;
}

export interface ChartDataPoint {
  time:      string;
  raw:       number;
  filtered:  number;
  predicted: number;
}

export interface BlockRecord {
  index:         number;
  timestamp:     number;
  event_type:    string;
  payload:       Record<string, unknown>;
  previous_hash: string;
  hash:          string;
}

export interface AuditResponse {
  merkle_root:   string;
  summary:       LedgerSummary;
  recent_blocks: BlockRecord[];
}

export type WsStatus = 'connecting' | 'authenticated' | 'disconnected' | 'error';
