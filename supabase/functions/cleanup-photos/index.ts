import { createClient } from 'npm:@supabase/supabase-js@2';
import { createPhotoCleanupHandler } from './handler.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
Deno.serve(createPhotoCleanupHandler({
  secret: () => Deno.env.get('PHOTO_CLEANUP_SECRET'),
  jobs: async before => {
    const { data, error } = await admin.from('photo_cleanup_queue').select('id,bucket,path')
      .lt('created_at', before).order('id').limit(100);
    if (error) throw error;
    return data ?? [];
  },
  referenced: async (bucket, path) => {
    const table = bucket === 'avatars' ? 'profiles' : 'recipes';
    const column = bucket === 'avatars' ? 'avatar_path' : 'photo_path';
    const { data, error } = await admin.from(table).select('id').eq(column, path).limit(1);
    if (error) throw error;
    return !!data?.length;
  },
  remove: async (bucket, path) => {
    const { error } = await admin.storage.from(bucket).remove([path]);
    return !error;
  },
  finish: async id => {
    const { error } = await admin.from('photo_cleanup_queue').delete().eq('id', id);
    if (error) throw error;
  },
}));
