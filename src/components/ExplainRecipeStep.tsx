import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';

export default function ExplainRecipeStep({ step, signedIn }: { step: string; signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [explanation, setExplanation] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const pending = useRef(false);

  async function ask() {
    if (!supabase || !signedIn || pending.current) return;
    pending.current = true;
    setLoading(true);
    setError('');
    try {
      const { data, error: failure } = await supabase.functions.invoke<{ explanation: string }>(
        'explain-recipe-step', { body: { step } },
      );
      if (failure) {
        const details = await failure.context?.json?.().catch(() => null);
        throw new Error(typeof details?.error === 'string' ? details.error : 'Could not explain this step.');
      }
      if (typeof data?.explanation !== 'string' || !data.explanation.trim()) {
        throw new Error('No explanation was available.');
      }
      setExplanation(data.explanation);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not explain this step.');
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }

  return (
    <View style={styles.wrapper}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(value => !value)}>
        <Text style={styles.action}>Explain this step</Text>
      </Pressable>
      {open && (
        <View accessibilityLiveRegion="polite" style={styles.panel}>
          {!signedIn ? <Text style={styles.body}>Sign in to get a step explanation.</Text> : explanation ? (
            <>
              <Text style={styles.action}>AI explanation</Text>
              <Text style={styles.body}>{explanation}</Text>
            </>
          ) : (
            <>
              <Text style={styles.body}>Ask AI sends this instruction to Google.</Text>
              <Pressable accessibilityRole="button" disabled={loading} onPress={() => void ask()}>
                <Text style={styles.action}>{loading ? 'Explaining…' : 'Ask AI'}</Text>
              </Pressable>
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
