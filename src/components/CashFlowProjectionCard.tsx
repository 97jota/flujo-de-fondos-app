import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, X } from 'lucide-react';
import type { CashFlowRow } from '../types';
import { formatMoney, normalizeSummaryCurrency } from '../utils/cashflow';

type ProjectionGranularity = 'year' | 'month';
type ProjectionCurrency = 'USD' | 'ARS';

interface ProjectionBucket {
  key: string;
  label: string;
  fullLabel: string;
  total: number;
  count: number;
}

const SHORT_MONTHS = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

const LONG_MONTHS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function formatCompactTick(value: number): string {
  if (value === 0) return '0';
  const abs = Math.abs(value);
  const fmt = (num: number, maxDecimals: number) =>
    new Intl.NumberFormat('es-AR', {
      minimumFractionDigits: 0,
      maximumFractionDigits: maxDecimals,
    }).format(num);

  if (abs >= 1_000_000) return `${fmt(value / 1_000_000, 1)} M`;
  if (abs >= 1_000) return `${fmt(value / 1_000, abs >= 10_000 ? 0 : 1)} mil`;
  if (abs >= 100) return fmt(value, 0);
  return fmt(value, 1);
}

function buildBuckets(
  rows: CashFlowRow[],
  currency: ProjectionCurrency,
  granularity: ProjectionGranularity,
): ProjectionBucket[] {
  const map = new Map<string, ProjectionBucket>();

  for (const row of rows) {
    if (normalizeSummaryCurrency(row.moneda) !== currency) continue;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(row.fecha.trim());
    if (!match) continue;

    const year = match[1];
    const monthIndex = Number(match[2]) - 1;
    if (monthIndex < 0 || monthIndex > 11) continue;

    const key = granularity === 'year' ? year : `${year}-${match[2]}`;
    let bucket = map.get(key);
    if (!bucket) {
      bucket =
        granularity === 'year'
          ? {
              key,
              label: year,
              fullLabel: `Año ${year}`,
              total: 0,
              count: 0,
            }
          : {
              key,
              label: `${SHORT_MONTHS[monthIndex]} ${year.slice(2)}`,
              fullLabel: `${LONG_MONTHS[monthIndex]} ${year}`,
              total: 0,
              count: 0,
            };
      map.set(key, bucket);
    }

    bucket.total += row.total;
    bucket.count += 1;
  }

  return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
}

function ProjectionSelectors({
  granularity,
  onChangeGranularity,
  currency,
  onChangeCurrency,
}: {
  granularity: ProjectionGranularity;
  onChangeGranularity: (next: ProjectionGranularity) => void;
  currency: ProjectionCurrency;
  onChangeCurrency: (next: ProjectionCurrency) => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2"
      onClick={(e) => e.stopPropagation()}
    >
      <div
        role="group"
        aria-label="Agrupación del gráfico"
        className="inline-flex items-center p-0.5 rounded-xl bg-canvas border border-line"
      >
        <button
          type="button"
          aria-pressed={granularity === 'year'}
          onClick={() => onChangeGranularity('year')}
          className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
            granularity === 'year'
              ? 'bg-control-active text-ink'
              : 'text-ink-muted hover:text-ink-bright'
          }`}
        >
          Por año
        </button>
        <button
          type="button"
          aria-pressed={granularity === 'month'}
          onClick={() => onChangeGranularity('month')}
          className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
            granularity === 'month'
              ? 'bg-control-active text-ink'
              : 'text-ink-muted hover:text-ink-bright'
          }`}
        >
          Por mes
        </button>
      </div>

      <div
        role="group"
        aria-label="Moneda del gráfico"
        className="inline-flex items-center p-0.5 rounded-xl bg-canvas border border-line"
      >
        <button
          type="button"
          aria-pressed={currency === 'USD'}
          onClick={() => onChangeCurrency('USD')}
          className={`min-h-[32px] px-2.5 py-1 rounded-lg font-mono text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
            currency === 'USD'
              ? 'bg-control-active text-ink'
              : 'text-ink-muted hover:text-ink-bright'
          }`}
        >
          USD
        </button>
        <button
          type="button"
          aria-pressed={currency === 'ARS'}
          onClick={() => onChangeCurrency('ARS')}
          className={`min-h-[32px] px-2.5 py-1 rounded-lg font-mono text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
            currency === 'ARS'
              ? 'bg-control-active text-ink'
              : 'text-ink-muted hover:text-ink-bright'
          }`}
        >
          ARS
        </button>
      </div>
    </div>
  );
}

