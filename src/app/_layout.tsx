import { Stack } from 'expo-router';
import UnreadDmNotice from '../components/UnreadDmNotice';
import { StatusBar } from 'expo-status-bar';

// The Recipe Spot uses real routes for Home and My Profile.
// A shared stack makes profile navigation work on Expo Go and the web preview.
export default function RootLayout() {
  return (
    <>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="profile" />
      </Stack>
      <UnreadDmNotice />
      <StatusBar style="dark" />
    </>
  );
}
