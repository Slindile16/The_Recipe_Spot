import { Stack } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import BrandSplash from '../components/BrandSplash';
import UnreadDmNotice from '../components/UnreadDmNotice';
import { StatusBar } from 'expo-status-bar';

// The Recipe Spot uses real routes for Home and My Profile.
// A shared stack makes profile navigation work on Expo Go and the web preview.
if (Platform.OS !== 'web') void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [launching, setLaunching] = useState(true);
  const finishLaunch = useCallback(() => setLaunching(false), []);
  return (
    <View style={{ flex: 1, backgroundColor: '#FFF4E8' }}>
      <View style={{ flex: 1 }} accessibilityElementsHidden={launching}
        importantForAccessibility={launching ? 'no-hide-descendants' : 'auto'}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="assistant" />
        <Stack.Screen name="cooks/[id]" />
      </Stack>
      <UnreadDmNotice />
      </View>
      <StatusBar style="dark" />
      {launching && <BrandSplash onFinish={finishLaunch} />}
    </View>
  );
}
