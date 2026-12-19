import { useCallback, useEffect, useState } from 'react';
import {
  diffInDays,
  formatDateAR,
  getTodayLocal,
  parseIsoDateLocal,
} from '../utils/cashflow';

export type NotificationDaysOption = 0 | 7 | 15 | 30;
export type NotificationPermissionState = NotificationPermission | 'unsupported';

export const NOTIFICATION_DAYS_STORAGE_KEY = 'mff_notifications_days_v1';
export const NOTIFICATION_LAST_SENT_STORAGE_KEY = 'mff_notifications_last_sent_v1';

const NOTIFICATION_TITLE = 'Próximo cobro - Mi Flujo de Fondos';
const VALID_OPTIONS: NotificationDaysOption[] = [0, 7, 15, 30];

export function isNotificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

function getPermissionState(): NotificationPermissionState {
  if (!isNotificationsSupported()) return 'unsupported';
  return Notification.permission;
}

function getTodayIsoLocal(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function readStoredNotificationDays(): NotificationDaysOption {
  try {
    const raw = window.localStorage.getItem(NOTIFICATION_DAYS_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number(raw);
    if (VALID_OPTIONS.includes(parsed as NotificationDaysOption)) {
      return parsed as NotificationDaysOption;
    }
  } catch {
    // Ignore storage read failures.
  }
  return 0;
}

function writeStoredNotificationDays(days: NotificationDaysOption): void {
  try {
    window.localStorage.setItem(NOTIFICATION_DAYS_STORAGE_KEY, String(days));
  } catch {
    // Ignore storage write failures.
  }
}

function readLastSentDate(): string | null {
  try {
    return window.localStorage.getItem(NOTIFICATION_LAST_SENT_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeLastSentDate(isoDate: string): void {
  try {
    window.localStorage.setItem(NOTIFICATION_LAST_SENT_STORAGE_KEY, isoDate);
  } catch {
    // Ignore storage write failures.
  }
}

function computeDaysUntilPayment(nextPaymentDate: string | null): number | null {
  if (!nextPaymentDate) return null;
  const target = parseIsoDateLocal(nextPaymentDate);
  if (!target) return null;
  return diffInDays(getTodayLocal(), target);
}

function buildPaymentNotificationBody(
  nextPaymentDate: string | null,
  daysUntil: number | null,
  isTest: boolean,
): string {
  if (nextPaymentDate && daysUntil !== null && daysUntil >= 0) {
    if (daysUntil === 0) return '¡Hoy tenés un cobro!';
    const formattedDate = formatDateAR(nextPaymentDate);
    if (daysUntil === 1) {
      return `Falta 1 día para tu próximo cobro (${formattedDate}).`;
    }
    return `Faltan ${daysUntil} días para tu próximo cobro (${formattedDate}).`;
  }

  if (isTest) {
    return 'Notificación de prueba: cuando tengas cobros próximos te vamos a avisar por acá.';
  }

  return '';
}

const SW_READY_TIMEOUT_MS = 2000;

async function getActiveServiceWorkerRegistration(
  timeoutMs = SW_READY_TIMEOUT_MS,
): Promise<ServiceWorkerRegistration | undefined> {
  if (!('serviceWorker' in navigator)) return undefined;

  const existing = await navigator.serviceWorker.getRegistration();
  if (existing?.active) return existing;

  let timeoutId: number | undefined;
  try {
    const timeoutPromise = new Promise<undefined>((resolve) => {
      timeoutId = window.setTimeout(() => resolve(undefined), timeoutMs);
    });
    const ready = await Promise.race([navigator.serviceWorker.ready, timeoutPromise]);
    return ready ?? existing;
  } finally {
    if (timeoutId !== undefined) window.clearTimeout(timeoutId);
  }
}

export async function sendSystemNotification(
  title: string,
  options: NotificationOptions,
): Promise<
  | { ok: true; method: 'serviceWorker' | 'notification' }
  | { ok: false; error: string }
> {
  if (!isNotificationsSupported()) {
    return { ok: false, error: 'Este navegador no soporta notificaciones.' };
  }

  if (Notification.permission !== 'granted') {
    return {
      ok: false,
      error: `Permiso de notificaciones no concedido (estado: ${Notification.permission}).`,
    };
  }

  let swError: string | null = null;

  if ('serviceWorker' in navigator) {
    try {
      const reg = await getActiveServiceWorkerRegistration(SW_READY_TIMEOUT_MS);
      if (reg?.active) {
        await reg.showNotification(title, options);
        return { ok: true, method: 'serviceWorker' };
      }
    } catch (err) {
      swError = err instanceof Error ? err.message : String(err);
    }
  }

  try {
    new Notification(title, options);
    return { ok: true, method: 'notification' };
  } catch (err) {
    const fallbackError = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      error: swError
        ? `Service Worker: ${swError} · Fallback: ${fallbackError}`
        : fallbackError,
    };
  }
}

function buildNotificationOptions(body: string): NotificationOptions {
  return {
    body,
    icon: '/icon-192x192.png',
    tag: 'mff-next-payment',
  };
}

export function usePaymentNotifications(nextPaymentDate: string | null) {
  const [daysBefore, setDaysBeforeState] = useState<NotificationDaysOption>(() =>
    readStoredNotificationDays(),
  );
  const [permission, setPermission] = useState<NotificationPermissionState>(() =>
    getPermissionState(),
  );
  const [feedback, setFeedback] = useState<{
    kind: 'info' | 'warning';
    message: string;
  } | null>(null);

  const selectDaysBefore = useCallback(async (nextDays: NotificationDaysOption) => {
    setDaysBeforeState(nextDays);
    writeStoredNotificationDays(nextDays);
    setFeedback(null);

    if (nextDays === 0) {
      setPermission(getPermissionState());
      return;
    }

    if (!isNotificationsSupported()) {
      setPermission('unsupported');
      return;
    }

    let currentPermission: NotificationPermission = Notification.permission;
    if (currentPermission === 'default') {
      try {
        currentPermission = await Notification.requestPermission();
      } catch {
        currentPermission = Notification.permission;
      }
    }

    setPermission(currentPermission);
  }, []);

  const checkAndTriggerNotification = useCallback(async () => {
    const currentPermission = getPermissionState();
    setPermission(currentPermission);

    if (daysBefore === 0 || currentPermission !== 'granted') return;

    const daysUntil = computeDaysUntilPayment(nextPaymentDate);
    if (!nextPaymentDate || daysUntil === null || daysUntil < 0 || daysUntil > daysBefore) {
      return;
    }

    const todayIso = getTodayIsoLocal();
    if (readLastSentDate() === todayIso) return;

    const body = buildPaymentNotificationBody(nextPaymentDate, daysUntil, false);
    if (!body) return;

    const result = await sendSystemNotification(
      NOTIFICATION_TITLE,
      buildNotificationOptions(body),
    );
    if (result.ok) {
      writeLastSentDate(todayIso);
    }
  }, [daysBefore, nextPaymentDate]);

  useEffect(() => {
    void checkAndTriggerNotification();
  }, [checkAndTriggerNotification]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkAndTriggerNotification();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [checkAndTriggerNotification]);

  const sendTestNotification = useCallback(async () => {
    setFeedback(null);

    if (!isNotificationsSupported()) {
      setPermission('unsupported');
      setFeedback({
        kind: 'warning',
        message: 'Este navegador no soporta notificaciones.',
      });
      return;
    }

    let currentPermission: NotificationPermission = Notification.permission;
    if (currentPermission === 'default') {
      try {
        currentPermission = await Notification.requestPermission();
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setFeedback({
          kind: 'warning',
          message: `Error al pedir permiso: ${message}`,
        });
        return;
      }
    }

    setPermission(currentPermission);

    if (currentPermission !== 'granted') {
      return;
    }

    const daysUntil = computeDaysUntilPayment(nextPaymentDate);
    const body = buildPaymentNotificationBody(nextPaymentDate, daysUntil, true);
    const result = await sendSystemNotification(
      NOTIFICATION_TITLE,
      buildNotificationOptions(body),
    );

    if (result.ok) {
      setFeedback({ kind: 'info', message: 'Notificación de prueba enviada.' });
    } else {
      setFeedback({
        kind: 'warning',
        message: `Error al enviar la notificación: ${result.error}`,
      });
    }
  }, [nextPaymentDate]);

  return {
    daysBefore,
    permission,
    feedback,
    selectDaysBefore,
    sendTestNotification,
  };
}
