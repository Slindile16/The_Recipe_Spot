import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PublishedRecipe } from '../components/PublishRecipeForm';

const STORAGE_KEY = '@recipe_spot/published_recipes/v1';

function isRecipe(value: unknown): value is PublishedRecipe {
  if (!value || typeof value !== 'object') return false;
  const recipe = value as Partial<PublishedRecipe>;
  return typeof recipe.id === 'number'
    && typeof recipe.name === 'string'
    && typeof recipe.author === 'string'
    && typeof recipe.description === 'string'
    && typeof recipe.minutes === 'number'
    && typeof recipe.servings === 'number'
    && Array.isArray(recipe.ingredients)
    && recipe.ingredients.every(item => typeof item === 'string')
    && Array.isArray(recipe.steps)
    && recipe.steps.every(item => typeof item === 'string')
    && ['Baking', 'Meals', 'Traditional', 'Desserts'].includes(recipe.category ?? '');
}

export async function loadPublishedRecipes(): Promise<PublishedRecipe[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value)) throw new Error('Saved recipe data is not readable.');
  return value.filter(isRecipe);
}

export async function savePublishedRecipes(recipes: PublishedRecipe[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(recipes));
}
