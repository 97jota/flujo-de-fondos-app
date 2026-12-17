import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

const WHATSAPP_NUMBER = '5492996736966';

interface RequestTickerModalProps {
  isOpen: boolean;
  initialTicker?: string;
  onClose: () => void;
}

export function buildWhatsappTickerUrl(ticker: string): string {
  const message = `Hola Juan! No encontré el ticker ${ticker} en la app de Renta Fija, ¿lo podrías agregar?`;
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export function RequestTickerModal({
  isOpen,
  initialTicker = '',
  onClose,
}: RequestTickerModalProps) {
  const pointerDownOnBackdropRef = useRef(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sendLinkRef = useRef<HTMLAnchorElement | null>(null);

  const [tickerInput, setTickerInput] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTickerInput(initialTicker.trim().toUpperCase());
    setError(null);
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
      inputRef.current?.select();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen, initialTicker]);

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setTickerInput('');
        setError(null);
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const cleanedTicker = tickerInput.trim().toUpperCase();
  const whatsappUrl = cleanedTicker ? buildWhatsappTickerUrl(cleanedTicker) : '#';

  function handleCancel() {
    setTickerInput('');
    setError(null);
    onClose();
  }

  function handleSendClick(event: MouseEvent<HTMLAnchorElement>) {
    if (!cleanedTicker) {
      event.preventDefault();
      setError('Ingresá el ticker que querés solicitar.');
      inputRef.current?.focus();
      return;
    }

    // Clear and close right after the browser initiates the new-tab navigation.
    window.setTimeout(() => {
      setTickerInput('');
      setError(null);
      onClose();
    }, 0);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!cleanedTicker) {
      setError('Ingresá el ticker que querés solicitar.');
      inputRef.current?.focus();
      return;
    }
    sendLinkRef.current?.click();
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-start sm:items-center justify-center bg-black/75 backdrop-blur-sm px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-6 overflow-y-auto"
      onPointerDown={(event) => {
        pointerDownOnBackdropRef.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (pointerDownOnBackdropRef.current && event.target === event.currentTarget) {
          handleCancel();
        }
        pointerDownOnBackdropRef.current = false;
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="request-ticker-modal-title"
        className="w-full max-w-sm rounded-2xl bg-[#121721] border border-[#2D384C] overflow-hidden shadow-2xl shadow-black/60"
      >
        <div className="px-5 py-4 border-b border-[#1F2735] flex items-center justify-between gap-3">
          <h2 id="request-ticker-modal-title" className="text-base font-semibold text-[#F1F5F9]">
            Solicitar nuevo ticker
          </h2>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Cerrar ventana"
            className="min-h-[44px] min-w-[44px] -my-2 -mr-2 inline-flex items-center justify-center rounded-xl text-[#8292A8] hover:text-[#F1F5F9] hover:bg-[#171E2B] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4" noValidate>
          <div>
            <label
              htmlFor="request-ticker-input"
              className="block text-[13px] font-medium text-[#A1B0C4] mb-1.5"
            >
              Ticker exacto
            </label>
            <input
              ref={inputRef}
              id="request-ticker-input"
              type="text"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={tickerInput}
              onChange={(e) => {
                setTickerInput(e.target.value.toUpperCase());
                if (error) setError(null);
              }}
              placeholder="Ej: AL30, YMCHO, S29E7..."
              className="w-full min-h-[44px] rounded-xl bg-[#0B0E14] border border-[#253042] px-3.5 py-2.5 font-mono text-sm text-[#F1F5F9] placeholder:font-sans placeholder:text-[#64748B] focus:outline-none focus-visible:border-[#10B981] focus-visible:ring-2 focus-visible:ring-[#10B981]/25 transition-colors"
            />
            {error ? (
              <p role="alert" className="mt-1.5 text-xs text-rose-400">
                {error}
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-[#8292A8]">
                Se abrirá WhatsApp con el mensaje listo para enviar.
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleCancel}
              className="flex-1 sm:flex-none min-h-[44px] px-4 py-2 rounded-xl border border-[#253042] bg-[#0B0E14] hover:bg-[#171E2B] text-sm font-medium text-[#CBD5E1] hover:text-[#F1F5F9] transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <a
              ref={sendLinkRef}
              href={whatsappUrl}
              target={cleanedTicker ? '_blank' : undefined}
              rel={cleanedTicker ? 'noopener noreferrer' : undefined}
              onClick={handleSendClick}
              className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center px-5 py-2 rounded-xl bg-[#10B981] hover:bg-[#16CC8F] active:scale-[0.99] text-sm font-semibold text-[#041D14] transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] focus-visible:ring-offset-2 focus-visible:ring-offset-[#121721]"
            >
              Enviar
            </a>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
