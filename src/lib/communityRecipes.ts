import { Platform } from 'react-native';
import { decode } from 'base64-arraybuffer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isBrowserStoredPhoto, loadBrowserPhoto } from './recipePhotoStorage';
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

// Cloud IDs are negative so they cannot collide with positive device recipes
// or retired sample IDs. This keeps saved-heart IDs stable.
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

export const COMMUNITY_PAGE_SIZE = 40;

export async function loadCommunityRecipes(beforeId?: number): Promise<CommunityRecipe[]> {
  if (!supabase) return [];
  let query = supabase.from('recipes').select(
    'id,user_id,name,author,category,minutes,servings,description,ingredients,steps,photo_path'
  ).order('id', { ascending: false }).limit(COMMUNITY_PAGE_SIZE);
  if (beforeId !== undefined) query = query.lt('id', -beforeId);
  const { data, error } = await query;
  if (error) throw error;
  return ((data ?? []) as CloudRow[]).map(fromCloud);
}

export async function loadCommunityRecipe(recipeId: number): Promise<CommunityRecipe | null> {
  if (!supabase) throw new Error('Online recipes are unavailable right now.');
  if (!Number.isSafeInteger(recipeId) || recipeId >= 0) throw new Error('This recipe link is invalid.');
  const { data, error } = await supabase.from('recipes').select(
    'id,user_id,name,author,category,minutes,servings,description,ingredients,steps,photo_path'
  ).eq('id', -recipeId).maybeSingle();
  if (error) throw error;
  return data ? fromCloud(data as CloudRow) : null;
}

export async function loadMyCommunityRecipes(userId: string): Promise<CommunityRecipe[]> {
  if (!supabase) return [];
  const recipes: CommunityRecipe[] = [];
  let before: number | undefined;
  while (true) {
    let query = supabase.from('recipes').select(
      'id,user_id,name,author,category,minutes,servings,description,ingredients,steps,photo_path'
    ).eq('user_id', userId).order('id', { ascending: false }).limit(100);
    if (before !== undefined) query = query.lt('id', before);
    const { data, error } = await query;
    if (error) throw error;
    const rows = (data ?? []) as CloudRow[];
    recipes.push(...rows.map(fromCloud));
    if (rows.length < 100) return recipes;
    before = rows[rows.length - 1].id;
  }
}

export async function deleteCommunityRecipe(recipe: CommunityRecipe): Promise<void> {
  if (!supabase) throw new Error('Online recipes are unavailable.');
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user || user.id !== recipe.ownerId) throw new Error('Only the original cook can delete this recipe.');
  const { data, error } = await supabase.from('recipes').delete().eq('id', -recipe.id)
    .eq('user_id', user.id).select('id,photo_path').maybeSingle();
  if (error) throw new Error('Could not delete the recipe. Please retry.');
  // A previous attempt may have succeeded before its response was lost.
  if (data?.photo_path) await removeUploadedPhoto('recipe-photos', data.photo_path);
}

/** Failed removals are retried by the server cleanup queue. */
export async function removeUploadedPhoto(bucket: 'avatars' | 'recipe-photos', path: string): Promise<void> {
  if (!supabase) return;
  try { await supabase.storage.from(bucket).remove([path]); } catch { /* Scheduled cleanup retries. */ }
}

export async function trackUploadedPhoto(bucket: 'avatars' | 'recipe-photos', path: string): Promise<void> {
  if (!supabase) throw new Error('Photo storage is unavailable.');
  const { error } = await supabase.rpc('queue_uploaded_photo', { p_bucket: bucket, p_path: path });
  if (error) { await removeUploadedPhoto(bucket, path); throw new Error('Could not prepare the photo. Please retry.'); }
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
  await trackUploadedPhoto('recipe-photos', path);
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
  if (error) {
    // A lost response may follow a committed insert. The queued cleanup checks references.
    throw error;
  }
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
  if (error) {
    throw error;
  }
  if (!data) throw new Error('Recipe not found or you do not have permission to edit it.');
  return fromCloud(data as CloudRow);
}

