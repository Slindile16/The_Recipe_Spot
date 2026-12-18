import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from './supabase';

const KEY = '@recipe_spot/saved_recipe_ids/v1';
// Removed built-in samples used these IDs. Never reuse them for new recipes.
const retiredSampleIds = new Set([1, 2, 3, 4, 5, 6]);

export async function loadSavedRecipeIds(): Promise<number[]> {
  const raw = await AsyncStorage.getItem(KEY);
  if (raw === null) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.every(id => typeof id === 'number' && Number.isSafeInteger(id))) {
    throw new Error('The saved cookbook data is invalid.');
  }
  return Array.from(new Set(parsed)).filter(id => !retiredSampleIds.has(id));
}

export async function saveSavedRecipeIds(ids: number[]): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(ids));
}

export async function loadAccountBookmarks(userId: string): Promise<number[]> {
  if (!supabase) throw new Error('Account storage is unavailable.');
  const ids: number[] = [];
  for (let offset = 0; ; offset += 200) {
    const { data, error } = await supabase.from('recipe_bookmarks').select('recipe_id')
      .eq('user_id', userId).order('recipe_id').range(offset, offset + 199);
    if (error) throw error;
    ids.push(...data.map(row => Number(row.recipe_id)));
    if (data.length < 200) return ids.filter(id => !retiredSampleIds.has(id));
  }
}

export async function addAccountBookmarks(userId: string, ids: number[]): Promise<void> {
  if (!supabase) throw new Error('Account storage is unavailable.');
  if (!ids.length) return;
  const { error } = await supabase.from('recipe_bookmarks').upsert(
    ids.map(recipe_id => ({ user_id: userId, recipe_id })),
    { onConflict: 'user_id,recipe_id', ignoreDuplicates: true },
  );
  if (error) throw error;
}

export async function removeAccountBookmark(userId: string, id: number): Promise<void> {
  if (!supabase) throw new Error('Account storage is unavailable.');
  const { error } = await supabase.from('recipe_bookmarks').delete().eq('user_id', userId).eq('recipe_id', id);
  if (error) throw error;
}
