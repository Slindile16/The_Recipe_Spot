import * as Network from 'expo-network';
import { checkRecipeConnection, RecipeConnectionError } from './recipeConnection';

export async function ensureRecipeConnection(): Promise<void> {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new RecipeConnectionError('configuration');
  await checkRecipeConnection({
    network: async () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([Network.getNetworkStateAsync(), new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => reject(new Error('Network state unavailable')), 3000);
        })]);
      } finally { clearTimeout(timer); }
    },
    probe: async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(`${url}/rest/v1/recipes?select=id&limit=0`, {
          headers: { apikey: key }, signal: controller.signal,
        });
        await response.body?.cancel();
        return { ok: response.ok, status: response.status };
      } finally { clearTimeout(timer); }
    },
  });
}