const transferKey = (userId: string) => '@recipe_spot/transferred_local_recipes/v1/' + userId;

export async function transferredLocalRecipeIds(userId: string): Promise<number[]> {
  const saved = await AsyncStorage.getItem(transferKey(userId));
  if (!saved) return [];
  try {
    const ids: unknown = JSON.parse(saved);
    return Array.isArray(ids) ? ids.filter((item): item is number => Number.isSafeInteger(item)) : [];
  } catch {
    return [];
  }
}

/**
 * Voluntary one-way transfer of a device-only recipe to the community.
 * Do NOT delete the original local recipe; users may want to keep it.
 * Remember successful transfers per account + device to prevent accidental duplicates.
 */
export async function transferLocalRecipeToCommunity(recipe: PublishedRecipe): Promise<CommunityRecipe> {
  if (!supabase) throw new Error('Connect Supabase before transferring a recipe.');
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error('Log in before transferring your recipe.');
  const alreadyTransferred = await transferredLocalRecipeIds(user.id);
  if (alreadyTransferred.includes(recipe.id)) {
    throw new Error('This recipe was already transferred from this device to your account.');
  }

  let photoPath: string | null = null;
  if (recipe.photoUri) {
    const uri = recipe.photoUri;
    let content: Blob | ArrayBuffer;
    let type: string;

    if (Platform.OS === 'web') {
      let objectUrl: string | null = null;
      try {
        if (isBrowserStoredPhoto(uri)) objectUrl = await loadBrowserPhoto(uri);
        const response = await fetch(objectUrl ?? uri);
        if (!response.ok) throw new Error('Could not read the original recipe photo.');
        const blob = await response.blob();
        type = blob.type || 'image/jpeg';
        content = blob;
      } finally {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      }
    } else {
      const { File } = await import('expo-file-system');
      const file = new File(uri);
      const b64 = await file.base64();
      content = decode(b64);
      const lower = uri.toLowerCase();
      type = lower.endsWith('.png') ? 'image/png' : lower.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
    }

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(type)) {
      throw new Error('The saved photo format is not supported for online sharing. Edit the recipe and choose a JPG, PNG or WebP photo first.');
    }
    const size = content instanceof ArrayBuffer ? content.byteLength : content.size;
    if (size > 26214400) {
      throw new Error('This photo is over the 25 MB cloud limit. Edit your recipe to choose a smaller photo before transferring.');
    }
    const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
    photoPath = user.id + '/transfer-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.' + ext;
    const { error: uploadError } = await supabase.storage.from('recipe-photos').upload(
      photoPath, content, { contentType: type, upsert: false }
    );
    if (uploadError) throw uploadError;
    await trackUploadedPhoto('recipe-photos', photoPath);
  }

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
  if (error) {
    throw error;
  }

  // Cloud insert succeeded, so the local original stays untouched. If saving
  // the transfer marker fails, still return the cloud record to the UI.
  try {
    await AsyncStorage.setItem(transferKey(user.id), JSON.stringify([...alreadyTransferred, recipe.id]));
  } catch {
    // Existing cloud recipe is still published.
  }
  return fromCloud(data as CloudRow);
}

export async function loadBookmarkedCommunityRecipes(ids: number[]): Promise<CommunityRecipe[]> {
  if (!supabase) return [];
  const cloudIds = ids.filter(id => id < 0).map(id => -id);
  const recipes: CommunityRecipe[] = [];
  for (let offset = 0; offset < cloudIds.length; offset += 100) {
    const { data, error } = await supabase.from('recipes').select(
      'id,user_id,name,author,category,minutes,servings,description,ingredients,steps,photo_path'
    ).in('id', cloudIds.slice(offset, offset + 100));
    if (error) throw error;
    recipes.push(...((data ?? []) as CloudRow[]).map(fromCloud));
  }
  return recipes;
}
