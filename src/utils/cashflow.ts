import type {
  BondData,
  BondsCatalog,
  CashFlowRow,
  CurrencyTotals,
  PortfolioPosition,
  PortfolioSummary,
} from '../types';

const MS_PER_DAY = 86_400_000;

export function getTodayLocal(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function parseIsoDateLocal(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export function diffInDays(from: Date, to: Date): number {
  const utcFrom = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const utcTo = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((utcTo - utcFrom) / MS_PER_DAY);
}

export function formatDateAR(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatMonthYearAR(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return iso;
  return `${match[2]}/${match[1]}`;
}

export function formatRelativeDays(days: number): string {
  if (days <= 0) return 'Hoy';
  if (days === 1) return 'Mañana';
  if (days <= 45) return `En ${days} días`;
  const months = Math.round(days / 30);
  if (months < 12) return `En ${months} meses`;
  const years = Math.floor(months / 12);
  const remMonths = months % 12;
  if (remMonths === 0) return years === 1 ? 'En 1 año' : `En ${years} años`;
  return `En ${years}a ${remMonths}m`;
}

export function formatAmount(value: number): string {
  const abs = Math.abs(value);
  const maxDecimals = abs > 0 && abs < 0.01 ? 4 : 2;
  return new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: maxDecimals,
  }).format(value);
}

export function formatMoney(value: number, moneda: string): string {
  return `${formatAmount(value)} ${moneda}`;
}

export function formatNominales(value: number): string {
  return new Intl.NumberFormat('es-AR', {
    maximumFractionDigits: 4,
  }).format(value);
}

export function getSortedCurrencies(totals: CurrencyTotals): string[] {
  return Object.keys(totals).sort((a, b) => {
    if (a === 'USD' && b !== 'USD') return -1;
    if (b === 'USD' && a !== 'USD') return 1;
    if (a === 'ARS' && b !== 'ARS') return -1;
    if (b === 'ARS' && a !== 'ARS') return 1;
    return a.localeCompare(b);
  });
}

export function computeCashFlows(
  portfolio: PortfolioPosition[],
  catalog: BondsCatalog | null,
  today: Date = getTodayLocal(),
): CashFlowRow[] {
  if (!catalog || portfolio.length === 0) return [];

  const rows: CashFlowRow[] = [];

  for (const position of portfolio) {
    if (!Number.isFinite(position.nominales) || position.nominales <= 0) continue;
    const bond: BondData | undefined = catalog.bonos[position.ticker];
    if (!bond) continue;

    const base = bond.base_nominales > 0 ? bond.base_nominales : 100;
    const factor = position.nominales / base;

    bond.pagos.forEach((pago, index) => {
      const dateObj = parseIsoDateLocal(pago.fecha);
      if (!dateObj) return;
      const daysUntil = diffInDays(today, dateObj);
      if (daysUntil < 0) return;

      const renta = factor * (Number.isFinite(pago.renta) ? pago.renta : 0);
      const amortizacion =
        factor * (Number.isFinite(pago.amortizacion) ? pago.amortizacion : 0);
      const total = renta + amortizacion;

      if (total <= 0) return;

      rows.push({
        id: `${bond.ticker}-${pago.fecha}-${index}`,
        fecha: pago.fecha,
        year: dateObj.getFullYear(),
        daysUntil,
        ticker: bond.ticker,
        nombre: bond.nombre,
        tipo: bond.tipo,
        moneda: bond.moneda || 'USD',
        nominales: position.nominales,
        renta,
        amortizacion,
        total,
      });
    });
  }

  rows.sort((a, b) => {
    if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil;
    return a.ticker.localeCompare(b.ticker);
  });

  return rows;
}

export function normalizeSummaryCurrency(moneda: string): string {
  const normalized = moneda.trim().toUpperCase();
  return normalized === 'CCL' ? 'USD' : normalized || 'USD';
}

export function computeSummary(rows: CashFlowRow[]): PortfolioSummary {
  const totalsNext30Days: CurrencyTotals = {};
  const totalsAllFuture: CurrencyTotals = {};
  let countNext30Days = 0;

  for (const row of rows) {
    const currency = normalizeSummaryCurrency(row.moneda);
    totalsAllFuture[currency] = (totalsAllFuture[currency] ?? 0) + row.total;
    if (row.daysUntil <= 30) {
      totalsNext30Days[currency] = (totalsNext30Days[currency] ?? 0) + row.total;
      countNext30Days += 1;
    }
  }

  if (rows.length === 0) {
    return {
      totalsNext30Days,
      countNext30Days: 0,
      totalsAllFuture,
      countAllFuture: 0,
      lastPaymentDate: null,
      nextPaymentDate: null,
      nextPaymentDays: null,
      nextPaymentTickers: [],
      nextPaymentTotals: {},
    };
  }

  const first = rows[0];
  const last = rows[rows.length - 1];
  const nextTickersSet = new Set<string>();
  const nextPaymentTotals: CurrencyTotals = {};

  for (const row of rows) {
    if (row.fecha !== first.fecha) break;
    nextTickersSet.add(row.ticker);
    const currency = normalizeSummaryCurrency(row.moneda);
    nextPaymentTotals[currency] = (nextPaymentTotals[currency] ?? 0) + row.total;
  }

  return {
    totalsNext30Days,
    countNext30Days,
    totalsAllFuture,
    countAllFuture: rows.length,
    lastPaymentDate: last.fecha,
    nextPaymentDate: first.fecha,
    nextPaymentDays: first.daysUntil,
    nextPaymentTickers: Array.from(nextTickersSet),
    nextPaymentTotals,
  };
}

export function parseNumericInput(raw: string): number {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return Number.NaN;
  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');
  let normalized = cleaned;

  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    if (/^[1-9]\d{0,2}(,\d{3})+$/.test(cleaned)) {
      normalized = cleaned.replace(/,/g, '');
    } else {
      normalized = cleaned.replace(',', '.');
    }
  } else if (hasDot) {
    if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(cleaned)) {
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

export function formatSyncTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}
