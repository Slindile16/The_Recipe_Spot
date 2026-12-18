import { createClient } from 'npm:@supabase/supabase-js@2';
import { createDeleteAccountHandler } from './handler.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const options = { auth: { persistSession: false, autoRefreshToken: false } };
// The service key exists only in the Edge Function environment.
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, options);
Deno.serve(createDeleteAccountHandler({
  verify: async token => {
    const { data, error } = await admin.auth.getUser(token);
    return error ? null : data.user;
  },
  reauthenticate: async (email, password) => {
    const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, options);
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) return null;
    // Dispose of the temporary verification session without affecting other devices.
    const id = data.user?.id ?? null;
    await client.auth.signOut({ scope: 'local' });
    return id;
  },
  purgePhotos: async userId => {
    for (const bucket of ['avatars', 'recipe-photos']) {
      // Remove each page before reading again, avoiding offset skips during deletion.
      while (true) {
        const { data, error } = await admin.storage.from(bucket).list(userId, { limit: 100 });
        if (error) throw error;
        if (!data?.length) break;
        // App uploads are flat user-ID folders. Refuse unexpected nested folders.
        if (data.some(file => !file.id)) throw new Error('Unexpected photo folder');
        const { error: removeError } = await admin.storage.from(bucket).remove(data.map(file => `${userId}/${file.name}`));
        if (removeError) throw removeError;
      }
    }
  },
  deleteUser: async userId => {
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) throw error;
  },
}));
