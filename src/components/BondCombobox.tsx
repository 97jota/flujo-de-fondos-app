import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import type { BondData } from '../types';

interface BondComboboxProps {
  id: string;
  bonds: BondData[];
  value: string;
  onChange: (ticker: string) => void;
  disabled?: boolean;
  isLoading?: boolean;
  onOpenChange?: (open: boolean) => void;
  onRequestNewTicker?: (initialQuery: string) => void;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function BondCombobox({
  id,
  bonds,
  value,
  onChange,
  disabled = false,
  isLoading = false,
  onOpenChange,
  onRequestNewTicker,
}: BondComboboxProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const pointerDownOnBackdropRef = useRef(false);

  const [isOpen, setIsOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const selectedBond = useMemo(
    () => bonds.find((bond) => bond.ticker === value) ?? null,
    [bonds, value],
  );

  const indexedBonds = useMemo(
    () =>
      bonds.map((bond) => ({
        bond,
        tickerNorm: normalizeText(bond.ticker),
        nombreNorm: normalizeText(bond.nombre),
      })),
    [bonds],
  );

  const filteredBonds = useMemo(() => {
    const normalizedQuery = normalizeText(query);
    if (!normalizedQuery) return bonds;

    const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
    const matches = indexedBonds.filter(({ tickerNorm, nombreNorm }) => {
      const combined = `${tickerNorm} ${nombreNorm}`;
      return tokens.every((token) => combined.includes(token));
    });

    // Prioritize exact and prefix ticker matches over substring matches in the name.
    matches.sort((a, b) => {
      const rank = (item: { tickerNorm: string; nombreNorm: string }) => {
        if (item.tickerNorm === normalizedQuery) return 0;
        if (item.tickerNorm.startsWith(normalizedQuery)) return 1;
        if (item.tickerNorm.includes(normalizedQuery)) return 2;
        if (item.nombreNorm.startsWith(normalizedQuery)) return 3;
        return 4;
      };
      const diff = rank(a) - rank(b);
      if (diff !== 0) return diff;
      return a.bond.ticker.localeCompare(b.bond.ticker);
    });

    return matches.map((m) => m.bond);
  }, [bonds, indexedBonds, query]);

  const openMenu = () => {
    if (disabled || bonds.length === 0) return;
    const mobileMatch = window.matchMedia('(max-width: 639px)').matches;
    const selectedIdx = bonds.findIndex((b) => b.ticker === value);

    flushSync(() => {
      setIsMobile(mobileMatch);
      setQuery('');
      setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
      setIsOpen(true);
    });
    onOpenChange?.(true);
    inputRef.current?.focus({ preventScroll: true });
  };

  const closeMenu = (restoreFocus = false) => {
    setIsOpen(false);
    setQuery('');
    onOpenChange?.(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        triggerRef.current?.focus({ preventScroll: true });
      });
    }
  };

  const handleSelect = (ticker: string) => {
    onChange(ticker);
    closeMenu(false);
  };

