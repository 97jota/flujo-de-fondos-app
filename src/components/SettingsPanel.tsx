import { AlertCircle, Bell, Check } from 'lucide-react';
import type {
  NotificationDaysOption,
  NotificationPermissionState,
} from '../hooks/usePaymentNotifications';
import type { AppTheme } from '../hooks/useTheme';

interface ThemeOption {
  id: AppTheme;
  label: string;
  canvas: string;
  surface: string;
  border: string;
  textBar: string;
}

const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'light',
    label: 'Claro',
    canvas: '#f4f6f9',
    surface: '#ffffff',
    border: '#cbd5e1',
    textBar: '#334155',
  },
  {
    id: 'dark',
    label: 'Oscuro',
    canvas: '#0b0e14',
    surface: '#121721',
    border: '#2d384c',
    textBar: '#a1b0c4',
  },
  {
    id: 'amoled',
    label: 'AMOLED',
    canvas: '#000000',
    surface: '#0a0a0a',
    border: '#262626',
    textBar: '#a3a3a3',
  },
  {
    id: 'gray',
    label: 'Gris',
    canvas: '#23272e',
    surface: '#2c313a',
    border: '#505a6b',
    textBar: '#c3ccd9',
  },
];

interface NotificationOption {
  value: NotificationDaysOption;
  label: string;
}

const NOTIFICATION_OPTIONS: NotificationOption[] = [
  { value: 0, label: 'Desactivadas' },
  { value: 7, label: '7 días antes' },
  { value: 15, label: '15 días antes' },
  { value: 30, label: '30 días antes' },
];

interface SettingsPanelProps {
  theme: AppTheme;
  onChangeTheme: (theme: AppTheme) => void;
  notificationDays: NotificationDaysOption;
  notificationPermission: NotificationPermissionState;
  notificationFeedback: { kind: 'info' | 'warning'; message: string } | null;
  onChangeNotificationDays: (days: NotificationDaysOption) => void;
  onTestNotification: () => void;
}

export function SettingsPanel({
  theme,
  onChangeTheme,
  notificationDays,
  notificationPermission,
  notificationFeedback,
  onChangeNotificationDays,
  onTestNotification,
}: SettingsPanelProps) {
  const showBlockedNotice =
    notificationDays > 0 &&
    (notificationPermission === 'denied' || notificationPermission === 'unsupported');

  return (
    <div className="space-y-4">
      <h2 className="text-base font-semibold text-ink">Configuración</h2>

      <section
        aria-labelledby="theme-settings-title"
        className="rounded-2xl bg-surface border border-line p-5"
      >
        <div className="mb-4">
          <h3 id="theme-settings-title" className="text-sm font-semibold text-ink">
            Tema visual
          </h3>
          <p className="mt-1 text-xs text-ink-muted">
            Elegí la paleta de colores de toda la aplicación.
          </p>
        </div>

        <div
          role="radiogroup"
          aria-labelledby="theme-settings-title"
          className="grid grid-cols-2 sm:grid-cols-4 gap-3"
        >
          {THEME_OPTIONS.map((option) => {
            const isActive = theme === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => onChangeTheme(option.id)}
                className={`min-h-[84px] flex flex-col justify-between gap-2.5 rounded-xl border p-3 text-left transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                  isActive
                    ? 'border-accent bg-accent-soft ring-1 ring-accent/35'
                    : 'border-line-input bg-canvas hover:border-line-hover hover:bg-surface-hover'
                }`}
              >
                {/* Mini palette swatch */}
                <span
                  aria-hidden="true"
                  className="w-full h-9 rounded-lg border p-1.5 flex flex-col justify-between"
                  style={{
                    backgroundColor: option.canvas,
                    borderColor: option.border,
                  }}
                >
                  <span className="flex items-center justify-between gap-1.5">
                    <span
                      className="h-1.5 w-7 rounded-full"
                      style={{ backgroundColor: option.textBar }}
                    />
                    <span className="h-1.5 w-3 rounded-full bg-accent" />
                  </span>
                  <span
                    className="block h-3 w-full rounded border"
                    style={{
                      backgroundColor: option.surface,
                      borderColor: option.border,
                    }}
                  />
                </span>

                <span className="flex items-center justify-between gap-2 w-full">
                  <span
                    className={`text-sm font-medium ${
                      isActive ? 'text-accent-text' : 'text-ink'
                    }`}
                  >
                    {option.label}
                  </span>
                  {isActive && (
                    <Check
                      aria-hidden="true"
                      className="h-4 w-4 text-accent-text shrink-0 stroke-[2.5]"
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section
        aria-labelledby="notifications-settings-title"
        className="rounded-2xl bg-surface border border-line p-5"
      >
        <div className="mb-4">
          <h3 id="notifications-settings-title" className="text-sm font-semibold text-ink">
            Notificaciones
          </h3>
          <p className="mt-1 text-xs text-ink-muted">
            Recibí un aviso al abrir la app cuando falte poco para tu próximo cobro.
          </p>
        </div>

        <div
          role="radiogroup"
          aria-labelledby="notifications-settings-title"
          className="grid grid-cols-2 sm:grid-cols-4 gap-3"
        >
          {NOTIFICATION_OPTIONS.map((option) => {
            const isActive = notificationDays === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => onChangeNotificationDays(option.value)}
                className={`min-h-[52px] flex items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-left transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                  isActive
                    ? 'border-accent bg-accent-soft ring-1 ring-accent/35'
                    : 'border-line-input bg-canvas hover:border-line-hover hover:bg-surface-hover'
                }`}
              >
                <span
                  className={`text-sm font-medium ${
                    isActive ? 'text-accent-text' : 'text-ink'
                  }`}
                >
                  {option.label}
                </span>
                {isActive && (
                  <Check
                    aria-hidden="true"
                    className="h-4 w-4 text-accent-text shrink-0 stroke-[2.5]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {showBlockedNotice && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-warning-border bg-warning-bg px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-warning-strong leading-relaxed"
          >
            <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {notificationPermission === 'unsupported'
                ? 'Este navegador no soporta notificaciones y no se podrán enviar avisos.'
                : 'El permiso está bloqueado en tu navegador y no se podrán enviar notificaciones. Podés habilitarlo desde la configuración del sitio.'}
            </span>
          </div>
        )}

        {notificationDays > 0 && (
          <div className="mt-4 space-y-2">
            <button
              type="button"
              onClick={onTestNotification}
              className="min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl border border-line-input bg-canvas hover:bg-surface-hover hover:border-line-hover px-3.5 py-2 text-xs font-medium text-ink-button transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <Bell aria-hidden="true" className="h-3.5 w-3.5 text-ink-secondary shrink-0" />
              <span>Probar notificación</span>
            </button>

            {notificationFeedback && (
              <p
                role={notificationFeedback.kind === 'warning' ? 'alert' : 'status'}
                className={`text-xs leading-relaxed break-words ${
                  notificationFeedback.kind === 'warning' ? 'text-warning-strong' : 'text-accent-text'
                }`}
              >
                {notificationFeedback.message}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
