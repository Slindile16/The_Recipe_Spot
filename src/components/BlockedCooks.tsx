import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../lib/supabase';

export default function BlockedCooks({ accountId }: { accountId: string }) {
  const router = useRouter();
  const [result, setResult] = useState<{ accountId: string; ids: string[] } | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void supabase.from('cook_blocks').select('blocked_id').eq('blocker_id', accountId).then(({ data, error }) => {
      if (!active) return;
      setError(error ? 'Could not load blocked cooks.' : '');
      if (!error) setResult({ accountId, ids: (data ?? []).map(row => row.blocked_id) });
    });
    return () => { active = false; };
  }, [accountId, retry]);
  return <View style={{ marginVertical: 20 }}>
    <Text accessibilityRole="header" style={{ color: '#372A25', fontWeight: '800', fontSize: 18 }}>Blocked cooks</Text>
    {result?.accountId === accountId && !result.ids.length && <Text style={{ color: '#59453C', marginTop: 12 }}>No blocked cooks.</Text>}
    {result?.accountId === accountId && result.ids.map((id, index) => <Pressable key={id} accessibilityRole="button"
      onPress={() => router.push({ pathname: '/cooks/[id]', params: { id } })} style={{ paddingVertical: 14 }}>
      <Text style={{ color: '#875244', fontWeight: '700' }}>View blocked cook {index + 1} · Manage block</Text>
    </Pressable>)}
    {!!error && <><Text accessibilityRole="alert" style={{ color: '#9E2E2E' }}>{error}</Text>
      <Pressable accessibilityRole="button" onPress={() => setRetry(v => v + 1)} style={{ paddingVertical: 12 }}><Text style={{ color: '#875244' }}>Retry</Text></Pressable></>}
  </View>;
}