  // Keep breakpoint state synced if viewport crosses sm while open.
  useEffect(() => {
    if (!isOpen) return;
    const mq = window.matchMedia('(max-width: 639px)');
    const handleChange = (event: MediaQueryListEvent) => {
      setIsMobile(event.matches);
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, [isOpen]);

  // Focus input if panel opens via keyboard or mode switches.
  useEffect(() => {
    if (!isOpen) return;
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen, isMobile]);

  // Lock body scroll on mobile modal.
  useEffect(() => {
    if (!isOpen || !isMobile) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, isMobile]);

  // Close on Escape and outside click/tap (desktop).
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu(true);
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (isMobile) return;
      const target = event.target as Node | null;
      if (!target) return;
      if (containerRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest(`label[for="${id}"]`)) return;
      closeMenu(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isOpen, isMobile, id]);

  // Keep highlighted option visible when navigating with keyboard.
  useEffect(() => {
    if (!isOpen || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-option-index="${highlightedIndex}"]`,
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [highlightedIndex, isOpen]);

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery);
    setHighlightedIndex(0);
  };

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || bonds.length === 0) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) openMenu();
    }
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (filteredBonds.length === 0) return;
      setHighlightedIndex((prev) => (prev + 1) % filteredBonds.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (filteredBonds.length === 0) return;
      setHighlightedIndex((prev) => (prev - 1 + filteredBonds.length) % filteredBonds.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const target = filteredBonds[highlightedIndex];
      if (target) handleSelect(target.ticker);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeMenu(true);
    }
  };

  const isEmptyDisabled = disabled || bonds.length === 0;
  const activeDescendantId =
    isOpen && filteredBonds[highlightedIndex]
      ? `${listboxId}-option-${filteredBonds[highlightedIndex].ticker}`
      : undefined;

  const panelBody = (
    <>
      <div className="p-2.5 border-b border-[#1F2735] flex items-center gap-2 shrink-0">
        <div className="relative flex-1 min-w-0">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8292A8]"
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Buscar por ticker o nombre..."
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Buscar por ticker o nombre"
            aria-controls={listboxId}
            aria-activedescendant={activeDescendantId}
            className="w-full min-h-[42px] rounded-lg bg-[#0B0E14] border border-[#253042] pl-9 pr-9 py-2 text-sm text-[#F1F5F9] placeholder:text-[#64748B] focus:outline-none focus-visible:border-[#10B981] focus-visible:ring-2 focus-visible:ring-[#10B981]/25 transition-colors"
          />
          {query.length > 0 && (
            <button
              type="button"
              onClick={() => {
                handleQueryChange('');
                inputRef.current?.focus({ preventScroll: true });
              }}
              aria-label="Limpiar búsqueda"
              className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 inline-flex items-center justify-center rounded-md text-[#8292A8] hover:text-[#F1F5F9] hover:bg-[#171E2B] transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {isMobile && (
          <button
            type="button"
            onClick={() => closeMenu(true)}
            aria-label="Cerrar selector"
            className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-lg border border-[#253042] text-[#A1B0C4] hover:text-[#F1F5F9] hover:bg-[#171E2B] transition-colors cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {filteredBonds.length === 0 ? (
        <div className="px-4 py-8 text-center">
          <p className="text-sm text-[#A1B0C4]">No se encontraron activos para esa búsqueda</p>
          <button
            type="button"
            onClick={() => {
              handleQueryChange('');
              inputRef.current?.focus({ preventScroll: true });
            }}
            className="mt-3 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium text-[#34D399] hover:bg-[#10B981]/10 transition-colors cursor-pointer"
          >
            Limpiar búsqueda
          </button>
        </div>
      ) : (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label="Lista de activos"
          className={`overflow-y-auto overscroll-contain divide-y divide-[#1F2735] ${
            isMobile ? 'flex-1 min-h-0' : 'max-h-72'
          }`}
        >
          {filteredBonds.map((bond, index) => {
            const isSelected = bond.ticker === value;
            const isHighlighted = index === highlightedIndex;

            return (
              <li
                key={bond.ticker}
                id={`${listboxId}-option-${bond.ticker}`}
                role="option"
                aria-selected={isSelected}
                data-option-index={index}
                onMouseEnter={() => setHighlightedIndex(index)}
                onMouseDown={(e) => {
                  // Prevent input blur before click registers.
                  e.preventDefault();
                }}
                onClick={() => handleSelect(bond.ticker)}
                className={`px-3.5 py-3 min-h-[56px] flex items-start justify-between gap-3 cursor-pointer transition-colors duration-100 ${
                  isSelected
                    ? 'bg-[#10B981]/10'
                    : isHighlighted
                      ? 'bg-[#171E2B]'
                      : 'hover:bg-[#171E2B]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                    <span
                      className={`font-mono text-sm font-semibold ${
                        isSelected ? 'text-[#34D399]' : 'text-[#F1F5F9]'
                      }`}
                    >
                      {bond.ticker}
                    </span>
                    <span aria-hidden="true" className="text-xs text-[#64748B]">
                      ·
                    </span>
                    <span className="font-mono text-xs font-medium text-[#CBD5E1]">
                      {bond.moneda}
                    </span>
                    <span aria-hidden="true" className="text-xs text-[#64748B]">
                      ·
                    </span>
                    <span className="text-xs text-[#8292A8]">{bond.tipo}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#A1B0C4] leading-snug">{bond.nombre}</p>
                </div>

                {isSelected && (
                  <Check
                    aria-hidden="true"
                    className="h-4 w-4 text-[#34D399] shrink-0 mt-0.5 stroke-[2.5]"
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}

      {onRequestNewTicker && (
        <div className="border-t border-[#1F2735] bg-[#0E131B] shrink-0">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
            }}
            onClick={() => {
              const currentQuery = query.trim().toUpperCase();
              closeMenu(false);
              onRequestNewTicker(currentQuery);
            }}
            className="w-full min-h-[44px] px-3.5 py-2.5 text-center text-xs text-[#8292A8] hover:bg-[#171E2B] hover:text-[#CBD5E1] transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#10B981]/60"
          >
            ¿No encontrás tu ticker?{' '}
            <span className="font-medium text-[#34D399]">Pedime que lo agregue</span>
          </button>
        </div>
      )}
    </>
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        disabled={isEmptyDisabled}
        onClick={() => {
          if (isOpen) {
            closeMenu(false);
          } else {
            openMenu();
          }
        }}
        onKeyDown={handleTriggerKeyDown}
        className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-xl bg-[#0B0E14] border pl-3.5 pr-3 py-2.5 text-left text-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:border-[#10B981] focus-visible:ring-2 focus-visible:ring-[#10B981]/25 ${
          isOpen
            ? 'border-[#10B981] ring-2 ring-[#10B981]/20'
            : 'border-[#253042] hover:border-[#334155]'
        }`}
      >
        <span className="truncate min-w-0">
          {selectedBond ? (
            <>
              <span className="font-mono font-semibold text-[#F1F5F9]">{selectedBond.ticker}</span>
              <span className="text-[#8292A8]"> ({selectedBond.moneda})</span>
              <span className="text-[#A1B0C4]"> — {selectedBond.nombre}</span>
            </>
          ) : (
            <span className="text-[#8292A8]">
              {isLoading ? 'Cargando tickers...' : 'Sin tickers disponibles'}
            </span>
          )}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 text-[#8292A8] shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-[#34D399]' : ''
          }`}
        />
      </button>

      {/* Desktop anchored dropdown */}
      {isOpen && !isMobile && (
        <div className="absolute left-0 right-0 top-full mt-2 z-50 flex flex-col rounded-xl bg-[#121721] border border-[#2D384C] overflow-hidden shadow-2xl shadow-black/50">
          {panelBody}
        </div>
      )}

      {/* Mobile top-anchored modal dialog (stays comfortably above virtual keyboard) */}
      {isOpen &&
        isMobile &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 backdrop-blur-sm px-3 pt-[max(1rem,env(safe-area-inset-top))] pb-4"
            onPointerDown={(event) => {
              pointerDownOnBackdropRef.current = event.target === event.currentTarget;
            }}
            onClick={(event) => {
              if (pointerDownOnBackdropRef.current && event.target === event.currentTarget) {
                closeMenu(true);
              }
              pointerDownOnBackdropRef.current = false;
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Seleccionar bono u obligación negociable"
              className="w-full max-w-md max-h-[72dvh] flex flex-col rounded-2xl bg-[#121721] border border-[#2D384C] overflow-hidden shadow-2xl shadow-black/60"
            >
              {panelBody}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
