import React, { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';

export default function UnreadDmNotice() {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [notice, setNotice] = useState({ pathname: '', count: 0 });
  const count = notice.pathname === pathname ? notice.count : 0;

  useEffect(() => {
    const client = supabase;
    if (!client || pathname === '/social' || pathname === '/assistant') return;
    const setCount = (count: number) => setNotice({ pathname, count });

    let active = true;
    let inFlight = false;
    let authVersion = 0;
    let accountId: string | null | undefined;
    const refresh = async () => {
      if (!active || inFlight || AppState.currentState === 'background') return;
      const version = authVersion;
      inFlight = true;
      try {
        const { data: { session } } = await client.auth.getSession();
        if (!active || version !== authVersion) return;
        accountId = session?.user.id ?? null;
        if (!session) {
          setCount(0);
          return;
        }
        const { data, error } = await client.rpc('my_unread_dm_count');
        if (active && version === authVersion && !error) setCount(Number(data) || 0);
      } catch {
        // A temporary outage should not interrupt the rest of the app.
      } finally {
        inFlight = false;
      }
    };

    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      const nextId = session?.user.id ?? null;
      if (nextId === accountId) return;
      accountId = nextId;
      authVersion++;
      setCount(0);
    });
    const foreground = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh();
    });
    void refresh();
    const timer = setInterval(() => void refresh(), 5000);
    return () => {
      active = false;
      clearInterval(timer);
      subscription.unsubscribe();
      foreground.remove();
    };
  }, [pathname]);

  if (!count || pathname === '/social' || pathname === '/assistant') return null;

  const label = count === 1 ? '1 unread message' : count + ' unread messages';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label + '. Open inbox'}
      style={[styles.notice, { bottom: insets.bottom + 16 }]}
      onPress={() => router.push('/social')}>
      <Text accessibilityLiveRegion="polite" style={styles.text}>{label} · Open Inbox ›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  notice: {
    position: 'absolute', alignSelf: 'center', zIndex: 20, elevation: 8,
    backgroundColor: '#744638', borderRadius: 12, paddingHorizontal: 18, paddingVertical: 12,
  },
  text: { color: '#fff', fontWeight: '800' },
});
