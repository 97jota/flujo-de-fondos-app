import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, SlidersHorizontal } from 'lucide-react';
import type { CashFlowRow, CurrencyTotals } from '../types';
import {
  formatAmount,
  formatDateAR,
  formatMoney,
  formatRelativeDays,
  getSortedCurrencies,
  normalizeSummaryCurrency,
} from '../utils/cashflow';
import {
  CalendarFiltersModal,
  type CalendarCurrencyFilter,
} from './CalendarFiltersModal';
import { DateDetailModal, type CurrencyBreakdown, type DateGroup } from './DateDetailModal';

interface CashFlowCalendarProps {
  rows: CashFlowRow[];
  hasPortfolio: boolean;
  isLoading: boolean;
  availableTickers: string[];
  selectedTickers: string[];
  onChangeSelectedTickers: (tickers: string[]) => void;
  selectedCurrency: CalendarCurrencyFilter;
  onChangeSelectedCurrency: (currency: CalendarCurrencyFilter) => void;
  onGoToPortfolio?: () => void;
}

const MONTH_NAMES = [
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

interface MonthGroup {
  key: string; // YYYY-MM
  monthIndex: number;
  label: string;
  dates: DateGroup[];
  assetCount: number;
  totals: CurrencyTotals;
  currencies: string[];
  hasSoonPayment: boolean;
}

interface YearGroup {
  year: number;
  months: MonthGroup[];
  dates: DateGroup[];
  totals: CurrencyTotals;
}

function formatAssetCount(count: number): string {
  return count === 1 ? '1 activo' : `${count} activos`;
}

function formatYearMeta(monthsCount: number, datesCount: number): string {
  const monthsLabel = monthsCount === 1 ? '1 mes' : `${monthsCount} meses`;
  const datesLabel = datesCount === 1 ? '1 fecha' : `${datesCount} fechas`;
  return `${monthsLabel} · ${datesLabel}`;
}

export function CashFlowCalendar({
  rows,
  hasPortfolio,
  isLoading,
  availableTickers,
  selectedTickers,
  onChangeSelectedTickers,
  selectedCurrency,
  onChangeSelectedCurrency,
  onGoToPortfolio,
}: CashFlowCalendarProps) {
  const [collapsedYears, setCollapsedYears] = useState<Set<number>>(() => new Set());
  const [expandedMonths, setExpandedMonths] = useState<Set<string>>(() => new Set());
  const [isTotalsExpanded, setIsTotalsExpanded] = useState<boolean>(false);
  const [isFiltersOpen, setIsFiltersOpen] = useState<boolean>(false);
  const [selectedDateIso, setSelectedDateIso] = useState<string | null>(null);

  const filteredRows = useMemo(() => {
    const selectedSet = selectedTickers.length > 0 ? new Set(selectedTickers) : null;
    return rows.filter((row) => {
      if (selectedSet && !selectedSet.has(row.ticker)) return false;
      const currency = row.moneda.trim().toUpperCase();
      if (selectedCurrency === 'ARS' && currency !== 'ARS') return false;
      if (selectedCurrency === 'USD_GROUP' && currency !== 'USD' && currency !== 'CCL') {
        return false;
      }
      return true;
    });
  }, [rows, selectedTickers, selectedCurrency]);

  const filteredAssetCount = useMemo(() => {
    const set = new Set<string>();
    for (const row of filteredRows) set.add(row.ticker);
    return set.size;
  }, [filteredRows]);

  const dateGroups = useMemo<DateGroup[]>(() => {
    const groups: DateGroup[] = [];
    const byDate = new Map<string, DateGroup>();

    for (const row of filteredRows) {
      let group = byDate.get(row.fecha);
      if (!group) {
        group = {
          fecha: row.fecha,
          year: row.year,
          daysUntil: row.daysUntil,
          rows: [],
          byCurrency: {},
          currencies: [],
        };
        byDate.set(row.fecha, group);
        groups.push(group);
      }

      group.rows.push(row);
      const entry = group.byCurrency[row.moneda] ?? {
        renta: 0,
        amortizacion: 0,
        total: 0,
      };
      entry.renta += row.renta;
      entry.amortizacion += row.amortizacion;
      entry.total += row.total;
      group.byCurrency[row.moneda] = entry;
    }

    for (const group of groups) {
      group.currencies = getSortedCurrencies(
        Object.fromEntries(Object.entries(group.byCurrency).map(([k, v]) => [k, v.total])),
      );
    }

    return groups;
  }, [filteredRows]);

  const yearGroups = useMemo<YearGroup[]>(() => {
    const groups: YearGroup[] = [];
    const monthTickers = new Map<string, Set<string>>();

    for (const dateGroup of dateGroups) {
      let currentYear = groups[groups.length - 1];
      if (!currentYear || currentYear.year !== dateGroup.year) {
        currentYear = { year: dateGroup.year, months: [], dates: [], totals: {} };
        groups.push(currentYear);
      }
      currentYear.dates.push(dateGroup);

      const monthKey = dateGroup.fecha.slice(0, 7);
      const monthIndex = Number(dateGroup.fecha.slice(5, 7)) - 1;
      let currentMonth = currentYear.months[currentYear.months.length - 1];
      if (!currentMonth || currentMonth.key !== monthKey) {
        currentMonth = {
          key: monthKey,
          monthIndex,
          label: MONTH_NAMES[monthIndex] ?? monthKey,
          dates: [],
          assetCount: 0,
          totals: {},
          currencies: [],
          hasSoonPayment: false,
        };
        currentYear.months.push(currentMonth);
      }

      currentMonth.dates.push(dateGroup);
      if (dateGroup.daysUntil <= 30) {
        currentMonth.hasSoonPayment = true;
      }

      let tickerSet = monthTickers.get(monthKey);
      if (!tickerSet) {
        tickerSet = new Set<string>();
        monthTickers.set(monthKey, tickerSet);
      }
      for (const row of dateGroup.rows) {
        tickerSet.add(row.ticker);
        const unifiedCurrency = normalizeSummaryCurrency(row.moneda);
        currentMonth.totals[unifiedCurrency] =
          (currentMonth.totals[unifiedCurrency] ?? 0) + row.total;
        currentYear.totals[unifiedCurrency] =
          (currentYear.totals[unifiedCurrency] ?? 0) + row.total;
      }
    }

    for (const yearGroup of groups) {
      for (const monthGroup of yearGroup.months) {
        monthGroup.assetCount = monthTickers.get(monthGroup.key)?.size ?? 0;
        monthGroup.currencies = getSortedCurrencies(monthGroup.totals);
      }
    }

    return groups;
  }, [dateGroups]);

  const selectedDateGroup = useMemo(
    () => (selectedDateIso ? dateGroups.find((g) => g.fecha === selectedDateIso) ?? null : null),
    [dateGroups, selectedDateIso],
  );

  const footerTotals = useMemo(() => {
    const byCurrency: Record<string, CurrencyBreakdown> = {};
    for (const row of filteredRows) {
      const currency = normalizeSummaryCurrency(row.moneda);
      const entry = byCurrency[currency] ?? { renta: 0, amortizacion: 0, total: 0 };
      entry.renta += row.renta;
      entry.amortizacion += row.amortizacion;
      entry.total += row.total;
      byCurrency[currency] = entry;
    }
    return byCurrency;
  }, [filteredRows]);

  const footerCurrencies = getSortedCurrencies(
    Object.fromEntries(Object.entries(footerTotals).map(([k, v]) => [k, v.total])),
  );

  function toggleYear(year: number) {
    setCollapsedYears((prev) => {
      const next = new Set(prev);
      if (next.has(year)) {
        next.delete(year);
      } else {
        next.add(year);
      }
      return next;
    });
  }

  function toggleMonth(monthKey: string) {
    setExpandedMonths((prev) => {
      const next = new Set(prev);
      if (next.has(monthKey)) {
        next.delete(monthKey);
      } else {
        next.add(monthKey);
      }
      return next;
    });
  }

  const activeFilterCount = (selectedCurrency !== 'ALL' ? 1 : 0) + selectedTickers.length;
  const isFiltered = activeFilterCount > 0;
  const totalDatesCount = dateGroups.length;
  const showFiltersButton = !isLoading && hasPortfolio && availableTickers.length > 0;

  return (
    <>
      <div className="rounded-2xl bg-surface border border-line overflow-hidden">
        {/* Header & single Filtros trigger */}
        <div className="px-5 py-4 border-b border-line flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-ink">Calendario de cobros</h2>
            {!isLoading && hasPortfolio && (
              <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                {totalDatesCount} {totalDatesCount === 1 ? 'fecha' : 'fechas'}
                {filteredRows.length > totalDatesCount && (
                  <>
                    <span aria-hidden="true"> · </span>
                    {filteredRows.length} cobros
                  </>
                )}
                {filteredAssetCount > 0 && (
                  <>
                    <span aria-hidden="true"> · </span>
                    {filteredAssetCount}{' '}
                    {filteredAssetCount === 1 ? 'activo' : 'activos'}
                  </>
                )}
              </p>
            )}
          </div>

          {showFiltersButton && (
            <button
              type="button"
              onClick={() => setIsFiltersOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={isFiltersOpen}
              className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                isFiltered
                  ? 'border-accent-border bg-accent-soft text-accent-text hover:bg-accent-soft-hover'
                  : 'border-line-input bg-canvas text-ink-button hover:bg-surface-hover hover:border-line-hover'
              }`}
            >
              <SlidersHorizontal aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              <span>{isFiltered ? `Filtros (${activeFilterCount})` : 'Filtros'}</span>
            </button>
          )}
        </div>

        {/* Body states */}
        {isLoading ? (
          <div className="divide-y divide-line" aria-busy="true">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="px-5 py-4 flex items-center justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-40 rounded bg-skeleton animate-pulse" />
                  <div className="h-3 w-56 rounded bg-skeleton-soft animate-pulse" />
                </div>
                <div className="h-4 w-24 rounded bg-skeleton animate-pulse" />
              </div>
            ))}
          </div>
        ) : !hasPortfolio ? (
          <div className="px-6 py-14 text-center max-w-md mx-auto">
            <p className="text-base font-medium text-ink">Tu calendario está vacío</p>
            <p className="mt-1.5 text-sm text-ink-muted leading-relaxed">
              Agregá bonos u obligaciones negociables en Mi Cartera para ver todos tus cobros
              futuros ordenados por fecha.
            </p>
            {onGoToPortfolio && (
              <button
                type="button"
                onClick={onGoToPortfolio}
                className="mt-5 min-h-[44px] inline-flex items-center justify-center rounded-xl bg-accent hover:bg-accent-hover text-accent-ink font-semibold text-sm px-5 py-2.5 transition-colors cursor-pointer"
              >
                Ir a Mi Cartera
              </button>
            )}
          </div>
        ) : dateGroups.length === 0 ? (
          <div className="px-6 py-12 text-center max-w-md mx-auto">
            <p className="text-base font-medium text-ink">
              {isFiltered
                ? 'No hay cobros para los filtros seleccionados'
                : 'Sin pagos futuros pendientes'}
            </p>
            <p className="mt-1.5 text-sm text-ink-muted">
              {isFiltered
                ? 'Probá limpiar o cambiar los filtros para volver a ver el calendario.'
                : 'Los activos en tu cartera no tienen pagos programados a partir de hoy.'}
            </p>
            {isFiltered && (
              <button
                type="button"
                onClick={() => {
                  onChangeSelectedTickers([]);
                  onChangeSelectedCurrency('ALL');
                }}
                className="mt-4 min-h-[44px] px-4 py-2 rounded-xl border border-line-input text-sm font-medium text-ink-button hover:bg-surface-hover transition-colors cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop / Tablet ledger table */}
            <div className="hidden md:block">
              <table className="w-full table-fixed border-collapse text-left">
                <colgroup>
                  <col className="w-[65%]" />
                  <col className="w-[35%]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-line text-xs font-medium text-ink-muted">
                    <th scope="col" className="py-3 pl-5 pr-3 font-medium">
                      Fecha
                    </th>
                    <th scope="col" className="py-3 pl-3 pr-5 text-right font-medium">
                      Total a cobrar
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {yearGroups.map((group) => {
                    const isCollapsed = collapsedYears.has(group.year);
                    return (
                      <YearTableSection
                        key={group.year}
                        group={group}
                        isCollapsed={isCollapsed}
                        expandedMonths={expandedMonths}
                        onToggle={() => toggleYear(group.year)}
                        onToggleMonth={toggleMonth}
                        onSelectDate={(fecha) => setSelectedDateIso(fecha)}
                      />
                    );
                  })}
                </tbody>

                <tfoot>
                  <tr className="bg-surface-alt border-t border-line-strong">
                    <td colSpan={2} className="p-0">
                      <button
                        type="button"
                        onClick={() => setIsTotalsExpanded((prev) => !prev)}
                        aria-expanded={isTotalsExpanded}
                        className="w-full min-h-[42px] px-5 py-2.5 flex items-center justify-between gap-4 text-left hover:bg-surface-hover-strong transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent/60"
                      >
                        <span className="flex items-center gap-2 text-xs font-semibold text-ink-bright">
                          <ChevronDown
                            aria-hidden="true"
                            className={`h-4 w-4 text-ink-muted shrink-0 transition-transform duration-150 ${
                              isTotalsExpanded ? 'rotate-0' : '-rotate-90'
                            }`}
                          />
                          <span>Total proyectado</span>
                        </span>
                      </button>
                    </td>
                  </tr>

                  {isTotalsExpanded &&
                    footerCurrencies.map((currency, idx) => {
                      const sums = footerTotals[currency];
                      return (
                        <tr
                          key={currency}
                          className="bg-surface-alt border-t border-line"
                        >
                          <td className="py-3.5 pl-5 pr-3 align-top">
                            <p className="text-xs font-semibold text-ink-bright">
                              {idx === 0
                                ? isFiltered
                                  ? 'Total filtrado'
                                  : 'Total proyectado'
                                : ''}
                              {footerCurrencies.length > 1 && (
                                <span className="text-ink-muted font-normal">
                                  {idx === 0 ? ` · ${currency}` : currency}
                                </span>
                              )}
                            </p>
                            <p className="mt-0.5 text-xs text-ink-muted">
                              Renta{' '}
                              <span className="font-mono tabular-nums text-ink-secondary">
                                {formatAmount(sums.renta)}
                              </span>
                              <span aria-hidden="true"> · </span>
                              Amortización{' '}
                              <span className="font-mono tabular-nums text-ink-secondary">
                                {formatAmount(sums.amortizacion)}
                              </span>
                            </p>
                          </td>
                          <td className="py-3.5 pl-3 pr-5 text-right align-top font-mono tabular-nums text-sm font-semibold text-ink">
                            {formatMoney(sums.total, currency)}
                          </td>
                        </tr>
                      );
                    })}
                </tfoot>
              </table>
            </div>

            {/* Mobile stacked accordion list */}
            <div className="md:hidden">
              <div className="divide-y divide-line">
              {yearGroups.map((group) => {
                const isCollapsed = collapsedYears.has(group.year);
                const yearMeta = formatYearMeta(group.months.length, group.dates.length);

                return (
                  <div key={group.year}>
                    <button
                      type="button"
                      onClick={() => toggleYear(group.year)}
                      aria-expanded={!isCollapsed}
                      className="w-full min-h-[44px] bg-surface-alt hover:bg-surface-hover-strong active:bg-surface-hover-strong px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent/60"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <ChevronDown
                          aria-hidden="true"
                          className={`h-4 w-4 text-ink-muted shrink-0 transition-transform duration-150 ${
                            isCollapsed ? '-rotate-90' : 'rotate-0'
                          }`}
                        />
                        <span className="text-xs font-semibold text-ink-bright tabular-nums truncate">
                          {group.year}
                          <span className="font-normal text-ink-muted">
                            <span aria-hidden="true"> · </span>
                            {yearMeta}
                          </span>
                        </span>
                      </span>
                    </button>

                    {!isCollapsed && (
                      <div className="divide-y divide-line border-t border-line">
                        {group.months.map((monthGroup) => {
                          const isMonthExpanded = expandedMonths.has(monthGroup.key);

                          return (
                            <div key={monthGroup.key}>
                              <button
                                type="button"
                                onClick={() => toggleMonth(monthGroup.key)}
                                aria-expanded={isMonthExpanded}
                                className="w-full min-h-[50px] bg-surface hover:bg-surface-hover/55 active:bg-surface-hover px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent/60"
                              >
                                <span className="flex items-center gap-2 min-w-0 flex-1">
                                  <ChevronDown
                                    aria-hidden="true"
                                    className={`h-4 w-4 text-ink-muted shrink-0 transition-transform duration-150 ${
                                      isMonthExpanded ? 'rotate-0' : '-rotate-90'
                                    }`}
                                  />
                                  <span className="min-w-0 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                                    <span className="text-sm font-semibold text-ink">
                                      {monthGroup.label}
                                    </span>
                                    <span aria-hidden="true" className="text-ink-dim text-xs">
                                      ·
                                    </span>
                                    <span className="text-xs text-ink-muted whitespace-nowrap">
                                      {formatAssetCount(monthGroup.assetCount)}
                                    </span>
                                  </span>
                                </span>

                                <div className="text-right space-y-0.5 shrink-0">
                                  {monthGroup.currencies.map((currency) => (
                                    <p
                                      key={currency}
                                      className={`font-mono tabular-nums text-sm font-semibold whitespace-nowrap leading-tight ${
                                        monthGroup.hasSoonPayment ? 'text-accent-text' : 'text-ink'
                                      }`}
                                    >
                                      {formatMoney(monthGroup.totals[currency], currency)}
                                    </p>
                                  ))}
                                </div>
                              </button>

                              {isMonthExpanded && (
                                <ul className="divide-y divide-line border-t border-line bg-canvas/35">
                                  {monthGroup.dates.map((dateGroup) => {
                                    const isSoon = dateGroup.daysUntil <= 30;
                                    const formattedDate = formatDateAR(dateGroup.fecha);

                                    return (
                                      <li key={dateGroup.fecha}>
                                        <button
                                          type="button"
                                          onClick={() => setSelectedDateIso(dateGroup.fecha)}
                                          aria-label={`Ver detalle de cobros del ${formattedDate}`}
                                          className="w-full text-left pl-9 pr-4 py-3 hover:bg-surface-hover/65 active:bg-surface-hover transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent/60"
                                        >
                                          <div className="flex items-center justify-between gap-3">
                                            <div className="min-w-0 flex-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                                              <span className="font-mono tabular-nums text-[13px] font-semibold text-ink">
                                                {formattedDate}
                                              </span>
                                              <span aria-hidden="true" className="text-ink-dim text-xs">
                                                ·
                                              </span>
                                              <span className="text-xs font-medium text-ink-bright">
                                                {formatAssetCount(dateGroup.rows.length)}
                                              </span>
                                              {isSoon && (
                                                <span className="text-xs text-accent-text whitespace-nowrap">
                                                  <span aria-hidden="true">· </span>
                                                  {formatRelativeDays(dateGroup.daysUntil)}
                                                </span>
                                              )}
                                            </div>

                                            <div className="flex items-center gap-1 shrink-0">
                                              <div className="text-right space-y-0.5">
                                                {dateGroup.currencies.map((currency) => (
                                                  <p
                                                    key={currency}
                                                    className={`font-mono tabular-nums text-[13px] font-semibold whitespace-nowrap leading-tight ${
                                                      isSoon ? 'text-accent-text' : 'text-ink'
                                                    }`}
                                                  >
                                                    {formatMoney(
                                                      dateGroup.byCurrency[currency].total,
                                                      currency,
                                                    )}
                                                  </p>
                                                ))}
                                              </div>
                                              <ChevronRight
                                                aria-hidden="true"
                                                className="h-4 w-4 text-ink-dim shrink-0"
                                              />
                                            </div>
                                          </div>
                                        </button>
                                      </li>
                                    );
                                  })}
                                </ul>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
              </div>

              {/* Mobile collapsible totals footer */}
              <div className="bg-surface-alt border-t border-line-strong">
                <button
                  type="button"
                  onClick={() => setIsTotalsExpanded((prev) => !prev)}
                  aria-expanded={isTotalsExpanded}
                  className="w-full min-h-[44px] bg-surface-alt hover:bg-surface-hover-strong active:bg-surface-hover-strong px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent/60"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <ChevronDown
                      aria-hidden="true"
                      className={`h-4 w-4 text-ink-muted shrink-0 transition-transform duration-150 ${
                        isTotalsExpanded ? 'rotate-0' : '-rotate-90'
                      }`}
                    />
                    <span className="text-xs font-semibold text-ink-bright truncate">
                      Total proyectado
                    </span>
                  </span>
                </button>

                {isTotalsExpanded && (
                  <div className="border-t border-line px-4 py-3.5 space-y-2">
                    {footerCurrencies.map((currency) => {
                      const sums = footerTotals[currency];
                      return (
                        <div key={currency} className="space-y-0.5">
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="text-xs font-semibold text-ink-bright">
                              {isFiltered ? 'Total filtrado' : 'Total proyectado'}
                              {footerCurrencies.length > 1 ? ` · ${currency}` : ''}
                            </span>
                            <span className="font-mono tabular-nums text-sm font-semibold text-ink">
                              {formatMoney(sums.total, currency)}
                            </span>
                          </div>
                          <p className="text-xs text-ink-muted">
                            Renta{' '}
                            <span className="font-mono tabular-nums text-ink-secondary">
                              {formatAmount(sums.renta)}
                            </span>
                            <span aria-hidden="true"> · </span>
                            Amortización{' '}
                            <span className="font-mono tabular-nums text-ink-secondary">
                              {formatAmount(sums.amortizacion)}
                            </span>
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      <DateDetailModal group={selectedDateGroup} onClose={() => setSelectedDateIso(null)} />

      <CalendarFiltersModal
        isOpen={isFiltersOpen}
        availableTickers={availableTickers}
        selectedCurrency={selectedCurrency}
        selectedTickers={selectedTickers}
        onApply={(currency, tickers) => {
          onChangeSelectedCurrency(currency);
          onChangeSelectedTickers(tickers);
        }}
        onClose={() => setIsFiltersOpen(false)}
      />
    </>
  );
}

interface YearTableSectionProps {
  group: YearGroup;
  isCollapsed: boolean;
  expandedMonths: Set<string>;
  onToggle: () => void;
  onToggleMonth: (monthKey: string) => void;
  onSelectDate: (fecha: string) => void;
}

function YearTableSection({
  group,
  isCollapsed,
  expandedMonths,
  onToggle,
  onToggleMonth,
  onSelectDate,
}: YearTableSectionProps) {
  const yearMeta = formatYearMeta(group.months.length, group.dates.length);

  return (
    <>
      <tr className="bg-surface-alt border-b border-line">
        <td colSpan={2} className="p-0">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={!isCollapsed}
            className="w-full min-h-[42px] px-5 py-2.5 flex items-center justify-between gap-4 text-left hover:bg-surface-hover-strong transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent/60"
          >
            <span className="flex items-center gap-2 text-xs font-semibold text-ink-bright tabular-nums">
              <ChevronDown
                aria-hidden="true"
                className={`h-4 w-4 text-ink-muted shrink-0 transition-transform duration-150 ${
                  isCollapsed ? '-rotate-90' : 'rotate-0'
                }`}
              />
              <span>
                {group.year}
                <span className="font-normal text-ink-muted">
                  <span aria-hidden="true"> · </span>
                  {yearMeta}
                </span>
              </span>
            </span>
          </button>
        </td>
      </tr>

      {!isCollapsed &&
        group.months.map((monthGroup) => {
          const isMonthExpanded = expandedMonths.has(monthGroup.key);

          return (
            <MonthTableRows
              key={monthGroup.key}
              monthGroup={monthGroup}
              isExpanded={isMonthExpanded}
              onToggle={() => onToggleMonth(monthGroup.key)}
              onSelectDate={onSelectDate}
            />
          );
        })}
    </>
  );
}

interface MonthTableRowsProps {
  monthGroup: MonthGroup;
  isExpanded: boolean;
  onToggle: () => void;
  onSelectDate: (fecha: string) => void;
}

function MonthTableRows({
  monthGroup,
  isExpanded,
  onToggle,
  onSelectDate,
}: MonthTableRowsProps) {
  return (
    <>
      <tr
        role="button"
        tabIndex={0}
        aria-expanded={isExpanded}
        onClick={onToggle}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onToggle();
          }
        }}
        className="bg-surface border-b border-line hover:bg-surface-hover/55 transition-colors cursor-pointer focus:outline-none focus-visible:bg-surface-hover focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent/60"
      >
        <td className="py-3 pl-5 pr-3 align-middle">
          <span className="flex items-center gap-2 min-w-0">
            <ChevronDown
              aria-hidden="true"
              className={`h-4 w-4 text-ink-muted shrink-0 transition-transform duration-150 ${
                isExpanded ? 'rotate-0' : '-rotate-90'
              }`}
            />
            <span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 min-w-0">
              <span className="text-sm font-semibold text-ink">{monthGroup.label}</span>
              <span aria-hidden="true" className="text-ink-dim text-xs">
                ·
              </span>
              <span className="text-xs text-ink-muted whitespace-nowrap">
                {formatAssetCount(monthGroup.assetCount)}
              </span>
            </span>
          </span>
        </td>

        <td className="py-3 pl-3 pr-5 text-right align-middle font-mono tabular-nums text-sm font-semibold whitespace-nowrap">
          <div className="space-y-0.5">
            {monthGroup.currencies.map((currency) => (
              <p
                key={currency}
                className={monthGroup.hasSoonPayment ? 'text-accent-text' : 'text-ink'}
              >
                {formatMoney(monthGroup.totals[currency], currency)}
              </p>
            ))}
          </div>
        </td>
      </tr>

      {isExpanded &&
        monthGroup.dates.map((dateGroup) => {
          const isSoon = dateGroup.daysUntil <= 30;
          const formattedDate = formatDateAR(dateGroup.fecha);

          return (
            <tr
              key={dateGroup.fecha}
              role="button"
              tabIndex={0}
              aria-label={`Ver detalle de cobros del ${formattedDate}`}
              onClick={() => onSelectDate(dateGroup.fecha)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onSelectDate(dateGroup.fecha);
                }
              }}
              className="bg-canvas/35 border-b border-line hover:bg-surface-hover/65 transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:bg-surface-hover focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent/60"
            >
              <td className="py-3 pl-11 pr-3 align-middle">
                <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                  <span className="font-mono tabular-nums text-[13px] font-semibold text-ink">
                    {formattedDate}
                  </span>
                  <span aria-hidden="true" className="text-ink-dim text-xs">
                    ·
                  </span>
                  <span className="text-xs font-medium text-ink-bright">
                    {formatAssetCount(dateGroup.rows.length)}
                  </span>
                  {isSoon && (
                    <span className="text-xs text-accent-text whitespace-nowrap">
                      <span aria-hidden="true">· </span>
                      {formatRelativeDays(dateGroup.daysUntil)}
                    </span>
                  )}
                </div>
              </td>

              <td className="py-3 pl-3 pr-5 text-right align-middle font-mono tabular-nums text-[13px] font-semibold whitespace-nowrap">
                <div className="inline-flex items-center justify-end gap-1.5">
                  <div className="space-y-0.5">
                    {dateGroup.currencies.map((currency) => (
                      <p
                        key={currency}
                        className={isSoon ? 'text-accent-text' : 'text-ink'}
                      >
                        {formatMoney(dateGroup.byCurrency[currency].total, currency)}
                      </p>
                    ))}
                  </div>
                  <ChevronRight aria-hidden="true" className="h-4 w-4 text-ink-dim shrink-0" />
                </div>
              </td>
            </tr>
          );
        })}
    </>
  );
}
