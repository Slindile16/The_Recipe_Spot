import { Platform } from 'react-native';
import { decode } from 'base64-arraybuffer';
import type { ImagePickerAsset } from 'expo-image-picker';
import type { PublishedRecipe } from '../components/PublishRecipeForm';
import { supabase } from './supabase';

type CloudRow = {
  id: number; user_id: string; name: string; author: string; category: PublishedRecipe['category'];
  minutes: number; servings: number; description: string; ingredients: string[]; steps: string[];
  photo_path: string | null;
};

export type CommunityRecipe = PublishedRecipe & { ownerId: string; cloud: true };

const emojiFor = (category: PublishedRecipe['category']) =>
  category === 'Baking' ? '🧁' : category === 'Desserts' ? '🍮' : category === 'Traditional' ? '🥘' : '🍲';

// Cloud IDs are negative so they cannot collide with positive locally saved
// recipes or the four positive demo IDs. This keeps saved-heart IDs stable.
function fromCloud(row: CloudRow): CommunityRecipe {
  const publicPhoto = row.photo_path && supabase
    ? supabase.storage.from('recipe-photos').getPublicUrl(row.photo_path).data.publicUrl
    : undefined;
  return {
    id: -row.id, ownerId: row.user_id, cloud: true,
    name: row.name, author: row.author, category: row.category,
    minutes: row.minutes, servings: row.servings, description: row.description,
    ingredients: row.ingredients, steps: row.steps,
    emoji: emojiFor(row.category), color: '#F1D7C8',
    ...(publicPhoto ? { photoUri: publicPhoto } : {}),
  };
}

export async function loadCommunityRecipes(): Promise<CommunityRecipe[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('recipes').select(
    'id,user_id,name,author,category,minutes,servings,description,ingredients,steps,photo_path'
  ).order('created_at', { ascending: false }).limit(200);
  if (error) throw error;
  return ((data ?? []) as CloudRow[]).map(fromCloud);
}

export async function loadMyCommunityRecipes(userId: string): Promise<CommunityRecipe[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('recipes').select(
    'id,user_id,name,author,category,minutes,servings,description,ingredients,steps,photo_path'
  ).eq('user_id', userId).order('created_at', { ascending: false }).limit(200);
  if (error) throw error;
  return ((data ?? []) as CloudRow[]).map(fromCloud);
}

async function uploadRecipePhoto(userId: string, asset: ImagePickerAsset): Promise<string> {
  if (!supabase) throw new Error('Please connect Supabase first.');
  const mime = asset.mimeType ?? '';
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (mime && !allowed.includes(mime)) throw new Error('For online sharing, please choose a JPG, PNG or WebP photo.');
  const type = mime || 'image/jpeg';
  const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
  const path = userId + '/' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.' + ext;
  let file: ArrayBuffer | Blob;
  if (Platform.OS === 'web') {
    const response = await fetch(asset.uri);
    if (!response.ok) throw new Error('Unable to read your photo.');
    file = await response.blob();
  } else {
    // React Native's FormData Blob implementations are unreliable with
    // Supabase Storage; Expo ImagePicker base64 yields an ArrayBuffer.
    if (!asset.base64) throw new Error('Please select that photo again.');
    file = decode(asset.base64);
  }
  const photoSize = file instanceof ArrayBuffer ? file.byteLength : file.size;
  if (photoSize > 26214400) {
    throw new Error('Online recipe photos must be under 25 MB. Please choose a smaller image.');
  }
  const { error } = await supabase.storage.from('recipe-photos').upload(
    path, file, { contentType: type, upsert: false }
  );
  if (error) throw error;
  return path;
}

export async function publishCommunityRecipe(recipe: PublishedRecipe, pickedPhoto: ImagePickerAsset | null): Promise<CommunityRecipe> {
  if (!supabase) throw new Error('Recipe publishing is not connected. Check Supabase setup.');
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error('Please log in to publish a recipe for the community.');
  let photoPath: string | null = null;
  if (pickedPhoto) photoPath = await uploadRecipePhoto(user.id, pickedPhoto);
  const { data, error } = await supabase.from('recipes').insert({
    user_id: user.id,
    name: recipe.name,
    author: recipe.author,
    category: recipe.category,
    minutes: recipe.minutes,
    servings: recipe.servings,
    description: recipe.description,
    ingredients: recipe.ingredients,
    steps: recipe.steps,
    photo_path: photoPath,
  }).select('id,user_id,name,author,category,minutes,servings,description,ingredients,steps,photo_path').single();
  if (error) throw error;
  return fromCloud(data as CloudRow);
}

/** Replace a recipe in place (same ID). Ownership is checked by Auth and RLS. */
export async function updateCommunityRecipe(
  existing: CommunityRecipe,
  changes: PublishedRecipe,
  replacementPhoto: ImagePickerAsset | null,
  removePhoto: boolean,
): Promise<CommunityRecipe> {
  if (!supabase) throw new Error('Please connect Supabase first.');
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user || user.id !== existing.ownerId) {
    throw new Error('Only the original cook can edit this recipe.');
  }
  let photoPath: string | null | undefined;
  if (replacementPhoto) photoPath = await uploadRecipePhoto(user.id, replacementPhoto);
  else if (removePhoto) photoPath = null;

  const payload = {
    name: changes.name,
    author: changes.author,
    category: changes.category,
    minutes: changes.minutes,
    servings: changes.servings,
    description: changes.description,
    ingredients: changes.ingredients,
    steps: changes.steps,
    ...(photoPath !== undefined ? { photo_path: photoPath } : {}),
  };

  const { data, error } = await supabase.from('recipes')
    .update(payload)
    .eq('id', -existing.id)
    .eq('user_id', user.id)
    .select('id,user_id,name,author,category,minutes,servings,description,ingredients,steps,photo_path')
    .single();
  if (error) throw error;
  if (!data) throw new Error('Recipe not found or you do not have permission to edit it.');
  return fromCloud(data as CloudRow);
}
