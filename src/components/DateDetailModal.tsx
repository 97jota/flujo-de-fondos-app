import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { CashFlowRow } from '../types';
import {
  formatAmount,
  formatDateAR,
  formatMoney,
  formatNominales,
  formatRelativeDays,
} from '../utils/cashflow';

export interface CurrencyBreakdown {
  renta: number;
  amortizacion: number;
  total: number;
}

export interface DateGroup {
  fecha: string;
  year: number;
  daysUntil: number;
  rows: CashFlowRow[];
  byCurrency: Record<string, CurrencyBreakdown>;
  currencies: string[];
}

interface DateDetailModalProps {
  group: DateGroup | null;
  onClose: () => void;
}

export function DateDetailModal({ group, onClose }: DateDetailModalProps) {
  const pointerDownOnBackdropRef = useRef(false);

  useEffect(() => {
    if (!group) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [group]);

  useEffect(() => {
    if (!group) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [group, onClose]);

  if (!group) return null;

  const isSoon = group.daysUntil <= 30;
  const formattedDate = formatDateAR(group.fecha);
  const assetCountLabel =
    group.rows.length === 1 ? '1 activo' : `${group.rows.length} activos`;

  return createPortal(
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-[var(--theme-backdrop)] backdrop-blur-sm sm:px-4 sm:py-6"
      onPointerDown={(event) => {
        pointerDownOnBackdropRef.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (pointerDownOnBackdropRef.current && event.target === event.currentTarget) {
          onClose();
        }
        pointerDownOnBackdropRef.current = false;
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="date-detail-modal-title"
        className="w-full sm:max-w-lg max-h-[85dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-surface border-t sm:border border-line-strong overflow-hidden shadow-[var(--theme-shadow)]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-line flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              id="date-detail-modal-title"
              className="text-base font-semibold text-ink tabular-nums"
            >
              Cobros del {formattedDate}
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              <span className={isSoon ? 'text-accent-text' : 'text-ink-secondary'}>
                {formatRelativeDays(group.daysUntil)}
              </span>
              <span aria-hidden="true"> · </span>
              <span>{assetCountLabel}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle"
            className="min-h-[44px] min-w-[44px] -my-2 -mr-2 inline-flex items-center justify-center rounded-xl text-ink-muted hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Day total summary */}
        <div className="px-5 py-3.5 bg-surface-alt border-b border-line shrink-0">
          <p className="text-xs font-medium text-ink-muted">Total del día</p>
          <div className="mt-1 space-y-1.5">
            {group.currencies.map((currency) => {
              const sums = group.byCurrency[currency];
              return (
                <div
                  key={currency}
                  className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5"
                >
                  <span
                    className={`font-mono tabular-nums text-lg font-semibold ${
                      isSoon ? 'text-accent-text' : 'text-ink'
                    }`}
                  >
                    {formatMoney(sums.total, currency)}
                  </span>
                  <span className="text-xs text-ink-muted">
                    Renta{' '}
                    <span className="font-mono tabular-nums text-ink-bright">
                      {formatAmount(sums.renta)}
                    </span>
                    <span aria-hidden="true"> · </span>
                    Amortización{' '}
                    <span className="font-mono tabular-nums text-ink-bright">
                      {formatAmount(sums.amortizacion)}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Per-asset breakdown */}
        <ul
          aria-label="Detalle por activo"
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-line"
        >
          {group.rows.map((row) => (
            <li key={row.id} className="px-5 py-3.5 space-y-1.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                    <span className="font-mono text-sm font-semibold text-ink">
                      {row.ticker}
                    </span>
                    <span aria-hidden="true" className="text-xs text-ink-dim">
                      ·
                    </span>
                    <span className="font-mono text-xs text-ink-bright">{row.moneda}</span>
                    <span aria-hidden="true" className="text-xs text-ink-dim">
                      ·
                    </span>
                    <span className="text-xs text-ink-muted">{row.tipo}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-secondary leading-snug">{row.nombre}</p>
                </div>

                <span className="font-mono tabular-nums text-sm font-semibold text-ink whitespace-nowrap shrink-0">
                  {formatMoney(row.total, row.moneda)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-muted">
                <span>
                  Renta{' '}
                  <span
                    className={`font-mono tabular-nums ${
                      row.renta > 0 ? 'text-ink-bright' : 'text-ink-dim'
                    }`}
                  >
                    {formatAmount(row.renta)}
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Amortización{' '}
                  <span
                    className={`font-mono tabular-nums ${
                      row.amortizacion > 0 ? 'text-ink-bright' : 'text-ink-dim'
                    }`}
                  >
                    {formatAmount(row.amortizacion)}
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formatNominales(row.nominales)} nom.</span>
              </div>
            </li>
          ))}
        </ul>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-line bg-surface flex justify-end shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto min-h-[44px] px-5 py-2 rounded-xl border border-line-input bg-canvas hover:bg-surface-hover text-sm font-medium text-ink-button transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
