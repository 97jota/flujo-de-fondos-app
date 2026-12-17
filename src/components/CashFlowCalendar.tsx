import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { CashFlowRow, CurrencyTotals } from '../types';
import {
  formatAmount,
  formatDateAR,
  formatMoney,
  formatRelativeDays,
  getSortedCurrencies,
} from '../utils/cashflow';
import { DateDetailModal, type CurrencyBreakdown, type DateGroup } from './DateDetailModal';

interface CashFlowCalendarProps {
  rows: CashFlowRow[];
  hasPortfolio: boolean;
  isLoading: boolean;
  availableTickers: string[];
  selectedTicker: string;
  onSelectTicker: (ticker: string) => void;
  availableCurrencies: string[];
  selectedCurrency: string;
  onSelectCurrency: (currency: string) => void;
  onGoToPortfolio?: () => void;
}

interface YearGroup {
  year: number;
  dates: DateGroup[];
  totals: CurrencyTotals;
}

function formatTotalsInline(totals: CurrencyTotals): string {
  return getSortedCurrencies(totals)
    .map((c) => formatMoney(totals[c], c))
    .join(' · ');
}

function formatTickersList(rows: CashFlowRow[]): string {
  const unique = Array.from(new Set(rows.map((r) => r.ticker)));
  if (unique.length <= 4) return unique.join(', ');
  return `${unique.slice(0, 4).join(', ')} y ${unique.length - 4} más`;
}

