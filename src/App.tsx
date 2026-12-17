import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, BarChart3, CalendarDays, RefreshCw, Wallet, WifiOff } from 'lucide-react';
import { CashFlowCalendar } from './components/CashFlowCalendar';
import { DateDetailModal, type CurrencyBreakdown, type DateGroup } from './components/DateDetailModal';
import { PortfolioPanel } from './components/PortfolioPanel';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SummaryStrip } from './components/SummaryStrip';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePortfolio } from './hooks/usePortfolio';
import { fetchBondsCatalog, readCachedCatalog } from './services/bondsApi';
import type { BondsCatalog } from './types';
import {
  computeCashFlows,
  computeSummary,
  formatDateAR,
  formatSyncTimestamp,
  getSortedCurrencies,
} from './utils/cashflow';

type AppTab = 'portfolio' | 'calendar' | 'summary';

export default function App() {
  const { positions, addOrUpdatePosition, removePosition } = usePortfolio();
  const isOnline = useOnlineStatus();

  const [catalog, setCatalog] = useState<BondsCatalog | null>(null);
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [usingCachedCopy, setUsingCachedCopy] = useState<boolean>(false);
  const [refreshNotice, setRefreshNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('portfolio');
  const [selectedTicker, setSelectedTicker] = useState<string>('ALL');
  const [selectedCurrency, setSelectedCurrency] = useState<string>('ALL');
  const [isNextPaymentModalOpen, setIsNextPaymentModalOpen] = useState<boolean>(false);

  const loadCatalog = useCallback(async (manualRefresh: boolean) => {
    if (manualRefresh) {
      setIsRefreshing(true);
      setRefreshNotice(null);
    } else {
      setIsInitialLoading(true);
    }
    setErrorMessage(null);

    try {
      const fresh = await fetchBondsCatalog(manualRefresh);
      setCatalog(fresh);
      setUsingCachedCopy(false);
      if (manualRefresh) {
        const time = formatSyncTimestamp(fresh.fetchedAt);
        setRefreshNotice(time ? `Actualizada ${time}` : 'Base actualizada');
      }
    } catch (err) {
      const detail =
        err instanceof Error ? err.message : 'Error de conexión al consultar los flujos.';
      if (!manualRefresh) {
        const cached = readCachedCatalog();
        if (cached) {
          setCatalog(cached);
          setUsingCachedCopy(true);
          setErrorMessage('No se pudo conectar con GitHub. Mostrando la última copia guardada.');
          return;
        }
      }
      setErrorMessage(detail);
    } finally {
      setIsInitialLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog(false);
  }, [loadCatalog]);

  useEffect(() => {
    if (!refreshNotice) return;
    const timer = window.setTimeout(() => setRefreshNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [refreshNotice]);

  const cashFlows = useMemo(() => computeCashFlows(positions, catalog), [positions, catalog]);
  const summary = useMemo(() => computeSummary(cashFlows), [cashFlows]);

  const nextPaymentDateGroup = useMemo<DateGroup | null>(() => {
    if (cashFlows.length === 0) return null;
    const first = cashFlows[0];
    const rowsForDate = cashFlows.filter((row) => row.fecha === first.fecha);
    const byCurrency: Record<string, CurrencyBreakdown> = {};

    for (const row of rowsForDate) {
      const entry = byCurrency[row.moneda] ?? { renta: 0, amortizacion: 0, total: 0 };
      entry.renta += row.renta;
      entry.amortizacion += row.amortizacion;
      entry.total += row.total;
      byCurrency[row.moneda] = entry;
    }

    const currencies = getSortedCurrencies(
      Object.fromEntries(Object.entries(byCurrency).map(([k, v]) => [k, v.total])),
    );

    return {
      fecha: first.fecha,
      year: first.year,
      daysUntil: first.daysUntil,
      rows: rowsForDate,
      byCurrency,
      currencies,
    };
  }, [cashFlows]);

  const availableTickers = useMemo(() => {
    const set = new Set<string>();
    for (const row of cashFlows) set.add(row.ticker);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [cashFlows]);

  const availableCurrencies = useMemo(() => {
    const set = new Set<string>();
    for (const row of cashFlows) set.add(row.moneda);
    return Array.from(set).sort((a, b) => {
      if (a === 'USD') return -1;
      if (b === 'USD') return 1;
      return a.localeCompare(b);
    });
  }, [cashFlows]);

  const primaryCurrency = useMemo(() => {
    if (availableCurrencies.length > 0) return availableCurrencies[0];
    if (catalog && positions.length > 0) {
      const firstBond = catalog.bonos[positions[0].ticker];
      if (firstBond?.moneda) return firstBond.moneda;
    }
    return 'USD';
  }, [availableCurrencies, catalog, positions]);

  useEffect(() => {
    if (selectedTicker !== 'ALL' && !availableTickers.includes(selectedTicker)) {
      setSelectedTicker('ALL');
    }
  }, [selectedTicker, availableTickers]);

  useEffect(() => {
    if (selectedCurrency !== 'ALL' && !availableCurrencies.includes(selectedCurrency)) {
      setSelectedCurrency('ALL');
    }
  }, [selectedCurrency, availableCurrencies]);

  function handleTabChange(nextTab: AppTab) {
    setActiveTab(nextTab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  const baseDateLabel = catalog?.ultimaActualizacion
    ? formatDateAR(catalog.ultimaActualizacion)
    : isInitialLoading
      ? 'Cargando...'
      : 'Sin datos';

  const navItems: Array<{ id: AppTab; label: string; Icon: typeof Wallet }> = [
    { id: 'portfolio', label: 'Mi Cartera', Icon: Wallet },
    { id: 'calendar', label: 'Calendario', Icon: CalendarDays },
    { id: 'summary', label: 'Resumen', Icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0E14] text-[#F1F5F9]">
      {/* Compact non-sticky top bar so only the bottom nav consumes fixed vertical space */}
      <header className="h-14 border-b border-[#1F2735] bg-[#0B0E14]">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <h1 className="font-display text-base sm:text-lg font-bold tracking-tight text-[#F1F5F9] whitespace-nowrap shrink-0">
            Mi Flujo de Fondos
          </h1>
          <PWAInstallButton />
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 sm:pt-6 pb-[calc(7.5rem+env(safe-area-inset-bottom))]">
        {/* Offline notice */}
        {!isOnline && (
          <div
            role="status"
            className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 flex items-center gap-2.5 text-xs sm:text-sm text-amber-200"
          >
            <WifiOff aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>Sin conexión · Mostrando datos guardados en el dispositivo.</span>
          </div>
        )}
        {/* Fetch error banner */}
        {errorMessage && (
          <div
            role="alert"
            className={`mb-4 rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm ${
              usingCachedCopy
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadCatalog(true)}
              className="min-h-[36px] px-3 rounded-lg border border-current/30 font-medium text-xs hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Reintentar
            </button>
          </div>
        )}

        {activeTab === 'portfolio' && (
          <section aria-label="Mi Cartera">
            <PortfolioPanel
              catalog={catalog}
              positions={positions}
              isLoading={isInitialLoading}
              onAddOrUpdate={addOrUpdatePosition}
              onRemove={removePosition}
            />
          </section>
        )}

        {activeTab === 'calendar' && (
          <section aria-label="Calendario de flujo de fondos">
            <CashFlowCalendar
              rows={cashFlows}
              hasPortfolio={positions.length > 0}
              isLoading={isInitialLoading}
              availableTickers={availableTickers}
              selectedTicker={selectedTicker}
              onSelectTicker={setSelectedTicker}
              availableCurrencies={availableCurrencies}
              selectedCurrency={selectedCurrency}
              onSelectCurrency={setSelectedCurrency}
              onGoToPortfolio={() => handleTabChange('portfolio')}
            />
          </section>
        )}

        {activeTab === 'summary' && (
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-[#F1F5F9]">Resumen</h2>

            <SummaryStrip
              summary={summary}
              hasPortfolio={positions.length > 0}
              isLoading={isInitialLoading}
              primaryCurrency={primaryCurrency}
              onOpenNextPayment={
                nextPaymentDateGroup ? () => setIsNextPaymentModalOpen(true) : undefined
              }
            />

            {/* Database status & manual refresh */}
            <section
              aria-label="Base de datos de flujos"
              className="rounded-2xl bg-[#121721] border border-[#1F2735] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <h3 className="text-sm font-semibold text-[#F1F5F9]">Base de datos</h3>
                <p className="text-xs sm:text-[13px] text-[#A1B0C4]">
                  <span>Última actualización: </span>
                  <span className="font-mono tabular-nums text-[#F1F5F9]">{baseDateLabel}</span>
                  {catalog && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="tabular-nums text-[#8292A8]">
                        {catalog.tickers.length} tickers disponibles
                      </span>
                    </>
                  )}
                  {usingCachedCopy && <span className="text-amber-400"> · Copia local</span>}
                  {refreshNotice && <span className="text-[#34D399]"> · {refreshNotice}</span>}
                </p>
                <p className="text-xs text-[#8292A8]">
                  Fuente: 97jota/renta-fija en GitHub · Tu cartera se guarda localmente en este
                  dispositivo.
                </p>
              </div>

              <button
                type="button"
                onClick={() => void loadCatalog(true)}
                disabled={isInitialLoading || isRefreshing}
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#253042] bg-[#0B0E14] hover:bg-[#171E2B] hover:border-[#334155] active:scale-[0.99] text-sm font-medium text-[#E2E8F0] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]/50"
              >
                <RefreshCw
                  aria-hidden="true"
                  className={`h-4 w-4 text-[#A1B0C4] ${isRefreshing ? 'animate-spin text-[#34D399]' : ''}`}
                />
                <span>{isRefreshing ? 'Actualizando...' : 'Actualizar base de datos'}</span>
              </button>
            </section>
          </div>
        )}
      </main>

      <DateDetailModal
        group={isNextPaymentModalOpen ? nextPaymentDateGroup : null}
        onClose={() => setIsNextPaymentModalOpen(false)}
      />

      {/* Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Navegación principal"
        className="fixed bottom-0 left-0 right-0 z-30 bg-[#0E131B]/95 backdrop-blur-md border-t border-[#1F2735] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="max-w-lg mx-auto grid grid-cols-3 h-16">
          {navItems.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleTabChange(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-1 px-2 text-[11px] whitespace-nowrap cursor-pointer transition-colors focus:outline-none focus-visible:text-[#34D399] ${
                  isActive
                    ? 'text-[#34D399] font-semibold'
                    : 'text-[#8292A8] hover:text-[#CBD5E1] font-medium'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-0.5 rounded-full bg-[#10B981]"
                  />
                )}
                <Icon
                  aria-hidden="true"
                  className={`h-5 w-5 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`}
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
