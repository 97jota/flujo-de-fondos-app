import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CalendarDays,
  RefreshCw,
  Settings,
  Wallet,
  WifiOff,
} from 'lucide-react';
import type { CalendarCurrencyFilter } from './components/CalendarFiltersModal';
import { CashFlowCalendar } from './components/CashFlowCalendar';
import { CashFlowProjectionCard } from './components/CashFlowProjectionCard';
import { DateDetailModal, type CurrencyBreakdown, type DateGroup } from './components/DateDetailModal';
import { PortfolioPanel } from './components/PortfolioPanel';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsPanel } from './components/SettingsPanel';
import { SummaryStrip } from './components/SummaryStrip';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePaymentNotifications } from './hooks/usePaymentNotifications';
import { usePortfolio } from './hooks/usePortfolio';
import { useTheme } from './hooks/useTheme';
import { fetchBondsCatalog, readCachedCatalog } from './services/bondsApi';
import type { BondsCatalog } from './types';
import {
  computeCashFlows,
  computeSummary,
  formatDateAR,
  formatSyncTimestamp,
  getSortedCurrencies,
} from './utils/cashflow';

type AppTab = 'summary' | 'portfolio' | 'calendar' | 'settings';
type LoadCatalogMode = 'initial' | 'manual' | 'silent';

const AUTO_REFRESH_COOLDOWN_MS = 5 * 60 * 1000;

