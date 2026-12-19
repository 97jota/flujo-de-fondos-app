import { ChevronRight } from 'lucide-react';
import type { CurrencyTotals, PortfolioSummary } from '../types';
import {
  formatDateAR,
  formatMoney,
  formatMonthYearAR,
  formatRelativeDays,
  getSortedCurrencies,
  normalizeSummaryCurrency,
} from '../utils/cashflow';

interface SummaryStripProps {
  summary: PortfolioSummary;
  hasPortfolio: boolean;
  isLoading: boolean;
  primaryCurrency: string;
  onOpenNextPayment?: () => void;
}

function CurrencyStack({
  totals,
  emptyLabel,
  className,
}: {
  totals: CurrencyTotals;
  emptyLabel: string;
  className: string;
}) {
  const currencies = getSortedCurrencies(totals);
  if (currencies.length === 0) {
    return <p className={className}>{emptyLabel}</p>;
  }

  return (
    <div className="space-y-0.5">
      {currencies.map((currency) => (
        <p key={currency} className={className}>
          {formatMoney(totals[currency], currency)}
        </p>
      ))}
    </div>
  );
}

export function SummaryStrip({
  summary,
  hasPortfolio,
  isLoading,
  primaryCurrency,
  onOpenNextPayment,
}: SummaryStripProps) {
  const has30DayCash = summary.countNext30Days > 0;
  const hasFutureCash = summary.countAllFuture > 0;
  const normalizedEmptyCurrency = normalizeSummaryCurrency(primaryCurrency);

  if (isLoading) {
    return (
      <section
        id="resumen"
        aria-label="Resumen de cobros"
        className="scroll-mt-20 rounded-2xl bg-surface border border-line overflow-hidden grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-line"
      >
        {[0, 1, 2].map((idx) => (
          <div key={idx} className="px-5 py-4 sm:py-5 space-y-2.5">
            <div className="h-3.5 w-32 rounded bg-skeleton animate-pulse" />
            <div className="h-8 w-44 rounded bg-skeleton animate-pulse" />
            <div className="h-3.5 w-36 rounded bg-skeleton-soft animate-pulse" />
          </div>
        ))}
      </section>
    );
  }

  const nextTotalsText = getSortedCurrencies(summary.nextPaymentTotals)
    .map((c) => formatMoney(summary.nextPaymentTotals[c], c))
    .join(' · ');

  const nextAssetsCount = summary.nextPaymentTickers.length;
  const nextAssetsLabel = nextAssetsCount === 1 ? '1 activo' : `${nextAssetsCount} activos`;
  const formattedNextDate = summary.nextPaymentDate ? formatDateAR(summary.nextPaymentDate) : null;
  const canOpenNextPayment = Boolean(formattedNextDate && onOpenNextPayment);

  const nextSublineTitle =
    formattedNextDate && summary.nextPaymentDays !== null
      ? `${formatRelativeDays(summary.nextPaymentDays)} · ${nextAssetsLabel}${nextTotalsText ? ` · ${nextTotalsText}` : ''}`
      : undefined;

  const nextPaymentContent = (
    <div className="min-w-0 flex-1 flex flex-col justify-between h-full">
      <p className="text-[13px] font-medium text-ink-secondary">Próximo cobro</p>
      <div className="mt-1.5">
        <p
          className={`font-mono tabular-nums text-2xl sm:text-[26px] leading-tight font-semibold ${
            formattedNextDate ? 'text-ink' : 'text-ink-dim'
          }`}
        >
          {formattedNextDate ?? '—'}
        </p>
      </div>
      <p className="mt-1.5 text-xs text-ink-muted truncate" title={nextSublineTitle}>
        {formattedNextDate && summary.nextPaymentDays !== null ? (
          <>
            <span className={summary.nextPaymentDays <= 30 ? 'text-accent-text' : 'text-ink-secondary'}>
              {formatRelativeDays(summary.nextPaymentDays)}
            </span>
            <span aria-hidden="true"> · </span>
            <span>{nextAssetsLabel}</span>
            {nextTotalsText && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="font-mono tabular-nums text-ink-bright">{nextTotalsText}</span>
              </>
            )}
          </>
        ) : (
          'Sin fecha próxima'
        )}
      </p>
    </div>
  );

  return (
    <section
      id="resumen"
      aria-label="Resumen de cobros"
      className="scroll-mt-20 rounded-2xl bg-surface border border-line overflow-hidden grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-line"
    >
      {/* 1. Próximo cobro (interactive when a date exists) */}
      {canOpenNextPayment && formattedNextDate ? (
        <button
          type="button"
          onClick={onOpenNextPayment}
          aria-label={`Ver detalle de cobros del ${formattedNextDate}`}
          className="w-full text-left px-5 py-4 sm:py-5 flex items-center justify-between gap-3 hover:bg-surface-hover/70 active:bg-surface-hover transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent/60"
        >
          {nextPaymentContent}
          <ChevronRight aria-hidden="true" className="h-4 w-4 text-ink-muted shrink-0" />
        </button>
      ) : (
        <div className="px-5 py-4 sm:py-5 flex items-center">{nextPaymentContent}</div>
      )}

      {/* 2. Próximos 30 días */}
      <div className="px-5 py-4 sm:py-5 flex flex-col justify-between">
        <p className="text-[13px] font-medium text-ink-secondary">Próximos 30 días</p>
        <div className="mt-1.5">
          {!hasPortfolio ? (
            <p className="font-mono tabular-nums text-2xl sm:text-[26px] leading-tight font-semibold text-ink-dim">
              —
            </p>
          ) : (
            <CurrencyStack
              totals={summary.totalsNext30Days}
              emptyLabel={formatMoney(0, normalizedEmptyCurrency)}
              className={`font-mono tabular-nums text-2xl sm:text-[26px] leading-tight font-semibold ${
                has30DayCash ? 'text-accent-text' : 'text-ink-secondary'
              }`}
            />
          )}
        </div>
        <p className="mt-1.5 text-xs text-ink-muted">
          {!hasPortfolio
            ? 'Agregá activos para proyectar'
            : has30DayCash
              ? `${summary.countNext30Days} ${summary.countNext30Days === 1 ? 'cobro previsto' : 'cobros previstos'}`
              : 'Sin cobros en los próximos 30 días'}
        </p>
      </div>

      {/* 3. Total acumulado futuro */}
      <div className="px-5 py-4 sm:py-5 flex flex-col justify-between">
        <p className="text-[13px] font-medium text-ink-secondary">Total acumulado futuro</p>
        <div className="mt-1.5">
          {!hasPortfolio ? (
            <p className="font-mono tabular-nums text-2xl sm:text-[26px] leading-tight font-semibold text-ink-dim">
              —
            </p>
          ) : (
            <CurrencyStack
              totals={summary.totalsAllFuture}
              emptyLabel={formatMoney(0, normalizedEmptyCurrency)}
              className={`font-mono tabular-nums text-2xl sm:text-[26px] leading-tight font-semibold ${
                hasFutureCash ? 'text-ink' : 'text-ink-secondary'
              }`}
            />
          )}
        </div>
        <p className="mt-1.5 text-xs text-ink-muted">
          {!hasPortfolio
            ? 'Renta y amortización pendiente'
            : hasFutureCash && summary.lastPaymentDate
              ? `${summary.countAllFuture} ${summary.countAllFuture === 1 ? 'cobro' : 'cobros'} · hasta ${formatMonthYearAR(summary.lastPaymentDate)}`
              : 'Sin pagos futuros registrados'}
        </p>
      </div>
    </section>
  );
}
