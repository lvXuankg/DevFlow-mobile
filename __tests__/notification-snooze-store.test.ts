import AsyncStorage from '@react-native-async-storage/async-storage';
import { waitFor } from '@testing-library/react-native';

import { useAuthStore } from '@/stores/auth-store';
import {
  getSnoozeStorageKey,
  useNotificationSnoozeStore,
} from '@/stores/notification-snooze-store';
import type { UserSummary } from '@/types/auth';

const FUTURE = '2099-01-01T00:00:00.000Z';
const PAST = '2020-01-01T00:00:00.000Z';

function signInAs(id: string | null): void {
  const user: UserSummary | null = id
    ? { id, email: `${id}@devflow.vn`, fullName: id, avatarUrl: null }
    : null;
  useAuthStore.setState({ user, isAuthenticated: user !== null });
}

const snoozed = () => useNotificationSnoozeStore.getState().snoozedById;

describe('notification snooze persistence', () => {
  beforeEach(async () => {
    signInAs(null);
    await AsyncStorage.clear();
  });

  it('restores unexpired snoozes for the signed-in user and drops expired ones', async () => {
    await AsyncStorage.setItem(
      getSnoozeStorageKey('u-1'),
      JSON.stringify({ later: FUTURE, expired: PAST, broken: 42 }),
    );

    signInAs('u-1');

    await waitFor(() => expect(snoozed()).toEqual({ later: FUTURE }));
    await waitFor(async () =>
      expect(await AsyncStorage.getItem(getSnoozeStorageKey('u-1'))).toBe(
        JSON.stringify({ later: FUTURE }),
      ),
    );
  });

  it('writes snoozes to disk and wipes them on sign-out', async () => {
    signInAs('u-1');
    useNotificationSnoozeStore.getState().snoozeItem('notif-1', FUTURE);
    await waitFor(async () =>
      expect(await AsyncStorage.getItem(getSnoozeStorageKey('u-1'))).toBe(
        JSON.stringify({ 'notif-1': FUTURE }),
      ),
    );

    signInAs(null);

    expect(snoozed()).toEqual({});
    await waitFor(async () =>
      expect(await AsyncStorage.getItem(getSnoozeStorageKey('u-1'))).toBeNull(),
    );
  });

  it('never shows one user the snoozes of another', async () => {
    signInAs('u-1');
    useNotificationSnoozeStore.getState().snoozeItem('notif-1', FUTURE);

    signInAs('u-2');

    expect(snoozed()).toEqual({});
    await waitFor(async () =>
      expect(await AsyncStorage.getItem(getSnoozeStorageKey('u-1'))).toBeNull(),
    );
    expect(await AsyncStorage.getItem(getSnoozeStorageKey('u-2'))).toBeNull();
  });
});
