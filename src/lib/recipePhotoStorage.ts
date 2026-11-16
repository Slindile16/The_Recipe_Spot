import { Platform } from 'react-native';
import type { ImagePickerAsset } from 'expo-image-picker';

const DATABASE = 'the-recipe-spot-photos';
const STORE = 'photos';
const URI_PREFIX = 'recipe-photo-idb:';

function openPhotoDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Photo storage is unavailable in this browser.'));
      return;
    }
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Unable to open photo storage.'));
  });
}

export function isBrowserStoredPhoto(uri: string): boolean {
  return uri.startsWith(URI_PREFIX);
}

/** Return a temporary object URL to display the photo; the caller must revoke it. */
export async function loadBrowserPhoto(uri: string): Promise<string> {
  if (!isBrowserStoredPhoto(uri)) return uri;
  const db = await openPhotoDatabase();
  try {
    const key = uri.slice(URI_PREFIX.length);
    const blob = await new Promise<Blob | undefined>((resolve, reject) => {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      request.onsuccess = () => resolve(request.result as Blob | undefined);
      request.onerror = () => reject(request.error ?? new Error('Unable to read photo.'));
    });
    if (!blob) throw new Error('This photo is no longer available in browser storage.');
    return URL.createObjectURL(blob);
  } finally {
    db.close();
  }
}

async function saveBrowserPhoto(uri: string): Promise<string> {
  const blob = await fetch(uri).then(response => {
    if (!response.ok) throw new Error('Could not read the selected image.');
    return response.blob();
  });
  const id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 11);
  const db = await openPhotoDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readwrite');
      const request = transaction.objectStore(STORE).put(blob, id);
      request.onerror = () => reject(request.error ?? new Error('Unable to save photo.'));
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Unable to save photo.'));
      transaction.onabort = () => reject(transaction.error ?? new Error('Photo save cancelled.'));
    });
    return URI_PREFIX + id;
  } catch {
    throw new Error('Your browser could not store that photo. Check free storage space and browser privacy settings.');
  } finally {
    db.close();
  }
}

/**
 * Keep the original picked image for this device.
 * There is no arbitrary app-defined image-size limit. Actual free space and
 * browser quota still apply. Browser photos go into IndexedDB as Blobs, not
 * AsyncStorage, to avoid large base64 JSON records.
 */
export async function keepRecipePhoto(asset: ImagePickerAsset): Promise<string> {
  if (Platform.OS === 'web') return saveBrowserPhoto(asset.uri);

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
