import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { findIngredientSwap } from '../lib/ingredientSwaps';

type Props = {
  recipe: { name: string; category: string; ingredients: string[]; steps: string[] };
};

export default function IngredientSwap({ recipe }: Props) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);
  const swap = chosen === null ? null : findIngredientSwap(recipe, recipe.ingredients[chosen]);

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
              style={[styles.option, chosen === index && styles.selected]} onPress={() => setChosen(index)}>
              <Text style={styles.body}>{ingredient}</Text>
            </Pressable>
          ))}
          {chosen !== null && <View accessibilityLiveRegion="polite" style={styles.result}>
            {swap ? <>
              <Text style={styles.action}>Use {swap.substitute}</Text>
              <Text style={styles.body}>{swap.amount}</Text>
              <Text style={styles.body}>{swap.note}</Text>
            </> : <Text style={styles.body}>No swap available for this ingredient in this recipe yet.</Text>}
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
