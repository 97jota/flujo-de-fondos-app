import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';

export type CalendarCurrencyFilter = 'ALL' | 'ARS' | 'USD_GROUP';

const CURRENCY_OPTIONS: Array<{ value: CalendarCurrencyFilter; label: string }> = [
  { value: 'ALL', label: 'Todas' },
  { value: 'ARS', label: 'Pesos' },
  { value: 'USD_GROUP', label: 'Dólares' },
];

interface CalendarFiltersModalProps {
  isOpen: boolean;
  availableTickers: string[];
  selectedCurrency: CalendarCurrencyFilter;
  selectedTickers: string[];
  onApply: (currency: CalendarCurrencyFilter, tickers: string[]) => void;
  onClose: () => void;
}

export function CalendarFiltersModal({
  isOpen,
  availableTickers,
  selectedCurrency,
  selectedTickers,
  onApply,
  onClose,
}: CalendarFiltersModalProps) {
  const pointerDownOnBackdropRef = useRef(false);
  const [draftCurrency, setDraftCurrency] = useState<CalendarCurrencyFilter>(selectedCurrency);
  const [draftTickers, setDraftTickers] = useState<string[]>(selectedTickers);

  useEffect(() => {
    if (!isOpen) return;
    setDraftCurrency(selectedCurrency);
    setDraftTickers(selectedTickers);
  }, [isOpen, selectedCurrency, selectedTickers]);

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const hasDraftFilters = draftCurrency !== 'ALL' || draftTickers.length > 0;

  function toggleTicker(ticker: string) {
    setDraftTickers((prev) =>
      prev.includes(ticker) ? prev.filter((item) => item !== ticker) : [...prev, ticker],
    );
  }

  function handleClear() {
    setDraftCurrency('ALL');
    setDraftTickers([]);
  }

  function handleApply() {
    onApply(draftCurrency, draftTickers);
    onClose();
  }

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
        aria-labelledby="calendar-filters-modal-title"
        className="w-full sm:max-w-md max-h-[85dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-surface border-t sm:border border-line-strong overflow-hidden shadow-[var(--theme-shadow)]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3 shrink-0">
          <h2 id="calendar-filters-modal-title" className="text-base font-semibold text-ink">
            Filtros
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar filtros"
            className="min-h-[44px] min-w-[44px] -my-2 -mr-2 inline-flex items-center justify-center rounded-xl text-ink-muted hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-6">
          {/* Currency single-select */}
          <section aria-labelledby="filter-currency-label">
            <h3
              id="filter-currency-label"
              className="text-xs font-semibold uppercase tracking-wider text-ink-muted mb-2.5"
            >
              Moneda
            </h3>
            <div
              role="radiogroup"
              aria-labelledby="filter-currency-label"
              className="grid grid-cols-3 gap-2"
            >
              {CURRENCY_OPTIONS.map((option) => {
                const isActive = draftCurrency === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    onClick={() => setDraftCurrency(option.value)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-medium transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                      isActive
                        ? 'border-accent bg-accent-soft text-accent-text ring-1 ring-accent/30'
                        : 'border-line-input bg-canvas text-ink hover:border-line-hover hover:bg-surface-hover'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-ink-muted">
              Dólares incluye pagos en USD y CCL juntos.
            </p>
          </section>

          {/* Tickers multi-select */}
          <section aria-labelledby="filter-tickers-label">
            <div className="flex items-baseline justify-between gap-2 mb-2.5">
              <h3
                id="filter-tickers-label"
                className="text-xs font-semibold uppercase tracking-wider text-ink-muted"
              >
                Activos (Tickers)
              </h3>
              {draftTickers.length > 0 && (
                <span className="text-xs text-accent-text tabular-nums">
                  {draftTickers.length}{' '}
                  {draftTickers.length === 1 ? 'seleccionado' : 'seleccionados'}
                </span>
              )}
            </div>

            {availableTickers.length === 0 ? (
              <p className="text-xs text-ink-muted">No hay activos disponibles para filtrar.</p>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {availableTickers.map((ticker) => {
                    const isSelected = draftTickers.includes(ticker);
                    return (
                      <button
                        key={ticker}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => toggleTicker(ticker)}
                        className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-mono text-xs font-semibold transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                          isSelected
                            ? 'border-accent bg-accent-soft text-accent-text ring-1 ring-accent/30'
                            : 'border-line-input bg-canvas text-ink hover:border-line-hover hover:bg-surface-hover'
                        }`}
                      >
                        {isSelected && (
                          <Check aria-hidden="true" className="h-3.5 w-3.5 stroke-[2.5] shrink-0" />
                        )}
                        <span>{ticker}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-xs text-ink-muted">
                  Si no marcás ninguno, se muestran todos los activos.
                </p>
              </>
            )}
          </section>
        </div>

        {/* Footer actions */}
        <div className="px-5 py-3.5 border-t border-line-strong bg-surface-alt flex items-center gap-2.5 shrink-0 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:pb-3.5">
          <button
            type="button"
            onClick={handleClear}
            disabled={!hasDraftFilters}
            className="flex-1 min-h-[44px] px-4 py-2 rounded-xl border border-line-input bg-canvas hover:bg-surface-hover text-sm font-medium text-ink-button transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
          >
            Limpiar filtros
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-accent hover:bg-accent-hover active:scale-[0.99] text-sm font-semibold text-accent-ink transition-all cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-surface-alt"
          >
            Aplicar
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
