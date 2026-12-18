import type { RecipeCategory } from '../components/PublishRecipeForm';

export type RecipeDraft = {
  id: string;
  name: string; author: string; category: RecipeCategory; description: string;
  minutes: string; servings: string; ingredients: string; steps: string;
  photoUri?: string;
  photoDetails?: { width: number; height: number; mimeType?: string };
  source?: { name: string; author: string };
  updatedAt: string;
  publishAttempt?: 'pending';
  publishedRecipeId?: number;
};
type DraftStorage = {
  getAllKeys: () => Promise<readonly string[]>;
  multiGet: (keys: readonly string[]) => Promise<readonly (readonly [string, string | null])[]>;
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<unknown>;
  removeItem: (key: string) => Promise<unknown>;
};
const PREFIX = '@recipe_spot/drafts/v1/';
const isId = (id: string) => /^draft-[a-z0-9-]{1,80}$/.test(id);
export const createDraftId = () => `draft-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

function decode(raw: string): RecipeDraft {
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== 'object') throw new Error('This draft could not be read.');
  const draft = value as RecipeDraft;
  if (typeof draft.id !== 'string' || !isId(draft.id) ||
    !['Baking','Meals','Traditional','Desserts'].includes(draft.category) ||
    !['name','author','description','minutes','servings','ingredients','steps','updatedAt'].every(key =>
      typeof (draft as unknown as Record<string, unknown>)[key] === 'string') ||
    (draft.photoUri !== undefined && typeof draft.photoUri !== 'string') ||
    (draft.photoDetails !== undefined && (!Number.isFinite(draft.photoDetails?.width) ||
      !Number.isFinite(draft.photoDetails?.height) || draft.photoDetails.width < 0 || draft.photoDetails.height < 0 ||
      (draft.photoDetails.mimeType !== undefined && typeof draft.photoDetails.mimeType !== 'string'))) ||
    (draft.source !== undefined && (typeof draft.source?.name !== 'string' || typeof draft.source?.author !== 'string')) ||
    (draft.publishAttempt !== undefined && draft.publishAttempt !== 'pending') ||
    !Number.isFinite(Date.parse(draft.updatedAt)) ||
    (draft.publishedRecipeId !== undefined && !Number.isSafeInteger(draft.publishedRecipeId))) {
    throw new Error('This draft could not be read.');
  }
  return draft;
}

/** Separate records prevent saving one draft from replacing another draft's data. */
export function createRecipeDraftStore(storage: DraftStorage) {
  const key = (id: string) => {
    if (!isId(id)) throw new Error('Invalid draft.');
    return PREFIX + id;
  };
  return {
    async list(): Promise<RecipeDraft[]> {
      const keys = (await storage.getAllKeys()).filter(item => item.startsWith(PREFIX));
      const values = await storage.multiGet(keys);
      return values.flatMap(([storedKey, raw]) => {
        if (!raw) return [];
        const draft = decode(raw);
        if (key(draft.id) !== storedKey) throw new Error('This draft could not be read.');
        return draft.publishedRecipeId === undefined ? [draft] : [];
      }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async get(id: string): Promise<RecipeDraft | null> {
      const raw = await storage.getItem(key(id));
      if (!raw) return null;
      const draft = decode(raw);
      if (draft.id !== id) throw new Error('This draft could not be read.');
      return draft;
    },
    async save(draft: RecipeDraft): Promise<void> {
      const raw = JSON.stringify(draft);
      decode(raw);
      await storage.setItem(key(draft.id), raw);
    },
    async remove(id: string): Promise<void> { await storage.removeItem(key(id)); },
  };
}
