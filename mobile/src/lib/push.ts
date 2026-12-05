import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import * as Linking from 'expo-linking';
import { PUBLIC_APP_URL } from '@/lib/config';
import { savePushToken } from '@/lib/mobileApi';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/**
 * Asks for notification permission and saves this phone's push token, so the
 * owner gets feedback alerts and offers. Quietly does nothing when push is
 * not available (emulator, permission denied, or no Firebase setup yet).
 */
export async function registerForPush(accessToken: string): Promise<void> {
  try {
    if (!Device.isDevice) return;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Alerts and offers',
        importance: Notifications.AndroidImportance.DEFAULT,
        lightColor: '#00AD5C',
      });
    }
    const current = await Notifications.getPermissionsAsync();
    const status = current.granted ? 'granted' : (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    if (token) await savePushToken(accessToken, { token, platform: Platform.OS === 'ios' ? 'ios' : 'android' });
  } catch {
    // Push is optional; the in-app inbox still works.
  }
}

/** Opens the link sent with a notification (site pages open on the website). */
export function listenForNotificationTaps(): () => void {
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const link = response.notification.request.content.data?.link;
    if (typeof link !== 'string' || !link) return;
    const url = link.startsWith('/') ? `${PUBLIC_APP_URL}${link}` : link;
    if (url.startsWith('https://')) void Linking.openURL(url);
  });
  return () => sub.remove();
}
