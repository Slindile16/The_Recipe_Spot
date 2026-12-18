import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { setCookBlocked } from '../lib/communitySafety';

export default function BlockCook({ cookId, accountId, onChange }: { cookId: string; accountId: string; onChange?: () => void }) {
  const [state, setState] = useState<{ key: string; blocked: boolean } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const pending = useRef(false);
  const key = `${accountId}/${cookId}`;
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void supabase.from('cook_blocks').select('blocked_id').eq('blocker_id', accountId).eq('blocked_id', cookId).maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setError('Could not load blocked status.');
        else { setError(''); setState({ key, blocked: !!data }); }
      });
    return () => { active = false; };
  }, [accountId, cookId, key, retry]);
  const toggle = async () => {
    if (!state || state.key !== key || pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try { await setCookBlocked(cookId, !state.blocked); setState({ key, blocked: !state.blocked }); onChange?.(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update block.'); }
    finally { pending.current = false; setBusy(false); }
  };
  return <View style={{ marginVertical: 8 }}>
    <Text style={{ color: '#59453C', lineHeight: 20, fontSize: 13 }}>Blocking hides this cook’s recipes and stops messages and follows between you while signed in. Public content remains visible to guests.</Text>
    <Pressable accessibilityRole="button" disabled={busy || state?.key !== key} onPress={() => void toggle()} style={{ paddingVertical: 12, minHeight: 44 }}>
      <Text style={{ color: '#9E2E2E', fontWeight: '700' }}>{busy ? 'Updating…' : state?.key !== key ? 'Loading blocked status…' : state.blocked ? 'Unblock cook' : 'Block cook'}</Text>
    </Pressable>
    {!!error && <><Text accessibilityRole="alert" style={{ color: '#9E2E2E' }}>{error}</Text>
      <Pressable accessibilityRole="button" onPress={() => setRetry(v => v + 1)} style={{ paddingVertical: 12 }}><Text style={{ color: '#875244' }}>Retry</Text></Pressable></>}
  </View>;
}
