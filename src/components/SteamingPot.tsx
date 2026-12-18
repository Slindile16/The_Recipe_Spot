import React, { useEffect, useMemo } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Image, Platform, StyleSheet, View } from 'react-native';

type Props = { size?: number; active?: boolean; onReady?: () => void };

/** Shared brand mark. Only opacity/transforms animate, leaving list layout untouched. */
export default function SteamingPot({ size = 120, active = true, onReady }: Props) {
  const wisps = useMemo(() => [new Animated.Value(0.4), new Animated.Value(0.4), new Animated.Value(0.4)], []);
  const canvas = size * 1.8;
  const unit = canvas / 1024;
  useEffect(() => {
    let live = true;
    let reduced = true;
    let foreground = AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
    let loops: Animated.CompositeAnimation[] = [];
    const update = () => {
      loops.forEach(loop => loop.stop());
      loops = [];
      wisps.forEach(wisp => wisp.setValue(0.4));
      if (!live || !active || reduced || !foreground) return;
      loops = wisps.map((wisp, index) => {
        wisp.setValue(0);
        return Animated.loop(Animated.timing(wisp, { toValue: 1, duration: 2200, delay: index * 430,
          easing: Easing.linear, useNativeDriver: Platform.OS !== 'web', isInteraction: false }));
      });
      loops.forEach(loop => loop.start());
    };
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (live) { reduced = value; update(); }
    }).catch(() => { /* Keep the static mark if motion preferences are unavailable. */ });
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', value => { reduced = value; update(); });
    const app = AppState.addEventListener('change', state => { foreground = state === 'active'; update(); });
    return () => { live = false; loops.forEach(loop => loop.stop()); motion.remove(); app.remove(); };
  }, [active, wisps]);

  return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{ width: size, height: size * 0.95 }}>
    <Image source={require('../../assets/branding/pot-body.png')} onLoadEnd={onReady} resizeMode="contain"
      style={[styles.image, { width: canvas, height: canvas, left: -size * 0.4, top: -size * 0.39 }]} />
    {wisps.map((wisp, index) => <Animated.Image key={index} source={require('../../assets/branding/steam-wisp.png')}
      resizeMode="contain" style={[styles.image, {
        width: 100 * unit, height: 185 * unit,
        left: -size * 0.4 + (372 + index * 91) * unit,
        top: -size * 0.39 + (index === 1 ? 230 : 250) * unit,
        opacity: wisp.interpolate({ inputRange: [0, 0.2, 0.65, 1], outputRange: [0, 0.8, 0.6, 0] }),
        transform: [
          { translateY: wisp.interpolate({ inputRange: [0, 1], outputRange: [16 * unit, -42 * unit] }) },
          { translateX: wisp.interpolate({ inputRange: [0, 1], outputRange: [0, (index % 2 ? -8 : 8) * unit] }) },
          { scale: wisp.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.12] }) },
        ],
      }]} />)}
  </View>;
}
const styles = StyleSheet.create({ image: { position: 'absolute' } });
