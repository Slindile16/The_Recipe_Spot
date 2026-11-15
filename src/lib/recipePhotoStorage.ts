import { Platform } from 'react-native';
import type { ImagePickerAsset } from 'expo-image-picker';

/**
 * Persist a picked photo before saving a recipe.
 *
 * Native: copy out of the image picker's temporary cache into this app's
 * documents directory.
 * Web: use a small JPEG data URI. Browser-local storage is limited.
 */
export async function keepRecipePhoto(asset: ImagePickerAsset): Promise<string> {
  if (Platform.OS === 'web') {
    if (!asset.base64) {
      throw new Error('Could not save that photo in this browser. Try another image.');
    }
    const uri = 'data:image/jpeg;base64,' + asset.base64;
    if (uri.length > 900_000) {
      throw new Error('That photo is too large for this demo. Try a smaller photo, or remove it.');
    }
    return uri;
  }

  const { Directory, File, Paths } = await import('expo-file-system');
  const folder = new Directory(Paths.document, 'recipe-spot-photos');
  folder.create({ idempotent: true, intermediates: true });

  const mime = asset.mimeType ?? '';
  const extension = mime === 'image/png' ? 'png'
    : mime === 'image/webp' ? 'webp'
    : mime === 'image/heic' ? 'heic'
    : 'jpg';
  const dest = new File(
    folder,
    'recipe-' + Date.now() + '-' + Math.random().toString(36).slice(2, 9) + '.' + extension,
  );
  const original = new File(asset.uri);
  await original.copy(dest);
  return dest.uri;
}
