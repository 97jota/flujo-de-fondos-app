export interface BondPaymentRaw {
  fecha: string;
  renta: number;
  amortizacion: number;
}

export interface BondInfoRaw {
  nombre: string;
  tipo: string;
  moneda: string;
  base_nominales: number;
  pagos: BondPaymentRaw[];
}

export interface BondsDatasetRaw {
  ultima_actualizacion?: string;
  bonos: Record<string, BondInfoRaw>;
}

export interface BondData extends BondInfoRaw {
  ticker: string;
}

export interface BondsCatalog {
  ultimaActualizacion: string | null;
  bonos: Record<string, BondData>;
  tickers: string[];
  fetchedAt: string;
}

export interface PortfolioPosition {
  ticker: string;
  nominales: number;
}

export interface CashFlowRow {
  id: string;
  fecha: string;
  year: number;
  daysUntil: number;
  ticker: string;
  nombre: string;
  tipo: string;
  moneda: string;
  nominales: number;
  renta: number;
  amortizacion: number;
  total: number;
}

export type CurrencyTotals = Record<string, number>;

export interface PortfolioSummary {
  totalsNext30Days: CurrencyTotals;
  countNext30Days: number;
  totalsAllFuture: CurrencyTotals;
  countAllFuture: number;
  lastPaymentDate: string | null;
  nextPaymentDate: string | null;
  nextPaymentDays: number | null;
  nextPaymentTickers: string[];
  nextPaymentTotals: CurrencyTotals;
}
