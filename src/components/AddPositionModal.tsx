import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Plus, X } from 'lucide-react';
import type { BondsCatalog, PortfolioPosition } from '../types';
import { formatNominales, parseNumericInput } from '../utils/cashflow';
import { BondCombobox } from './BondCombobox';
import { RequestTickerModal } from './RequestTickerModal';

interface AddPositionModalProps {
  isOpen: boolean;
  catalog: BondsCatalog | null;
  positions: PortfolioPosition[];
  isLoading: boolean;
  onClose: () => void;
  onAddOrUpdate: (ticker: string, nominales: number, mode: 'add' | 'replace') => void;
  onSuccess: (message: string) => void;
}

export function AddPositionModal({
  isOpen,
  catalog,
  positions,
  isLoading,
  onClose,
  onAddOrUpdate,
  onSuccess,
}: AddPositionModalProps) {
  const pointerDownOnBackdropRef = useRef(false);
  const tickers = useMemo(() => catalog?.tickers ?? [], [catalog]);

  const bondsList = useMemo(
    () => (catalog ? tickers.map((ticker) => catalog.bonos[ticker]).filter(Boolean) : []),
    [catalog, tickers],
  );

  const [selectedTicker, setSelectedTicker] = useState<string>('');
  const [amountInput, setAmountInput] = useState<string>('');
  const [duplicateMode, setDuplicateMode] = useState<'add' | 'replace'>('add');
  const [formError, setFormError] = useState<string | null>(null);
  const [isComboboxOpen, setIsComboboxOpen] = useState<boolean>(false);
  const [isRequestModalOpen, setIsRequestModalOpen] = useState<boolean>(false);
  const [requestedTickerSeed, setRequestedTickerSeed] = useState<string>('');

  // Reset form fields whenever the modal opens.
  useEffect(() => {
    if (!isOpen) return;
    setAmountInput('');
    setDuplicateMode('add');
    setFormError(null);
    setIsComboboxOpen(false);
    setIsRequestModalOpen(false);
    setRequestedTickerSeed('');
    setSelectedTicker((prev) => (prev && tickers.includes(prev) ? prev : (tickers[0] ?? '')));
  }, [isOpen, tickers]);

  // Lock background scroll while modal is open.
  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  // Close on Escape only when nested dropdown and request modal are closed.
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isComboboxOpen && !isRequestModalOpen) {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isComboboxOpen, isRequestModalOpen, onClose]);

  if (!isOpen) return null;

  const selectedBond = selectedTicker && catalog ? catalog.bonos[selectedTicker] : null;
  const existingPosition = positions.find((p) => p.ticker === selectedTicker) ?? null;

  const parsedPreview = parseNumericInput(amountInput);
  const hasValidPreview = Number.isFinite(parsedPreview) && parsedPreview > 0;

  function handleTickerChange(nextTicker: string) {
    setSelectedTicker(nextTicker);
    setDuplicateMode('add');
    setFormError(null);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    if (!selectedTicker || !selectedBond) {
      setFormError('Seleccioná un bono o ticker de la lista.');
      return;
    }

    const parsed = parseNumericInput(amountInput);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setFormError('Ingresá una cantidad de nominales mayor a 0.');
      return;
    }

    const mode = existingPosition ? duplicateMode : 'add';
    onAddOrUpdate(selectedTicker, parsed, mode);

    if (!existingPosition) {
      onSuccess(`Agregaste ${formatNominales(parsed)} nom. de ${selectedTicker}.`);
    } else if (mode === 'add') {
      const nextTotal = existingPosition.nominales + parsed;
      onSuccess(
        `Sumaste ${formatNominales(parsed)} a ${selectedTicker} (total: ${formatNominales(nextTotal)} nom.).`,
      );
    } else {
      onSuccess(`Actualizaste ${selectedTicker} a ${formatNominales(parsed)} nom.`);
    }

    onClose();
  }

  let submitLabel = 'Agregar a mi cartera';
  if (existingPosition) {
    if (duplicateMode === 'add') {
      submitLabel = hasValidPreview
        ? `Sumar +${formatNominales(parsedPreview)} ${selectedTicker}`
        : `Sumar nominales a ${selectedTicker}`;
    } else {
      submitLabel = `Guardar nueva cantidad de ${selectedTicker}`;
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-40 flex items-start sm:items-center justify-center bg-black/75 backdrop-blur-sm px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-6 overflow-y-auto"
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
        aria-labelledby="add-position-modal-title"
        className="w-full max-w-md rounded-2xl bg-[#121721] border border-[#2D384C] shadow-2xl shadow-black/60"
      >
        <div className="px-5 py-4 border-b border-[#1F2735] flex items-center justify-between gap-3">
          <h2 id="add-position-modal-title" className="text-base font-semibold text-[#F1F5F9]">
            Agregar / Sumar
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="min-h-[44px] min-w-[44px] -my-2 -mr-2 inline-flex items-center justify-center rounded-xl text-[#8292A8] hover:text-[#F1F5F9] hover:bg-[#171E2B] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4" noValidate>
          {/* Ticker searchable combobox */}
          <div>
            <label
              htmlFor="bond-ticker-select"
              className="block text-[13px] font-medium text-[#A1B0C4] mb-1.5"
            >
              Bono u obligación negociable
            </label>
            <BondCombobox
              id="bond-ticker-select"
              bonds={bondsList}
              value={selectedTicker}
              onChange={handleTickerChange}
              disabled={isLoading || tickers.length === 0}
              isLoading={isLoading}
              onOpenChange={setIsComboboxOpen}
              onRequestNewTicker={(initialQuery) => {
                setRequestedTickerSeed(initialQuery);
                setIsRequestModalOpen(true);
              }}
            />

            {selectedBond && (
              <p className="mt-1.5 text-xs text-[#8292A8] truncate">
                <span>{selectedBond.tipo}</span>
                <span aria-hidden="true"> · </span>
                <span>{selectedBond.moneda}</span>
                <span aria-hidden="true"> · </span>
                <span>Base {formatNominales(selectedBond.base_nominales)}</span>
                {existingPosition && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="text-[#34D399]">
                      Tenés {formatNominales(existingPosition.nominales)}
                    </span>
                  </>
                )}
              </p>
            )}
          </div>

          {/* Nominales input + duplicate mode toggle */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="bond-nominales-input"
                className="text-[13px] font-medium text-[#A1B0C4]"
              >
                {existingPosition && duplicateMode === 'add'
                  ? 'Nominales a sumar'
                  : 'Cantidad de nominales'}
              </label>

              {existingPosition && (
                <div
                  role="group"
                  aria-label="Modo de actualización"
                  className="inline-flex items-center rounded-lg bg-[#0B0E14] border border-[#1F2735] p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setDuplicateMode('add')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      duplicateMode === 'add'
                        ? 'bg-[#1D2636] text-[#F1F5F9]'
                        : 'text-[#8292A8] hover:text-[#CBD5E1]'
                    }`}
                  >
                    Sumar
                  </button>
                  <button
                    type="button"
                    onClick={() => setDuplicateMode('replace')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      duplicateMode === 'replace'
                        ? 'bg-[#1D2636] text-[#F1F5F9]'
                        : 'text-[#8292A8] hover:text-[#CBD5E1]'
                    }`}
                  >
                    Reemplazar
                  </button>
                </div>
              )}
            </div>

            <input
              id="bond-nominales-input"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={amountInput}
              onChange={(e) => {
                setAmountInput(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="Ej: 100"
              disabled={isLoading || tickers.length === 0}
              className="w-full min-h-[44px] rounded-xl bg-[#0B0E14] border border-[#253042] px-3.5 py-2.5 font-mono tabular-nums text-sm text-[#F1F5F9] placeholder:font-sans placeholder:text-[#64748B] focus:outline-none focus-visible:border-[#10B981] focus-visible:ring-2 focus-visible:ring-[#10B981]/25 disabled:opacity-50 transition-colors"
            />

            {formError && (
              <p role="alert" className="mt-1.5 text-xs text-rose-400">
                {formError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoading || tickers.length === 0}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#10B981] hover:bg-[#16CC8F] active:scale-[0.99] text-[#041D14] font-semibold text-sm px-4 py-2.5 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] focus-visible:ring-offset-2 focus-visible:ring-offset-[#121721]"
          >
            <Plus aria-hidden="true" className="h-4 w-4 shrink-0 stroke-[2.5]" />
            <span className="truncate">{submitLabel}</span>
          </button>
        </form>
      </div>

      <RequestTickerModal
        isOpen={isRequestModalOpen}
        initialTicker={requestedTickerSeed}
        onClose={() => {
          setIsRequestModalOpen(false);
          setRequestedTickerSeed('');
        }}
      />
    </div>,
    document.body,
  );
}
