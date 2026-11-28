import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';

const problems = [{"id":"watery","label":"Too watery"},{"id":"salty","label":"Too salty"},{"id":"thick","label":"Too thick"},{"id":"lumpy","label":"Lumpy sauce"}];

export default function FixRecipe({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [tip, setTip] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const pending = useRef(false);

  async function ask(problem: string) {
    if (!supabase || !signedIn || pending.current) return;
    pending.current = true;
    setLoading(true);
    setError('');
    setTip('');
    try {
      const { data, error: failure } = await supabase.functions.invoke<{ tip: string }>(
        'fix-recipe', { body: { problem } },
      );
      if (failure) {
        const details = await failure.context?.json?.().catch(() => null);
        throw new Error(typeof details?.error === 'string' ? details.error : 'Could not get a cooking tip.');
      }
      if (typeof data?.tip !== 'string' || !data.tip.trim()) {
        throw new Error('No cooking tip was available.');
      }
      setTip(data.tip);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not get a cooking tip.');
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }

  return (
    <View style={styles.wrapper}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(value => !value)}>
        <Text style={styles.action}>Help me fix it</Text>
      </Pressable>
      {open && (
        <View accessibilityLiveRegion="polite" style={styles.panel}>
          {!signedIn ? <Text style={styles.body}>Sign in to get a cooking tip.</Text> : (
            <>
              <Text style={styles.body}>Choose a problem to get a quick tip. This sends a preset question to Google.</Text>
              {problems.map(({ id, label }) => (
                <Pressable key={id} accessibilityRole="button" disabled={loading} onPress={() => void ask(id)}>
                  <Text style={styles.action}>{label}</Text>
                </Pressable>
              ))}
              {loading && <Text style={styles.body}>Finding a tip…</Text>}
              {!!tip && <><Text style={styles.action}>AI tip</Text><Text style={styles.body}>{tip}</Text></>}
              {!!error && <Text style={styles.body}>{error}</Text>}
            </>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginTop: 8, gap: 8 },
  panel: { backgroundColor: '#F1E7E0', padding: 12, borderRadius: 10, gap: 8 },
  action: { color: '#744638', fontWeight: '800' },
  body: { color: '#38251D' },
});
