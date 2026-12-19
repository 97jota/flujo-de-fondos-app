import { useEffect, useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { BondsCatalog, PortfolioPosition } from '../types';
import { formatNominales, parseNumericInput } from '../utils/cashflow';
import { AddPositionModal } from './AddPositionModal';
import { AssetCashFlowModal } from './AssetCashFlowModal';

interface PortfolioPanelProps {
  catalog: BondsCatalog | null;
  positions: PortfolioPosition[];
  isLoading: boolean;
  onAddOrUpdate: (ticker: string, nominales: number, mode: 'add' | 'replace') => void;
  onRemove: (ticker: string) => void;
}

export function PortfolioPanel({
  catalog,
  positions,
  isLoading,
  onAddOrUpdate,
  onRemove,
}: PortfolioPanelProps) {
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [editingTicker, setEditingTicker] = useState<string | null>(null);
  const [editInput, setEditInput] = useState<string>('');
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmDeleteTicker, setConfirmDeleteTicker] = useState<string | null>(null);
  const [selectedTickerForModal, setSelectedTickerForModal] = useState<string | null>(null);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  function startEdit(pos: PortfolioPosition) {
    setConfirmDeleteTicker(null);
    setEditingTicker(pos.ticker);
    setEditInput(String(pos.nominales));
    setEditError(null);
  }

  function cancelEdit() {
    setEditingTicker(null);
    setEditInput('');
    setEditError(null);
  }

  function saveEdit(ticker: string) {
    const parsed = parseNumericInput(editInput);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setEditError('Debe ser mayor a 0.');
      return;
    }
    onAddOrUpdate(ticker, parsed, 'replace');
    setEditingTicker(null);
    setEditInput('');
    setEditError(null);
    setFeedback(`Posición de ${ticker} actualizada a ${formatNominales(parsed)} nom.`);
  }

  function handleConfirmDelete(ticker: string) {
    onRemove(ticker);
    setConfirmDeleteTicker(null);
    if (selectedTickerForModal === ticker) setSelectedTickerForModal(null);
    setFeedback(`Eliminaste ${ticker} de tu cartera.`);
  }

  const selectedPositionForModal = selectedTickerForModal
    ? positions.find((p) => p.ticker === selectedTickerForModal) ?? null
    : null;

  const canAdd = !isLoading && (catalog?.tickers.length ?? 0) > 0;

  return (
    <div>
      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className="mb-3.5 rounded-xl border border-accent-border bg-accent-soft px-4 py-2.5 text-xs sm:text-sm text-accent-text"
        >
          {feedback}
        </div>
      )}

      <div className="rounded-2xl bg-surface border border-line overflow-hidden">
        <div className="px-5 py-4 border-b border-line flex items-baseline justify-between gap-3">
          <h2 className="text-base font-semibold text-ink">Mi Cartera</h2>
          {!isLoading && positions.length > 0 && (
            <span className="text-xs text-ink-muted tabular-nums">
              {positions.length} {positions.length === 1 ? 'activo' : 'activos'}
            </span>
          )}
        </div>

        {isLoading ? (
          <div className="divide-y divide-line" aria-busy="true">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="px-5 py-4 flex items-center justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-32 rounded bg-skeleton animate-pulse" />
                  <div className="h-3 w-52 rounded bg-skeleton-soft animate-pulse" />
                </div>
                <div className="h-4 w-20 rounded bg-skeleton animate-pulse" />
              </div>
            ))}
          </div>
        ) : positions.length === 0 ? (
          <div className="px-6 py-14 text-center max-w-sm mx-auto">
            <p className="text-base font-medium text-ink">Todavía no cargaste activos</p>
            <p className="mt-1.5 text-sm text-ink-muted leading-relaxed">
              Tocá el botón de abajo para agregar tus bonos u obligaciones negociables y calcular tu
              flujo de fondos.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-line" aria-label="Posiciones en cartera">
            {positions.map((pos) => {
              const bond = catalog?.bonos[pos.ticker];
              const isEditing = editingTicker === pos.ticker;
              const isConfirmingDelete = confirmDeleteTicker === pos.ticker;

              return (
                <li key={pos.ticker}>
                  {isEditing ? (
                    <div className="px-5 py-4 space-y-2 max-w-md">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-semibold text-ink">
                          Editar {pos.ticker}
                        </span>
                        <span className="text-xs text-ink-muted">Nominales totales</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          inputMode="decimal"
                          autoFocus
                          aria-label={`Nominales de ${pos.ticker}`}
                          value={editInput}
                          onChange={(e) => {
                            setEditInput(e.target.value);
                            if (editError) setEditError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              saveEdit(pos.ticker);
                            } else if (e.key === 'Escape') {
                              cancelEdit();
                            }
                          }}
                          className="flex-1 min-w-0 min-h-[44px] rounded-xl bg-canvas border border-line-strong px-3 py-2 font-mono tabular-nums text-sm text-ink focus:outline-none focus-visible:border-accent"
                        />
                        <button
                          type="button"
                          onClick={() => saveEdit(pos.ticker)}
                          aria-label={`Guardar ${pos.ticker}`}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-accent hover:bg-accent-hover text-accent-ink transition-colors cursor-pointer"
                        >
                          <Check className="h-4 w-4 stroke-[2.5]" />
                        </button>
                        <button
                          type="button"
                          onClick={cancelEdit}
                          aria-label="Cancelar edición"
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-line-input text-ink-secondary hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      {editError && <p className="text-xs text-danger">{editError}</p>}
                    </div>
                  ) : isConfirmingDelete ? (
                    <div className="px-5 py-4 flex items-center justify-between gap-3 min-h-[44px]">
                      <p className="text-sm text-ink">
                        ¿Eliminar <span className="font-mono font-semibold">{pos.ticker}</span>?
                      </p>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleConfirmDelete(pos.ticker)}
                          className="min-h-[40px] px-3 rounded-lg bg-danger-bg border border-danger-border text-danger-strong hover:bg-danger-bg-hover text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Eliminar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTicker(null)}
                          className="min-h-[40px] px-3 rounded-lg border border-line-input text-ink-secondary hover:text-ink text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      role="button"
                      tabIndex={0}
                      aria-label={`Ver flujo futuro de ${pos.ticker}`}
                      onClick={() => setSelectedTickerForModal(pos.ticker)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedTickerForModal(pos.ticker);
                        }
                      }}
                      className="px-5 py-4 flex items-center justify-between gap-3 hover:bg-surface-hover/50 active:bg-surface-hover transition-colors cursor-pointer focus:outline-none focus-visible:bg-surface-hover focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent/60"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-sm">
                          <span className="font-mono font-semibold text-ink">
                            {pos.ticker}
                          </span>
                          {bond ? (
                            <span className="text-xs text-ink-muted">
                              <span aria-hidden="true">· </span>
                              {bond.moneda}
                              <span aria-hidden="true"> · </span>
                              {bond.tipo}
                            </span>
                          ) : (
                            <span className="text-xs text-warning">
                              <span aria-hidden="true">· </span>
                              No está en la base
                            </span>
                          )}
                        </div>
                        {bond && (
                          <p className="text-xs sm:text-[13px] text-ink-secondary mt-0.5 leading-snug">
                            {bond.nombre}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                        <span className="font-mono tabular-nums text-sm sm:text-[15px] font-medium text-ink mr-1.5 sm:mr-2 whitespace-nowrap">
                          {formatNominales(pos.nominales)}{' '}
                          <span className="text-xs font-sans font-normal text-ink-muted">nom.</span>
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            startEdit(pos);
                          }}
                          onKeyDown={(e) => e.stopPropagation()}
                          aria-label={`Editar nominales de ${pos.ticker}`}
                          className="min-h-[44px] min-w-[44px] -my-1.5 inline-flex items-center justify-center rounded-xl text-ink-muted hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingTicker(null);
                            setConfirmDeleteTicker(pos.ticker);
                          }}
                          onKeyDown={(e) => e.stopPropagation()}
                          aria-label={`Eliminar ${pos.ticker}`}
                          className="min-h-[44px] min-w-[44px] -my-1.5 -mr-2 inline-flex items-center justify-center rounded-xl text-ink-muted hover:text-danger hover:bg-danger-bg transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Prominent Add / Sum CTA anchored above the bottom nav on mobile, clean at bottom on desktop */}
      <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] sm:static mt-5 z-20 flex justify-center sm:justify-end">
        <button
          type="button"
          onClick={() => setIsAddModalOpen(true)}
          disabled={!canAdd}
          className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-accent hover:bg-accent-hover active:scale-[0.99] text-accent-ink font-semibold text-sm px-6 py-3 shadow-lg shadow-slate-900/15 dark:shadow-black/30 sm:shadow-none transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
        >
          <Plus aria-hidden="true" className="h-4 w-4 shrink-0 stroke-[2.5]" />
          <span>Agregar / Sumar</span>
        </button>
      </div>

      <AddPositionModal
        isOpen={isAddModalOpen}
        catalog={catalog}
        positions={positions}
        isLoading={isLoading}
        onClose={() => setIsAddModalOpen(false)}
        onAddOrUpdate={onAddOrUpdate}
        onSuccess={(msg) => setFeedback(msg)}
      />

      <AssetCashFlowModal
        position={selectedPositionForModal}
        catalog={catalog}
        onClose={() => setSelectedTickerForModal(null)}
      />
    </div>
  );
}