export default function App() {
  const { positions, addOrUpdatePosition, removePosition } = usePortfolio();
  const { theme, setTheme } = useTheme();
  const isOnline = useOnlineStatus();

  const [catalog, setCatalog] = useState<BondsCatalog | null>(null);
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [usingCachedCopy, setUsingCachedCopy] = useState<boolean>(false);
  const [refreshNotice, setRefreshNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('portfolio');
  const [selectedTickers, setSelectedTickers] = useState<string[]>([]);
  const [selectedCurrency, setSelectedCurrency] = useState<CalendarCurrencyFilter>('ALL');
  const [isNextPaymentModalOpen, setIsNextPaymentModalOpen] = useState<boolean>(false);

  const lastSuccessfulFetchRef = useRef<number>(0);
  const isFetchingRef = useRef<boolean>(false);

  const loadCatalog = useCallback(async (mode: LoadCatalogMode) => {
    const isManual = mode === 'manual';
    const isSilent = mode === 'silent';

    if (isSilent && isFetchingRef.current) return;
    isFetchingRef.current = true;

    if (isManual) {
      setIsRefreshing(true);
      setRefreshNotice(null);
      setErrorMessage(null);
    } else if (!isSilent) {
      setIsInitialLoading(true);
      setErrorMessage(null);
    }

    try {
      const fresh = await fetchBondsCatalog(isManual || isSilent);
      lastSuccessfulFetchRef.current = Date.now();
      setCatalog(fresh);
      setUsingCachedCopy(false);
      if (isSilent) {
        setErrorMessage(null);
      } else if (isManual) {
        const time = formatSyncTimestamp(fresh.fetchedAt);
        setRefreshNotice(time ? `Actualizada ${time}` : 'Base actualizada');
      }
    } catch (err) {
      if (isSilent) {
        // Keep currently loaded data untouched on background refresh failure.
        return;
      }

      const detail =
        err instanceof Error ? err.message : 'Error de conexión al consultar los flujos.';
      if (!isManual) {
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
      isFetchingRef.current = false;
      if (!isSilent) {
        setIsInitialLoading(false);
        setIsRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadCatalog('initial');
  }, [loadCatalog]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (isFetchingRef.current) return;

      const elapsed = Date.now() - lastSuccessfulFetchRef.current;
      if (lastSuccessfulFetchRef.current > 0 && elapsed < AUTO_REFRESH_COOLDOWN_MS) return;

      void loadCatalog('silent');
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [loadCatalog]);

  useEffect(() => {
    if (!refreshNotice) return;
    const timer = window.setTimeout(() => setRefreshNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [refreshNotice]);

  const cashFlows = useMemo(() => computeCashFlows(positions, catalog), [positions, catalog]);
  const summary = useMemo(() => computeSummary(cashFlows), [cashFlows]);
  const {
    daysBefore: notificationDays,
    permission: notificationPermission,
    feedback: notificationFeedback,
    selectDaysBefore: handleChangeNotificationDays,
    sendTestNotification: handleTestNotification,
  } = usePaymentNotifications(summary.nextPaymentDate);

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
    setSelectedTickers((prev) => {
      if (prev.length === 0) return prev;
      const next = prev.filter((ticker) => availableTickers.includes(ticker));
      return next.length === prev.length ? prev : next;
    });
  }, [availableTickers]);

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
    { id: 'summary', label: 'Resumen', Icon: BarChart3 },
    { id: 'portfolio', label: 'Mi Cartera', Icon: Wallet },
    { id: 'calendar', label: 'Calendario', Icon: CalendarDays },
    { id: 'settings', label: 'Configuración', Icon: Settings },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      {/* Compact non-sticky top bar so only the bottom nav consumes fixed vertical space */}
      <header className="h-14 border-b border-line bg-canvas">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <h1 className="font-display text-base sm:text-lg font-bold tracking-tight text-ink whitespace-nowrap shrink-0">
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
            className="mb-4 rounded-xl border border-warning-border bg-warning-bg px-4 py-2.5 flex items-center gap-2.5 text-xs sm:text-sm text-warning-strong"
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
                ? 'border-warning-border bg-warning-bg text-warning-strong'
                : 'border-danger-border bg-danger-bg text-danger-strong'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadCatalog('manual')}
              className="min-h-[36px] px-3 rounded-lg border border-current/30 font-medium text-xs hover:opacity-80 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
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
              selectedTickers={selectedTickers}
              onChangeSelectedTickers={setSelectedTickers}
              selectedCurrency={selectedCurrency}
              onChangeSelectedCurrency={setSelectedCurrency}
              onGoToPortfolio={() => handleTabChange('portfolio')}
            />
          </section>
        )}

        {activeTab === 'summary' && (
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-ink">Resumen</h2>

            <SummaryStrip
              summary={summary}
              hasPortfolio={positions.length > 0}
              isLoading={isInitialLoading}
              primaryCurrency={primaryCurrency}
              onOpenNextPayment={
                nextPaymentDateGroup ? () => setIsNextPaymentModalOpen(true) : undefined
              }
            />

            <CashFlowProjectionCard rows={cashFlows} isLoading={isInitialLoading} />

            {/* Database status & manual refresh */}
            <section
              aria-label="Base de datos de flujos"
              className="rounded-2xl bg-surface border border-line p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <h3 className="text-sm font-semibold text-ink">Base de datos</h3>
                <p className="text-xs sm:text-[13px] text-ink-secondary">
                  <span>Última actualización: </span>
                  <span className="font-mono tabular-nums text-ink">{baseDateLabel}</span>
                  {catalog && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="tabular-nums text-ink-muted">
                        {catalog.tickers.length} tickers disponibles
                      </span>
                    </>
                  )}
                  {usingCachedCopy && <span className="text-warning"> · Copia local</span>}
                  {refreshNotice && <span className="text-accent-text"> · {refreshNotice}</span>}
                </p>
                <p className="text-xs text-ink-muted">
                  Fuente: 97jota/renta-fija en GitHub · Tu cartera se guarda localmente en este
                  dispositivo.
                </p>
              </div>

              <button
                type="button"
                onClick={() => void loadCatalog('manual')}
                disabled={isInitialLoading || isRefreshing}
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-line-input bg-canvas hover:bg-surface-hover hover:border-line-hover active:scale-[0.99] text-sm font-medium text-ink-button transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
              >
                <RefreshCw
                  aria-hidden="true"
                  className={`h-4 w-4 text-ink-secondary ${isRefreshing ? 'animate-spin text-accent-text' : ''}`}
                />
                <span>{isRefreshing ? 'Actualizando...' : 'Actualizar base de datos'}</span>
              </button>
            </section>
          </div>
        )}

        {activeTab === 'settings' && (
          <SettingsPanel
            theme={theme}
            onChangeTheme={setTheme}
            notificationDays={notificationDays}
            notificationPermission={notificationPermission}
            notificationFeedback={notificationFeedback}
            onChangeNotificationDays={(days) => void handleChangeNotificationDays(days)}
            onTestNotification={() => void handleTestNotification()}
          />
        )}
      </main>

      <DateDetailModal
        group={isNextPaymentModalOpen ? nextPaymentDateGroup : null}
        onClose={() => setIsNextPaymentModalOpen(false)}
      />

      {/* Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Navegación principal"
        className="fixed bottom-0 left-0 right-0 z-30 bg-[var(--theme-nav-bg)] backdrop-blur-md border-t border-line pb-[env(safe-area-inset-bottom)]"
      >
        <div className="max-w-lg mx-auto grid grid-cols-4 h-16">
          {navItems.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleTabChange(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-1 px-1 text-[11px] whitespace-nowrap cursor-pointer transition-colors focus:outline-none focus-visible:text-accent-text ${
                  isActive
                    ? 'text-accent-text font-semibold'
                    : 'text-ink-muted hover:text-ink-bright font-medium'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-0.5 rounded-full bg-accent"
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
