import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, Text, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import SteamingPot from './SteamingPot';

const MINIMUM_SPLASH_DURATION_MS = 5000;

export default function BrandSplash({ onFinish }: { onFinish: () => void }) {
  const [opacity] = useState(() => new Animated.Value(1));
  const [laidOut, setLaidOut] = useState(false);
  const [imageReady, setImageReady] = useState(false);
  useEffect(() => {
    if (!laidOut || !imageReady) return;
    let live = true;
    let animation: Animated.CompositeAnimation | undefined;
    let holdTimer: ReturnType<typeof setTimeout> | undefined;
    const reveal = async () => {
      const reduced = await AccessibilityInfo.isReduceMotionEnabled().catch(() => true);
      if (Platform.OS !== 'web') await SplashScreen.hideAsync().catch(() => {});
      if (!live) return;
      // Start the minimum display time after the native screen has revealed the pot.
      holdTimer = setTimeout(() => {
        if (!live) return;
        animation = Animated.timing(opacity, { toValue: 0, duration: reduced ? 0 : 700,
          useNativeDriver: Platform.OS !== 'web', isInteraction: false });
        animation.start(({ finished }) => { if (finished && live) onFinish(); });
      }, MINIMUM_SPLASH_DURATION_MS);
    };
    void reveal();
    return () => { live = false; clearTimeout(holdTimer); animation?.stop(); };
  }, [imageReady, laidOut, onFinish, opacity]);

  return <Animated.View accessibilityViewIsModal onLayout={() => setLaidOut(true)} style={[styles.root, { opacity }]}>
    <View style={styles.brand}>
      <SteamingPot size={190} onReady={() => setImageReady(true)} />
      <Text accessibilityRole="header" style={styles.name}>The Recipe Spot</Text>
      <Text style={styles.tagline}>One dish. Endless possibilities.</Text>
      <View style={styles.rule} />
      <Text style={styles.note}>A little love in every pot.</Text>
    </View>
  </Animated.View>;
}
const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: '#FFF4E8', zIndex: 100,
    alignItems: 'center', justifyContent: 'center', padding: 28 },
  brand: { alignItems: 'center', width: '100%', maxWidth: 420 },
  name: { color: '#875244', fontSize: 32, fontWeight: '800', textAlign: 'center', marginTop: 22, letterSpacing: -0.8 },
  tagline: { color: '#765D51', fontSize: 14, textAlign: 'center', marginTop: 10, lineHeight: 22 },
  rule: { width: 32, height: 3, borderRadius: 2, backgroundColor: '#C97A56', marginTop: 28 },
  note: { color: '#627C52', fontSize: 12, marginTop: 15, textAlign: 'center' },
});
