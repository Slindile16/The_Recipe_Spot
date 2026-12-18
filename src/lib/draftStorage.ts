import AsyncStorage from '@react-native-async-storage/async-storage';
import { createRecipeDraftStore } from './recipeDrafts';
import { removeKeptRecipePhoto } from './recipePhotoStorage';

export const recipeDraftStore = createRecipeDraftStore(AsyncStorage);

export async function deleteRecipeDraft(id: string): Promise<void> {
  const draft = await recipeDraftStore.get(id);
  await recipeDraftStore.remove(id);
  if (draft?.photoUri) await removeKeptRecipePhoto(draft.photoUri);
}
