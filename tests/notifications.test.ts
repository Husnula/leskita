import { describe, it, expect } from 'vitest';
import { getReadNotificationKeys, saveReadNotifications } from '../src/lib/notifications';

function storage(initial?: string) {
  const values = new Map<string, string>(initial === undefined ? [] : [['account:tenant', initial]]);
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
}

describe('notification read persistence', () => {
  it.each(['broken json', 'null', '{}', '42', '"old value"', '[null, 7]'])(
    'repairs invalid saved state: %s', (initial) => {
      const saved = storage(initial);
      saveReadNotifications(saved, 'account:tenant', ['kevin', 'tono']);
      expect(getReadNotificationKeys(saved, 'account:tenant')).toEqual(['kevin', 'tono']);
    },
  );

  it('retains read items after reload while allowing new items and isolating accounts', () => {
    const saved = storage('["earlier"]');
    saveReadNotifications(saved, 'account:tenant', ['kevin', 'tono', 'kevin']);
    const reloaded = getReadNotificationKeys(saved, 'account:tenant');
    expect(reloaded).toEqual(['earlier', 'kevin', 'tono']);
    expect(['kevin', 'tono', 'new'].filter(key => !reloaded.includes(key))).toEqual(['new']);
    expect(getReadNotificationKeys(saved, 'other:tenant')).toEqual([]);
  });

  it('propagates blocked or full storage so the UI can report failure', () => {
    const saved = { ...storage(), setItem: () => { throw new Error('Storage blocked'); } };
    expect(() => saveReadNotifications(saved, 'account:tenant', ['kevin'])).toThrow('Storage blocked');
  });
});
