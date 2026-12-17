import type { BondData, BondsCatalog, BondsDatasetRaw } from '../types';

export const BONDS_DATA_URL =
  'https://raw.githubusercontent.com/97jota/renta-fija/refs/heads/main/flujos.json';

const CACHE_KEY = 'mff_bonds_catalog_cache_v1';

function normalizeDataset(raw: unknown, fetchedAt: string): BondsCatalog {
  if (!raw || typeof raw !== 'object') {
    throw new Error('El archivo JSON no tiene un formato válido.');
  }

  const dataset = raw as Partial<BondsDatasetRaw>;
  if (!dataset.bonos || typeof dataset.bonos !== 'object') {
    throw new Error('No se encontró la clave "bonos" en la base de datos.');
  }

  const bonos: Record<string, BondData> = {};

  for (const [tickerKey, info] of Object.entries(dataset.bonos)) {
    const ticker = tickerKey.trim().toUpperCase();
    if (!ticker || !info || typeof info !== 'object') continue;

    const baseNominales =
      typeof info.base_nominales === 'number' && info.base_nominales > 0
        ? info.base_nominales
        : 100;

    const pagos = Array.isArray(info.pagos)
      ? info.pagos
          .filter(
            (p) =>
              p &&
              typeof p === 'object' &&
              typeof p.fecha === 'string' &&
              p.fecha.trim().length > 0,
          )
          .map((p) => ({
            fecha: p.fecha.trim(),
            renta: Number(p.renta) || 0,
            amortizacion: Number(p.amortizacion) || 0,
          }))
      : [];

    bonos[ticker] = {
      ticker,
      nombre: typeof info.nombre === 'string' && info.nombre.trim() ? info.nombre.trim() : ticker,
      tipo: typeof info.tipo === 'string' && info.tipo.trim() ? info.tipo.trim() : 'Renta fija',
      moneda:
        typeof info.moneda === 'string' && info.moneda.trim()
          ? info.moneda.trim().toUpperCase()
          : 'USD',
      base_nominales: baseNominales,
      pagos,
    };
  }

  const tickers = Object.keys(bonos).sort((a, b) => a.localeCompare(b));
  if (tickers.length === 0) {
    throw new Error('La base de datos no contiene bonos disponibles.');
  }

  return {
    ultimaActualizacion:
      typeof dataset.ultima_actualizacion === 'string' && dataset.ultima_actualizacion.trim()
        ? dataset.ultima_actualizacion.trim()
        : null,
    bonos,
    tickers,
    fetchedAt,
  };
}

export function readCachedCatalog(): BondsCatalog | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BondsCatalog;
    if (!parsed || typeof parsed !== 'object' || !parsed.bonos || !Array.isArray(parsed.tickers)) {
      return null;
    }
    if (parsed.tickers.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveCachedCatalog(catalog: BondsCatalog): void {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(catalog));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

export async function fetchBondsCatalog(bustCache = false): Promise<BondsCatalog> {
  const url = bustCache ? `${BONDS_DATA_URL}?t=${Date.now()}` : BONDS_DATA_URL;
  const response = await fetch(url, {
    method: 'GET',
    cache: bustCache ? 'no-store' : 'default',
  });

  if (!response.ok) {
    throw new Error(`No se pudo descargar la base de datos (error ${response.status}).`);
  }

  const json: unknown = await response.json();
  const catalog = normalizeDataset(json, new Date().toISOString());
  saveCachedCatalog(catalog);
  return catalog;
}
