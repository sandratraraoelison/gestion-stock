export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function notificationPermission(): NotificationPermissionState {
  if (!notificationsSupported()) return 'unsupported';
  return Notification.permission;
}

/** Demande l'accord du navigateur (doit être appelé après une action de l'utilisateur). */
export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (!notificationsSupported()) return 'unsupported';
  if (Notification.permission !== 'default') return Notification.permission;
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return 'denied';
  }
}

/** Affiche une notification du navigateur si l'accord est déjà donné. */
export async function showNotification(title: string, body: string): Promise<void> {
  if (!notificationsSupported() || Notification.permission !== 'granted') return;
  try {
    const registration = await navigator.serviceWorker?.ready;
    if (registration) {
      await registration.showNotification(title, { body });
      return;
    }
  } catch {
    // Service worker indisponible : on essaie la notification directe.
  }
  try {
    new Notification(title, { body });
  } catch {
    // Certains navigateurs mobiles exigent un service worker : on ignore.
  }
}
