import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const pointerDownOnBackdropRef = useRef(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setShowIOSGuide(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showIOSGuide]);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border border-accent-border bg-accent-soft hover:bg-accent-soft-hover active:scale-[0.98] text-xs font-medium text-accent-text transition-all cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
      >
        <Download aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        <span>Instalar app</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border border-line-input bg-surface hover:bg-surface-hover text-xs font-medium text-ink-bright transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-accent-text" />
          <span>Instalar</span>
        </button>

        {showIOSGuide &&
          createPortal(
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--theme-backdrop)] backdrop-blur-sm px-4"
              onPointerDown={(event) => {
                pointerDownOnBackdropRef.current = event.target === event.currentTarget;
              }}
              onClick={(event) => {
                if (pointerDownOnBackdropRef.current && event.target === event.currentTarget) {
                  setShowIOSGuide(false);
                }
                pointerDownOnBackdropRef.current = false;
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="ios-install-title"
                className="w-full max-w-sm rounded-2xl bg-surface border border-line-strong overflow-hidden shadow-[var(--theme-shadow)]"
              >
                <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3">
                  <h2 id="ios-install-title" className="text-base font-semibold text-ink">
                    Instalar en iPhone / iPad
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    aria-label="Cerrar instrucciones"
                    className="min-h-[44px] min-w-[44px] -my-2 -mr-2 inline-flex items-center justify-center rounded-xl text-ink-muted hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="p-5 space-y-3 text-sm text-ink-secondary leading-relaxed">
                  <p>
                    1. Tocá el botón <span className="font-medium text-ink">Compartir</span>{' '}
                    en la barra de Safari.
                  </p>
                  <p>
                    2. Deslizá y elegí{' '}
                    <span className="font-medium text-ink">Agregar a inicio</span>.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    className="mt-2 w-full min-h-[44px] rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Entendido
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )}
      </>
    );
  }

  return null;
}