interface CashFlowProjectionCardProps {
  rows: CashFlowRow[];
  isLoading: boolean;
}

export function CashFlowProjectionCard({ rows, isLoading }: CashFlowProjectionCardProps) {
  const [granularity, setGranularity] = useState<ProjectionGranularity>('year');
  const [currency, setCurrency] = useState<ProjectionCurrency>('USD');
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const pointerDownOnBackdropRef = useRef(false);

  const buckets = useMemo(
    () => buildBuckets(rows, currency, granularity),
    [rows, currency, granularity],
  );

  const maxTotal = useMemo(() => {
    let max = 0;
    for (const bucket of buckets) {
      if (bucket.total > max) max = bucket.total;
    }
    return max;
  }, [buckets]);

  const grandTotal = useMemo(() => {
    let sum = 0;
    for (const bucket of buckets) sum += bucket.total;
    return sum;
  }, [buckets]);

  const activeBucket = useMemo(() => {
    if (buckets.length === 0) return null;
    if (selectedKey) {
      const found = buckets.find((b) => b.key === selectedKey);
      if (found) return found;
    }
    return buckets[0];
  }, [buckets, selectedKey]);

  // Reset selected bar when currency/granularity changes so readout always stays fresh.
  useEffect(() => {
    setSelectedKey(null);
  }, [currency, granularity]);

  // Lock body scroll while expanded modal is open.
  useEffect(() => {
    if (!isModalOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isModalOpen]);

  // Close expanded modal on Escape.
  useEffect(() => {
    if (!isModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsModalOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen]);

  if (isLoading) {
    return (
      <section
        aria-label="Proyección de cobros"
        aria-busy="true"
        className="rounded-2xl bg-surface border border-line p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="h-4 w-36 rounded bg-skeleton animate-pulse" />
          <div className="h-3.5 w-24 rounded bg-skeleton-soft animate-pulse" />
        </div>
        <div className="h-[152px] rounded-xl bg-skeleton-soft/60 animate-pulse" />
      </section>
    );
  }

  const hasData = buckets.length > 0 && maxTotal > 0;
  const shouldScrollPreview = granularity === 'month' || buckets.length > 7;
  const shouldScrollExpanded = granularity === 'month' || buckets.length > 8;

  return (
    <>
      <section
        aria-labelledby="projection-chart-title"
        className="rounded-2xl bg-surface border border-line overflow-hidden"
      >
        <div className="px-5 pt-4 pb-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h3 id="projection-chart-title" className="text-sm font-semibold text-ink">
              Proyección de cobros
            </h3>
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              aria-label="Ampliar gráfico de proyección de cobros"
              className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-accent-text transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Tocar para ampliar</span>
              <Maximize2 aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          </div>

          <ProjectionSelectors
            granularity={granularity}
            onChangeGranularity={setGranularity}
            currency={currency}
            onChangeCurrency={setCurrency}
          />
        </div>

        {/* Clickable compact chart preview (140–160px tall) */}
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          aria-label="Abrir vista ampliada del gráfico de cobros futuros"
          className="w-full px-5 pb-4 pt-1 text-left hover:bg-surface-hover/40 active:bg-surface-hover/70 transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent/60"
        >
          {!hasData ? (
            <div className="h-[144px] rounded-xl border border-dashed border-line bg-canvas/50 flex items-center justify-center px-4 text-center">
              <p className="text-xs text-ink-muted">
                Sin cobros proyectados en esta moneda
              </p>
            </div>
          ) : (
            <div className="h-[152px] rounded-xl bg-surface-alt border border-line px-3 pt-4 pb-2.5 flex flex-col">
              <div className="relative flex-1 min-h-0 flex">
                {/* Subtle horizontal gridlines */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 bottom-5 flex flex-col justify-between"
                >
                  <div className="border-t border-dashed border-line" />
                  <div className="border-t border-dashed border-line" />
                  <div className="border-t border-line" />
                </div>

                <div
                  className={`relative flex-1 min-w-0 flex items-end gap-2 ${
                    shouldScrollPreview ? 'overflow-x-auto pb-0.5' : ''
                  }`}
                >
                  {buckets.map((bucket) => {
                    const heightPct = (bucket.total / maxTotal) * 100;
                    return (
                      <div
                        key={bucket.key}
                        className={`h-full flex flex-col justify-end items-center ${
                          shouldScrollPreview ? 'w-11 shrink-0' : 'flex-1 min-w-0'
                        }`}
                      >
                        <div className="w-full flex-1 min-h-0 flex items-end justify-center px-0.5">
                          <span
                            aria-hidden="true"
                            className="w-full max-w-[36px] rounded-t-md bg-accent transition-all duration-300"
                            style={{
                              height: `${Math.max(heightPct, 4)}%`,
                            }}
                          />
                        </div>
                        <span className="mt-1.5 h-3.5 text-[10px] leading-none font-mono tabular-nums text-ink-muted whitespace-nowrap">
                          {bucket.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </button>
      </section>

      {/* Expanded modal */}
      {isModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-[var(--theme-backdrop)] backdrop-blur-sm sm:px-4 sm:py-6"
            onPointerDown={(event) => {
              pointerDownOnBackdropRef.current = event.target === event.currentTarget;
            }}
            onClick={(event) => {
              if (pointerDownOnBackdropRef.current && event.target === event.currentTarget) {
                setIsModalOpen(false);
              }
              pointerDownOnBackdropRef.current = false;
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="projection-modal-title"
              className="w-full sm:max-w-3xl h-[88dvh] sm:h-auto sm:max-h-[86dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-surface border-t sm:border border-line-strong overflow-hidden shadow-[var(--theme-shadow)]"
            >
              {/* Modal header */}
              <div className="px-5 py-4 border-b border-line flex items-start justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h2
                    id="projection-modal-title"
                    className="text-base font-semibold text-ink"
                  >
                    Proyección de cobros
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {hasData ? (
                      <>
                        Total acumulado:{' '}
                        <span className="font-mono tabular-nums font-medium text-ink-bright">
                          {formatMoney(grandTotal, currency)}
                        </span>
                      </>
                    ) : (
                      'Solo pagos futuros de tu cartera actual'
                    )}
                    {currency === 'USD' && hasData && (
                      <span> · Incluye USD y CCL</span>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Cerrar gráfico ampliado"
                  className="min-h-[44px] min-w-[44px] -my-2 -mr-2 inline-flex items-center justify-center rounded-xl text-ink-muted hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Selectors */}
              <div className="px-5 py-3.5 border-b border-line bg-surface-alt shrink-0">
                <ProjectionSelectors
                  granularity={granularity}
                  onChangeGranularity={setGranularity}
                  currency={currency}
                  onChangeCurrency={setCurrency}
                />
              </div>

              {/* Expanded chart body */}
              <div className="flex-1 min-h-0 flex flex-col p-5 gap-4 overflow-y-auto overscroll-contain">
                {!hasData ? (
                  <div className="flex-1 min-h-[240px] rounded-xl border border-dashed border-line bg-canvas/50 flex items-center justify-center px-6 text-center">
                    <p className="text-sm text-ink-muted">
                      Sin cobros proyectados en esta moneda
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Clear interactive readout / tooltip bar */}
                    {activeBucket && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="rounded-xl border border-accent-border bg-accent-soft px-4 py-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 shrink-0"
                      >
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm font-semibold text-ink">
                            {activeBucket.fullLabel}
                          </span>
                          <span className="text-xs text-ink-muted tabular-nums">
                            {activeBucket.count}{' '}
                            {activeBucket.count === 1 ? 'cobro' : 'cobros'}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums text-base font-bold text-accent-text">
                          {formatMoney(activeBucket.total, currency)}
                        </span>
                      </div>
                    )}

                    {/* Larger scrollable bar chart */}
                    <div className="h-[290px] sm:h-[320px] shrink-0 rounded-xl bg-surface-alt border border-line px-3 sm:px-4 pt-5 pb-3 flex gap-2.5">
                      {/* Y-axis reference labels */}
                      <div
                        aria-hidden="true"
                        className="w-12 sm:w-14 shrink-0 pb-7 pt-5 flex flex-col justify-between items-end text-[10px] sm:text-[11px] font-mono tabular-nums text-ink-muted"
                      >
                        <span className="whitespace-nowrap">{formatCompactTick(maxTotal)}</span>
                        <span className="whitespace-nowrap">
                          {formatCompactTick(maxTotal / 2)}
                        </span>
                        <span className="whitespace-nowrap">0</span>
                      </div>

                      <div className="relative flex-1 min-w-0 flex">
                        {/* Gridlines */}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-5 bottom-7 flex flex-col justify-between"
                        >
                          <div className="border-t border-dashed border-line" />
                          <div className="border-t border-dashed border-line" />
                          <div className="border-t border-line-strong" />
                        </div>

                        <div
                          className={`relative flex-1 min-w-0 flex items-end gap-2.5 sm:gap-3 ${
                            shouldScrollExpanded
                              ? 'overflow-x-auto overscroll-x-contain pb-1'
                              : ''
                          }`}
                        >
                          {buckets.map((bucket) => {
                            const heightPct = (bucket.total / maxTotal) * 100;
                            const isActive = activeBucket?.key === bucket.key;
                            return (
                              <button
                                key={bucket.key}
                                type="button"
                                onClick={() => setSelectedKey(bucket.key)}
                                onMouseEnter={() => setSelectedKey(bucket.key)}
                                onFocus={() => setSelectedKey(bucket.key)}
                                aria-label={`${bucket.fullLabel}: ${formatMoney(bucket.total, currency)}`}
                                aria-pressed={isActive}
                                className={`h-full flex flex-col justify-end items-center group cursor-pointer focus:outline-none ${
                                  shouldScrollExpanded ? 'w-14 sm:w-16 shrink-0' : 'flex-1 min-w-0'
                                }`}
                              >
                                <span
                                  className={`mb-1 h-4 text-[10px] leading-none font-mono tabular-nums whitespace-nowrap transition-colors ${
                                    isActive
                                      ? 'text-accent-text font-semibold'
                                      : 'text-ink-muted group-hover:text-ink-bright'
                                  }`}
                                >
                                  {formatCompactTick(bucket.total)}
                                </span>

                                <div className="w-full flex-1 min-h-0 flex items-end justify-center px-1">
                                  <span
                                    className={`w-full max-w-[48px] rounded-t-lg transition-all duration-200 ${
                                      isActive
                                        ? 'bg-accent-hover ring-2 ring-accent/40'
                                        : 'bg-accent/85 group-hover:bg-accent'
                                    }`}
                                    style={{
                                      height: `${Math.max(heightPct, 4)}%`,
                                    }}
                                  />
                                </div>

                                <span
                                  className={`mt-2 h-5 text-[11px] leading-none font-mono tabular-nums whitespace-nowrap transition-colors ${
                                    isActive
                                      ? 'text-ink font-semibold'
                                      : 'text-ink-muted group-hover:text-ink-bright'
                                  }`}
                                >
                                  {bucket.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {shouldScrollExpanded && (
                      <p className="text-[11px] text-ink-muted text-center shrink-0">
                        Deslizá horizontalmente para ver todos los períodos · Tocá una barra para
                        ver el monto exacto.
                      </p>
                    )}
                  </>
                )}
              </div>

              {/* Footer */}
              <div className="px-5 py-3 border-t border-line bg-surface flex justify-end shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="w-full sm:w-auto min-h-[44px] px-5 py-2 rounded-xl border border-line-input bg-canvas hover:bg-surface-hover text-sm font-medium text-ink-button transition-colors cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
