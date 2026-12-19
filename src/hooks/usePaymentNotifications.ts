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

function showBrowserNotification(body: string): boolean {
  if (!isNotificationsSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions = {
    body,
    icon: '/icon-192x192.png',
    tag: 'mff-next-payment',
  };

  try {
    new Notification(NOTIFICATION_TITLE, options);
    return true;
  } catch {
    // Some mobile browsers (e.g., Android Chrome PWAs) require the Service Worker API.
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.ready
        .then((registration) => registration.showNotification(NOTIFICATION_TITLE, options))
        .catch(() => {
          // Ignore fallback errors.
        });
      return true;
    }
    return false;
  }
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

  const checkAndTriggerNotification = useCallback(() => {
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

    const sent = showBrowserNotification(body);
    if (sent) {
      writeLastSentDate(todayIso);
    }
  }, [daysBefore, nextPaymentDate]);

  useEffect(() => {
    checkAndTriggerNotification();
  }, [checkAndTriggerNotification]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkAndTriggerNotification();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [checkAndTriggerNotification]);

  const sendTestNotification = useCallback(async () => {
    setFeedback(null);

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

    if (currentPermission !== 'granted') {
      return;
    }

    const daysUntil = computeDaysUntilPayment(nextPaymentDate);
    const body = buildPaymentNotificationBody(nextPaymentDate, daysUntil, true);
    const sent = showBrowserNotification(body);

    if (sent) {
      setFeedback({ kind: 'info', message: 'Notificación de prueba enviada.' });
    } else {
      setFeedback({
        kind: 'warning',
        message: 'No se pudo mostrar la notificación en este navegador.',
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
