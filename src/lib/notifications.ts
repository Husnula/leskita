type NotificationStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function getReadNotificationKeys(storage: NotificationStorage, key: string): string[] {
  const raw = storage.getItem(key);
  try {
    const value: unknown = JSON.parse(raw || '[]');
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    // Invalid saved data must not prevent the next mark-as-read from repairing it.
    return [];
  }
}

export function saveReadNotifications(storage: NotificationStorage, key: string, keys: string[]) {
  const previous = getReadNotificationKeys(storage, key);
  storage.setItem(key, JSON.stringify([...new Set([...previous, ...keys])]));
}
