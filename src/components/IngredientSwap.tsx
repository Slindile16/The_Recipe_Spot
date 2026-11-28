import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { findIngredientSwap } from '../lib/ingredientSwaps';

type Props = {
  signedIn: boolean;
  recipe: { name: string; category: string; ingredients: string[]; steps: string[] };
};

const preservation = /\b(?:cann(?:ing|ed)|(?:water|steam)[ -]bath|shelf[ -]stable|preserv(?:e|es|ing|ation)|pickl(?:e|es|ed|ing)|cur(?:e|ed|ing)|ferment(?:ed|ing|ation)?|botulism)\b/i;
const ingredientLine = /^[\p{L}\p{M}\p{N} .,'’()/¼½¾⅓⅔⅛⅜⅝⅞–-]{1,100}$/u;
const dishTypes = /\b(muffins?|cupcakes?|pancakes?|waffles?|brownies?|cakes?|puddings?|bread|soups?|stews?|curr(?:y|ies)|salads?|sauces?|glazes?|tarts?|biscuits?|cookies?)\b/i;
const categories: Record<string, string> = {
  Baking: 'baking recipe', Meals: 'main dish', Traditional: 'traditional dish', Desserts: 'dessert',
};
type Suggestion = { available: boolean; substitute?: string; amount?: string; note?: string };

export default function IngredientSwap({ recipe, signedIn }: Props) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);
  const swap = chosen === null ? null : findIngredientSwap(recipe, recipe.ingredients[chosen]);

  const [loading, setLoading] = useState(false);
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [error, setError] = useState('');
  const ingredient = chosen === null ? '' : recipe.ingredients[chosen].trim();
  const preservationRecipe = preservation.test([recipe.name, ...recipe.ingredients, ...recipe.steps].join(' '));
  const canAsk = !swap && !preservationRecipe && ingredientLine.test(ingredient);
  const dishType = recipe.name.match(dishTypes)?.[0].toLowerCase() ?? categories[recipe.category] ?? 'recipe';

  async function ask() {
    if (!supabase || !signedIn || !canAsk || loading) return;
    setLoading(true);
    setSuggestion(null);
    setError('');
    try {
      const { data, error: requestError } = await supabase.functions.invoke<Suggestion>('gemini-demo-swap', { body: { ingredient, dishType } });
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
            {preservationRecipe ? (
              <Text style={styles.body}>Ingredient swaps aren’t available here. Follow the tested recipe as written.</Text>
            ) : swap ? <>
              <Text style={styles.action}>Use {swap.substitute}</Text>
              <Text style={styles.body}>{swap.amount}</Text>
              <Text style={styles.body}>{swap.note}</Text>
            </> : (
              <>
                {!suggestion && !loading && <Text style={styles.body}>No built-in swap for this ingredient yet.</Text>}
                {canAsk && !signedIn && <Text style={styles.body}>Sign in to use Ask AI.</Text>}
                {canAsk && signedIn && !suggestion && (
                  <>
                    <Text style={styles.body}>Ask AI sends this ingredient, its amount and the dish type to Google.</Text>
                    <Pressable accessibilityRole="button" disabled={loading} style={styles.option} onPress={() => void ask()}>
                      <Text style={styles.action}>{loading ? 'Asking Gemini…' : 'Ask AI'}</Text>
                    </Pressable>
                  </>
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