export function CashFlowCalendar({
  rows,
  hasPortfolio,
  isLoading,
  availableTickers,
  selectedTicker,
  onSelectTicker,
  availableCurrencies,
  selectedCurrency,
  onSelectCurrency,
  onGoToPortfolio,
}: CashFlowCalendarProps) {
  const [collapsedYears, setCollapsedYears] = useState<Set<number>>(() => new Set());
  const [selectedDateIso, setSelectedDateIso] = useState<string | null>(null);

  const filteredRows = useMemo(() => {
    return rows.filter((row) => {
      if (selectedTicker !== 'ALL' && row.ticker !== selectedTicker) return false;
      if (selectedCurrency !== 'ALL' && row.moneda !== selectedCurrency) return false;
      return true;
    });
  }, [rows, selectedTicker, selectedCurrency]);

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
    for (const dateGroup of dateGroups) {
      let current = groups[groups.length - 1];
      if (!current || current.year !== dateGroup.year) {
        current = { year: dateGroup.year, dates: [], totals: {} };
        groups.push(current);
      }
      current.dates.push(dateGroup);
      for (const currency of dateGroup.currencies) {
        current.totals[currency] =
          (current.totals[currency] ?? 0) + dateGroup.byCurrency[currency].total;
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
      const entry = byCurrency[row.moneda] ?? { renta: 0, amortizacion: 0, total: 0 };
      entry.renta += row.renta;
      entry.amortizacion += row.amortizacion;
      entry.total += row.total;
      byCurrency[row.moneda] = entry;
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

  const isFiltered = selectedTicker !== 'ALL' || selectedCurrency !== 'ALL';
  const showTickerFilter = availableTickers.length > 1;
  const showCurrencyFilter = availableCurrencies.length > 1;
  const totalDatesCount = dateGroups.length;

  return (
    <>
      <div className="rounded-2xl bg-[#121721] border border-[#1F2735] overflow-hidden">
        {/* Header & filters */}
        <div className="px-5 pt-5 pb-4 border-b border-[#1F2735]">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold text-[#F1F5F9]">Calendario de cobros</h2>
            {!isLoading && hasPortfolio && (
              <span className="text-xs text-[#8292A8] tabular-nums">
                {totalDatesCount} {totalDatesCount === 1 ? 'fecha' : 'fechas'}
                {filteredRows.length > totalDatesCount && (
                  <>
                    <span aria-hidden="true"> · </span>
                    {filteredRows.length} cobros
                  </>
                )}
                {!isFiltered && availableTickers.length > 0 && (
                  <>
                    <span aria-hidden="true"> · </span>
                    {availableTickers.length}{' '}
                    {availableTickers.length === 1 ? 'activo' : 'activos'}
                  </>
                )}
              </span>
            )}
          </div>

          {(showTickerFilter || showCurrencyFilter) && !isLoading && (
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
              {showTickerFilter && (
                <div
                  role="group"
                  aria-label="Filtrar por ticker"
                  className="flex items-center gap-1 p-1 rounded-xl bg-[#0B0E14] border border-[#1F2735] overflow-x-auto max-w-full"
                >
                  <button
                    type="button"
                    onClick={() => onSelectTicker('ALL')}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      selectedTicker === 'ALL'
                        ? 'bg-[#1D2636] text-[#F1F5F9]'
                        : 'text-[#8292A8] hover:text-[#CBD5E1]'
                    }`}
                  >
                    Todos
                  </button>
                  {availableTickers.map((ticker) => (
                    <button
                      key={ticker}
                      type="button"
                      onClick={() => onSelectTicker(ticker)}
                      className={`min-h-[34px] px-3 py-1 rounded-lg font-mono text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        selectedTicker === ticker
                          ? 'bg-[#1D2636] text-[#F1F5F9]'
                          : 'text-[#8292A8] hover:text-[#CBD5E1]'
                      }`}
                    >
                      {ticker}
                    </button>
                  ))}
                </div>
              )}

              {showCurrencyFilter && (
                <div
                  role="group"
                  aria-label="Filtrar por moneda"
                  className="flex items-center gap-1 p-1 rounded-xl bg-[#0B0E14] border border-[#1F2735]"
                >
                  <button
                    type="button"
                    onClick={() => onSelectCurrency('ALL')}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      selectedCurrency === 'ALL'
                        ? 'bg-[#1D2636] text-[#F1F5F9]'
                        : 'text-[#8292A8] hover:text-[#CBD5E1]'
                    }`}
                  >
                    Todas
                  </button>
                  {availableCurrencies.map((currency) => (
                    <button
                      key={currency}
                      type="button"
                      onClick={() => onSelectCurrency(currency)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg font-mono text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        selectedCurrency === currency
                          ? 'bg-[#1D2636] text-[#F1F5F9]'
                          : 'text-[#8292A8] hover:text-[#CBD5E1]'
                      }`}
                    >
                      {currency}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Body states */}
        {isLoading ? (
          <div className="divide-y divide-[#1F2735]" aria-busy="true">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="px-5 py-4 flex items-center justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-40 rounded bg-[#1C2433] animate-pulse" />
                  <div className="h-3 w-56 rounded bg-[#18202E] animate-pulse" />
                </div>
                <div className="h-4 w-24 rounded bg-[#1C2433] animate-pulse" />
              </div>
            ))}
          </div>
        ) : !hasPortfolio ? (
          <div className="px-6 py-14 text-center max-w-md mx-auto">
            <p className="text-base font-medium text-[#F1F5F9]">Tu calendario está vacío</p>
            <p className="mt-1.5 text-sm text-[#8292A8] leading-relaxed">
              Agregá bonos u obligaciones negociables en Mi Cartera para ver todos tus cobros
              futuros ordenados por fecha.
            </p>
            {onGoToPortfolio && (
              <button
                type="button"
                onClick={onGoToPortfolio}
                className="mt-5 min-h-[44px] inline-flex items-center justify-center rounded-xl bg-[#10B981] hover:bg-[#16CC8F] text-[#041D14] font-semibold text-sm px-5 py-2.5 transition-colors cursor-pointer"
              >
                Ir a Mi Cartera
              </button>
            )}
          </div>
        ) : dateGroups.length === 0 ? (
          <div className="px-6 py-12 text-center max-w-md mx-auto">
            <p className="text-base font-medium text-[#F1F5F9]">
              {isFiltered ? 'Sin cobros para este filtro' : 'Sin pagos futuros pendientes'}
            </p>
            <p className="mt-1.5 text-sm text-[#8292A8]">
              {isFiltered
                ? 'Probá limpiar el filtro para volver a ver todo el calendario.'
                : 'Los activos en tu cartera no tienen pagos programados a partir de hoy.'}
            </p>
            {isFiltered && (
              <button
                type="button"
                onClick={() => {
                  onSelectTicker('ALL');
                  onSelectCurrency('ALL');
                }}
                className="mt-4 min-h-[44px] px-4 py-2 rounded-xl border border-[#253042] text-sm font-medium text-[#E2E8F0] hover:bg-[#171E2B] transition-colors cursor-pointer"
              >
                Ver todos los cobros
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop / Tablet ledger table */}
            <div className="hidden md:block">
              <table className="w-full table-fixed border-collapse text-left">
                <colgroup>
                  <col className="w-[23%]" />
                  <col className="w-[28%]" />
                  <col className="w-[14%]" />
                  <col className="w-[14%]" />
                  <col className="w-[21%]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-[#1F2735] text-xs font-medium text-[#8292A8]">
                    <th scope="col" className="py-3 pl-5 pr-3 font-medium">
                      Fecha
                    </th>
                    <th scope="col" className="py-3 px-3 font-medium">
                      Activo
                    </th>
                    <th scope="col" className="py-3 px-3 text-right font-medium">
                      Renta
                    </th>
                    <th scope="col" className="py-3 px-3 text-right font-medium">
                      Amortización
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
                        onToggle={() => toggleYear(group.year)}
                        onSelectDate={(fecha) => setSelectedDateIso(fecha)}
                      />
                    );
                  })}
                </tbody>

                <tfoot>
                  {footerCurrencies.map((currency, idx) => {
                    const sums = footerTotals[currency];
                    return (
                      <tr
                        key={currency}
                        className={`bg-[#0E131B] ${idx === 0 ? 'border-t border-[#2D384C]' : 'border-t border-[#1F2735]'}`}
                      >
                        <td
                          colSpan={2}
                          className="py-3.5 pl-5 pr-3 text-xs font-semibold text-[#CBD5E1]"
                        >
                          {idx === 0 ? (isFiltered ? 'Total filtrado' : 'Total proyectado') : ''}
                          {footerCurrencies.length > 1 && (
                            <span className="text-[#8292A8] font-normal">
                              {idx === 0 ? ` · ${currency}` : currency}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs font-medium text-[#A1B0C4]">
                          {formatAmount(sums.renta)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs font-medium text-[#A1B0C4]">
                          {formatAmount(sums.amortizacion)}
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right font-mono tabular-nums text-sm font-semibold text-[#F1F5F9]">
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
              <div className="divide-y divide-[#1F2735]">
              {yearGroups.map((group) => {
                const isCollapsed = collapsedYears.has(group.year);
                const datesCountLabel =
                  group.dates.length === 1 ? '1 fecha' : `${group.dates.length} fechas`;

                return (
                  <div key={group.year}>
                    <button
                      type="button"
                      onClick={() => toggleYear(group.year)}
                      aria-expanded={!isCollapsed}
                      className="w-full min-h-[44px] bg-[#0E131B] hover:bg-[#141B27] active:bg-[#141B27] px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#10B981]/60"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <ChevronDown
                          aria-hidden="true"
                          className={`h-4 w-4 text-[#8292A8] shrink-0 transition-transform duration-150 ${
                            isCollapsed ? '-rotate-90' : 'rotate-0'
                          }`}
                        />
                        <span className="text-xs font-semibold text-[#CBD5E1] tabular-nums truncate">
                          {group.year}
                          <span className="font-normal text-[#8292A8]">
                            <span aria-hidden="true"> · </span>
                            {datesCountLabel}
                          </span>
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-xs text-[#A1B0C4] whitespace-nowrap shrink-0">
                        {formatTotalsInline(group.totals)}
                      </span>
                    </button>

                    {!isCollapsed && (
                      <ul className="divide-y divide-[#1F2735] border-t border-[#1F2735]">
                        {group.dates.map((dateGroup) => {
                          const isSoon = dateGroup.daysUntil <= 30;
                          const isMultiple = dateGroup.rows.length > 1;
                          const singleRow = dateGroup.rows[0];
                          const formattedDate = formatDateAR(dateGroup.fecha);
                          const hasMultipleCurrencies = dateGroup.currencies.length > 1;

                          return (
                            <li key={dateGroup.fecha}>
                              <button
                                type="button"
                                onClick={() => setSelectedDateIso(dateGroup.fecha)}
                                aria-label={`Ver detalle de cobros del ${formattedDate}`}
                                className="w-full text-left px-4 py-3.5 hover:bg-[#171E2B]/65 active:bg-[#171E2B] transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#10B981]/60"
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                                      {isMultiple ? (
                                        <>
                                          <span className="font-mono tabular-nums text-sm font-semibold text-[#F1F5F9]">
                                            {formattedDate}
                                          </span>
                                          <span aria-hidden="true" className="text-[#64748B] text-xs">
                                            ·
                                          </span>
                                          <span className="text-[13px] font-medium text-[#CBD5E1]">
                                            {dateGroup.rows.length} activos
                                          </span>
                                        </>
                                      ) : (
                                        <>
                                          <span className="font-mono text-sm font-semibold text-[#F1F5F9]">
                                            {singleRow.ticker}
                                          </span>
                                          <span aria-hidden="true" className="text-[#64748B] text-xs">
                                            ·
                                          </span>
                                          <span className="font-mono tabular-nums text-[13px] text-[#A1B0C4]">
                                            {formattedDate}
                                          </span>
                                        </>
                                      )}
                                      {isSoon && (
                                        <span className="text-xs text-[#34D399] whitespace-nowrap">
                                          <span aria-hidden="true">· </span>
                                          {formatRelativeDays(dateGroup.daysUntil)}
                                        </span>
                                      )}
                                    </div>

                                    {/* Renta & Amortización summary line */}
                                    <div className="mt-1 space-y-0.5">
                                      {dateGroup.currencies.map((currency) => {
                                        const sums = dateGroup.byCurrency[currency];
                                        return (
                                          <p
                                            key={currency}
                                            className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#8292A8]"
                                          >
                                            {hasMultipleCurrencies && (
                                              <span className="font-mono text-[11px] text-[#A1B0C4]">
                                                {currency}:
                                              </span>
                                            )}
                                            <span>
                                              Renta{' '}
                                              <span
                                                className={`font-mono tabular-nums ${
                                                  sums.renta > 0
                                                    ? 'text-[#CBD5E1]'
                                                    : 'text-[#64748B]'
                                                }`}
                                              >
                                                {formatAmount(sums.renta)}
                                              </span>
                                            </span>
                                            <span aria-hidden="true">·</span>
                                            <span>
                                              Amortización{' '}
                                              <span
                                                className={`font-mono tabular-nums ${
                                                  sums.amortizacion > 0
                                                    ? 'text-[#CBD5E1]'
                                                    : 'text-[#64748B]'
                                                }`}
                                              >
                                                {formatAmount(sums.amortizacion)}
                                              </span>
                                            </span>
                                          </p>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  <div className="flex items-start gap-1 shrink-0 pt-0.5">
                                    <div className="text-right space-y-0.5">
                                      {dateGroup.currencies.map((currency) => (
                                        <p
                                          key={currency}
                                          className={`font-mono tabular-nums text-sm font-semibold whitespace-nowrap leading-tight ${
                                            isSoon ? 'text-[#34D399]' : 'text-[#F1F5F9]'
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
                                      className="h-4 w-4 text-[#64748B] shrink-0 mt-0.5"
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

              {/* Mobile totals footer */}
              <div className="bg-[#0E131B] border-t border-[#2D384C] px-4 py-3.5 space-y-2">
                {footerCurrencies.map((currency) => {
                  const sums = footerTotals[currency];
                  return (
                    <div key={currency} className="space-y-0.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-xs font-semibold text-[#CBD5E1]">
                          {isFiltered ? 'Total filtrado' : 'Total proyectado'}
                          {footerCurrencies.length > 1 ? ` · ${currency}` : ''}
                        </span>
                        <span className="font-mono tabular-nums text-sm font-semibold text-[#F1F5F9]">
                          {formatMoney(sums.total, currency)}
                        </span>
                      </div>
                      <p className="text-xs text-[#8292A8]">
                        Renta{' '}
                        <span className="font-mono tabular-nums text-[#A1B0C4]">
                          {formatAmount(sums.renta)}
                        </span>
                        <span aria-hidden="true"> · </span>
                        Amortización{' '}
                        <span className="font-mono tabular-nums text-[#A1B0C4]">
                          {formatAmount(sums.amortizacion)}
                        </span>
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>

      <DateDetailModal group={selectedDateGroup} onClose={() => setSelectedDateIso(null)} />
    </>
  );
}

interface YearTableSectionProps {
  group: YearGroup;
  isCollapsed: boolean;
  onToggle: () => void;
  onSelectDate: (fecha: string) => void;
}

function YearTableSection({
  group,
  isCollapsed,
  onToggle,
  onSelectDate,
}: YearTableSectionProps) {
  const datesCountLabel =
    group.dates.length === 1 ? '1 fecha' : `${group.dates.length} fechas`;

  return (
    <>
      <tr className="bg-[#0E131B] border-b border-[#1F2735]">
        <td colSpan={5} className="p-0">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={!isCollapsed}
            className="w-full min-h-[42px] px-5 py-2.5 flex items-center justify-between gap-4 text-left hover:bg-[#141B27] transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#10B981]/60"
          >
            <span className="flex items-center gap-2 text-xs font-semibold text-[#CBD5E1] tabular-nums">
              <ChevronDown
                aria-hidden="true"
                className={`h-4 w-4 text-[#8292A8] shrink-0 transition-transform duration-150 ${
                  isCollapsed ? '-rotate-90' : 'rotate-0'
                }`}
              />
              <span>
                {group.year}
                <span className="font-normal text-[#8292A8]">
                  <span aria-hidden="true"> · </span>
                  {datesCountLabel}
                </span>
              </span>
            </span>
            <span className="font-mono tabular-nums text-xs text-[#A1B0C4]">
              {formatTotalsInline(group.totals)}
            </span>
          </button>
        </td>
      </tr>

      {!isCollapsed &&
        group.dates.map((dateGroup) => {
          const isSoon = dateGroup.daysUntil <= 30;
          const isMultiple = dateGroup.rows.length > 1;
          const singleRow = dateGroup.rows[0];
          const formattedDate = formatDateAR(dateGroup.fecha);
          const hasMultipleCurrencies = dateGroup.currencies.length > 1;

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
              className="border-b border-[#1F2735] hover:bg-[#171E2B]/65 transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:bg-[#171E2B] focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#10B981]/60"
            >
              <td className="py-3 pl-5 pr-3 align-middle">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono tabular-nums text-sm text-[#F1F5F9]">
                    {formattedDate}
                  </span>
                  {isSoon && (
                    <span className="text-xs text-[#34D399] whitespace-nowrap">
                      {formatRelativeDays(dateGroup.daysUntil)}
                    </span>
                  )}
                </div>
              </td>

              <td className="py-3 px-3 align-middle">
                {isMultiple ? (
                  <div className="min-w-0">
                    <span className="text-sm font-semibold text-[#F1F5F9]">
                      {dateGroup.rows.length} activos
                    </span>
                    <p
                      className="text-xs font-mono text-[#8292A8] truncate"
                      title={dateGroup.rows.map((r) => r.ticker).join(', ')}
                    >
                      {formatTickersList(dateGroup.rows)}
                    </p>
                  </div>
                ) : (
                  <div className="min-w-0">
                    <span className="font-mono text-sm font-semibold text-[#F1F5F9]">
                      {singleRow.ticker}
                    </span>
                    <p className="text-xs text-[#8292A8] truncate" title={singleRow.nombre}>
                      {singleRow.nombre}
                    </p>
                  </div>
                )}
              </td>

              <td className="py-3 px-3 text-right align-middle font-mono tabular-nums text-sm">
                <div className="space-y-0.5">
                  {dateGroup.currencies.map((currency) => {
                    const val = dateGroup.byCurrency[currency].renta;
                    return (
                      <p key={currency} className={val > 0 ? 'text-[#CBD5E1]' : 'text-[#64748B]'}>
                        {formatAmount(val)}
                        {hasMultipleCurrencies && (
                          <span className="text-[11px] text-[#8292A8]"> {currency}</span>
                        )}
                      </p>
                    );
                  })}
                </div>
              </td>

              <td className="py-3 px-3 text-right align-middle font-mono tabular-nums text-sm">
                <div className="space-y-0.5">
                  {dateGroup.currencies.map((currency) => {
                    const val = dateGroup.byCurrency[currency].amortizacion;
                    return (
                      <p key={currency} className={val > 0 ? 'text-[#CBD5E1]' : 'text-[#64748B]'}>
                        {formatAmount(val)}
                        {hasMultipleCurrencies && (
                          <span className="text-[11px] text-[#8292A8]"> {currency}</span>
                        )}
                      </p>
                    );
                  })}
                </div>
              </td>

              <td className="py-3 pl-3 pr-5 text-right align-middle font-mono tabular-nums text-sm font-semibold whitespace-nowrap">
                <div className="inline-flex items-center justify-end gap-1.5">
                  <div className="space-y-0.5">
                    {dateGroup.currencies.map((currency) => (
                      <p
                        key={currency}
                        className={isSoon ? 'text-[#34D399]' : 'text-[#F1F5F9]'}
                      >
                        {formatMoney(dateGroup.byCurrency[currency].total, currency)}
                      </p>
                    ))}
                  </div>
                  <ChevronRight aria-hidden="true" className="h-4 w-4 text-[#64748B] shrink-0" />
                </div>
              </td>
            </tr>
          );
        })}
    </>
  );
}
