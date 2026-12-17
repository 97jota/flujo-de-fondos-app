import { useCallback, useEffect, useState } from 'react';
import type { PortfolioPosition } from '../types';

const PORTFOLIO_STORAGE_KEY = 'mff_portfolio_v1';

function readInitialPortfolio(): PortfolioPosition[] {
  try {
    const raw = window.localStorage.getItem(PORTFOLIO_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const byTicker = new Map<string, number>();
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const record = item as { ticker?: unknown; nominales?: unknown };
      const ticker =
        typeof record.ticker === 'string' ? record.ticker.trim().toUpperCase() : '';
      const nominales = Number(record.nominales);
      if (!ticker || !Number.isFinite(nominales) || nominales <= 0) continue;
      byTicker.set(ticker, (byTicker.get(ticker) ?? 0) + nominales);
    }

    return Array.from(byTicker.entries())
      .map(([ticker, nominales]) => ({ ticker, nominales }))
      .sort((a, b) => a.ticker.localeCompare(b.ticker));
  } catch {
    return [];
  }
}

export function usePortfolio() {
  const [positions, setPositions] = useState<PortfolioPosition[]>(readInitialPortfolio);

  useEffect(() => {
    try {
      window.localStorage.setItem(PORTFOLIO_STORAGE_KEY, JSON.stringify(positions));
    } catch {
      // Ignore storage quota or private-mode errors.
    }
  }, [positions]);

  const addOrUpdatePosition = useCallback(
    (ticker: string, nominales: number, mode: 'add' | 'replace' = 'add') => {
      const cleanTicker = ticker.trim().toUpperCase();
      if (!cleanTicker || !Number.isFinite(nominales) || nominales <= 0) return;

      setPositions((prev) => {
        const existingIndex = prev.findIndex((p) => p.ticker === cleanTicker);
        if (existingIndex === -1) {
          return [...prev, { ticker: cleanTicker, nominales }].sort((a, b) =>
            a.ticker.localeCompare(b.ticker),
          );
        }

        const next = [...prev];
        const current = next[existingIndex];
        const updatedNominales =
          mode === 'add' ? current.nominales + nominales : nominales;
        next[existingIndex] = {
          ticker: cleanTicker,
          nominales: Math.round(updatedNominales * 1e8) / 1e8,
        };
        return next;
      });
    },
    [],
  );

  const removePosition = useCallback((ticker: string) => {
    const cleanTicker = ticker.trim().toUpperCase();
    setPositions((prev) => prev.filter((p) => p.ticker !== cleanTicker));
  }, []);

  return {
    positions,
    addOrUpdatePosition,
    removePosition,
  };
}
