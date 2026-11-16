import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = '@recipe_spot/saved_recipe_ids/v1';

export async function loadSavedRecipeIds(): Promise<number[]> {
  const raw = await AsyncStorage.getItem(KEY);
  if (raw === null) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.every(id => typeof id === 'number' && Number.isSafeInteger(id))) {
    throw new Error('The saved cookbook data is invalid.');
  }
  return Array.from(new Set(parsed));
}

export async function saveSavedRecipeIds(ids: number[]): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(ids));
}
