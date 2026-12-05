import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { ownerPost } from '@/lib/api';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

/**
 * "New sale ₹2,599" style alerts on this phone. Needs notification
 * permission and an Expo project id (eas init); quietly skipped otherwise.
 */
export async function registerOwnerPush(): Promise<void> {
  try {
    if (Platform.OS === 'web' || !Device.isDevice) return;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('owner', {
        name: 'Sales and leads',
        importance: Notifications.AndroidImportance.HIGH,
        lightColor: '#00AD5C',
        sound: 'default',
      });
    }
    const current = await Notifications.getPermissionsAsync();
    const status = current.granted ? 'granted' : (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    if (token) await ownerPost('/api/owner/push-token', { token, platform: Platform.OS });
  } catch {
    // Push is optional.
  }
}

const SCREENS: Record<string, string> = { sales: '/sales', recover: '/recover', chats: '/chats', home: '/' };

/** Tapping an alert opens the matching screen. */
export function listenForAlertTaps(): () => void {
  if (Platform.OS === 'web') return () => undefined;
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const screen = response.notification.request.content.data?.screen;
    const href = typeof screen === 'string' ? SCREENS[screen] : undefined;
    if (href) router.push(href as never);
  });
  return () => sub.remove();
}
