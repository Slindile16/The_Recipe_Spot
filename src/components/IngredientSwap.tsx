import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { findIngredientSwap } from '../lib/ingredientSwaps';

type Props = {
  signedIn: boolean;
  demoRecipeId?: number;
  recipe: { name: string; category: string; ingredients: string[]; steps: string[] };
};

const demoIngredients = new Set(['2:Onion', '6:1 tbsp orange zest', '6:1 tbsp apricot jam']);
type Suggestion = { available: boolean; substitute?: string; amount?: string; note?: string };

export default function IngredientSwap({ recipe, signedIn, demoRecipeId }: Props) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);
  const swap = chosen === null ? null : findIngredientSwap(recipe, recipe.ingredients[chosen]);

  const [loading, setLoading] = useState(false);
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [error, setError] = useState('');
  const demoId = chosen === null ? '' : `${demoRecipeId}:${recipe.ingredients[chosen]}`;
  const canAsk = !swap && demoIngredients.has(demoId);

  async function ask() {
    if (!supabase || !signedIn || !canAsk || loading) return;
    setLoading(true);
    setSuggestion(null);
    setError('');
    try {
      const { data, error: requestError } = await supabase.functions.invoke<Suggestion>('gemini-demo-swap', { body: { demoId } });
      if (requestError) {
        const details = await requestError.context?.json?.().catch(() => null);
        throw new Error(typeof details?.error === 'string' ? details.error : 'Ask AI is temporarily unavailable.');
      }
      if (data?.available === false) setSuggestion(data);
      else if (data?.available === true && data.substitute?.trim() && data.amount?.trim() && data.note?.trim()) setSuggestion(data);
      else throw new Error('No reliable swap for this recipe.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Ask AI is temporarily unavailable.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.panel}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(value => !value)}>
        <Text style={styles.action}>What can I use instead?</Text>
      </Pressable>
      {open && (
        <>
          <Text style={styles.body}>Pick the ingredient you’re missing.</Text>
          {recipe.ingredients.map((ingredient, index) => (
            <Pressable key={index} accessibilityRole="button" accessibilityState={{ selected: chosen === index }}
              style={[styles.option, chosen === index && styles.selected]} disabled={loading} onPress={() => { setChosen(index); setSuggestion(null); setError(''); }}>
              <Text style={styles.body}>{ingredient}</Text>
            </Pressable>
          ))}
          {chosen !== null && <View accessibilityLiveRegion="polite" style={styles.result}>
            {swap ? <>
              <Text style={styles.action}>Use {swap.substitute}</Text>
              <Text style={styles.body}>{swap.amount}</Text>
              <Text style={styles.body}>{swap.note}</Text>
            </> : (
              <>
                {!suggestion && !loading && <Text style={styles.body}>No built-in swap for this ingredient yet.</Text>}
                {canAsk && !signedIn && <Text style={styles.body}>Sign in to try Ask AI on this demo recipe.</Text>}
                {canAsk && signedIn && !suggestion && (
                  <Pressable accessibilityRole="button" disabled={loading} style={styles.option} onPress={() => void ask()}>
                    <Text style={styles.action}>{loading ? 'Asking Gemini…' : 'Ask AI'}</Text>
                  </Pressable>
                )}
                {!!error && <Text style={styles.body}>{error}</Text>}
                {canAsk && signedIn && suggestion && (suggestion.available ? <>
                  <Text style={styles.action}>AI suggestion</Text>
                  <Text style={styles.body}>Use {suggestion.substitute}</Text>
                  <Text style={styles.body}>{suggestion.amount}</Text>
                  <Text style={styles.body}>{suggestion.note}</Text>
                </> : <Text style={styles.body}>No reliable swap for this recipe.</Text>)}
              </>
            )}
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
