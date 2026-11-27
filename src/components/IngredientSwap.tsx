import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';

type Props = {
  recipe: { name: string; ingredients: string[]; steps: string[] };
  signedIn: boolean;
  onSignIn: () => void;
};
type Swap = { available: boolean; substitute: string; amount: string; note: string };

export default function IngredientSwap({ recipe, signedIn, onSignIn }: Props) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [swap, setSwap] = useState<Swap | null>(null);
  const [error, setError] = useState('');
  const pending = useRef(false);

  async function ask(index: number) {
    if (!signedIn) { onSignIn(); return; }
    if (!supabase || pending.current) return;
    pending.current = true;
    setBusy(true);
    setChosen(index);
    setSwap(null);
    setError('');
    try {
      const { data, error: invocationError } = await supabase.functions.invoke<Swap>('ingredient-swap', {
        body: { name: recipe.name, ingredient: recipe.ingredients[index], ingredients: recipe.ingredients, steps: recipe.steps },
      });
      if (invocationError) {
        const details = await invocationError.context?.json?.().catch(() => null);
        throw new Error(typeof details?.error === 'string' ? details.error : 'Could not load a swap. Please try again.');
      }
      if (typeof data?.available !== 'boolean') throw new Error('No suggestion returned. Please try again.');
      setSwap(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load a swap. Please try again.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <View style={styles.panel}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(value => !value)}>
        <Text style={styles.action}>What can I use instead?</Text>
      </Pressable>
      {open && (
        <>
          {!signedIn && <Pressable accessibilityRole="button" onPress={onSignIn}>
            <Text style={styles.action}>Sign in to ask for a swap</Text>
          </Pressable>}
          {signedIn && <Text style={styles.body}>Pick the ingredient you’re missing.</Text>}
          {signedIn && recipe.ingredients.map((ingredient, index) => (
            <Pressable key={index} accessibilityRole="button"
              accessibilityState={{ selected: chosen === index, disabled: busy }} disabled={busy}
              style={[styles.option, chosen === index && styles.selected]} onPress={() => void ask(index)}>
              <Text style={styles.body}>{ingredient}</Text>
            </Pressable>
          ))}
          {signedIn && <View accessibilityLiveRegion="polite" style={styles.result}>
            {busy && <Text style={styles.body}>Finding a swap…</Text>}
            {!!error && <Text accessibilityRole="alert" style={styles.body}>{error}</Text>}
            {swap && <>
              <Text style={styles.action}>AI suggestion</Text>
              {swap.available && <>
                <Text style={styles.body}>Use {swap.substitute}</Text>
                <Text style={styles.body}>{swap.amount}</Text>
              </>}
              <Text style={styles.body}>{swap.note}</Text>
            </>}
          </View>}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { marginVertical: 12, padding: 14, gap: 8, borderRadius: 12, backgroundColor: '#F1E7E0' },
  action: { color: '#744638', fontWeight: '800', fontSize: 14 },
  body: { color: '#38251D', fontSize: 14 },
  option: { padding: 10, backgroundColor: '#FCF7F2', borderRadius: 8 },
  selected: { backgroundColor: '#E8D4C6' },
  result: { gap: 5 },
});
