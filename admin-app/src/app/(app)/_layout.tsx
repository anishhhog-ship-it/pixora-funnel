import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { listenForAlertTaps, registerOwnerPush } from '@/lib/push';
import { DEMO } from '@/lib/config';
import { colors } from '@/theme';

export default function AppLayout() {
  useEffect(() => {
    if (!DEMO) void registerOwnerPush();
    return listenForAlertTaps();
  }, []);
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' }} />;
}
