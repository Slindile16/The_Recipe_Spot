import { createClient } from 'npm:@supabase/supabase-js@2';
import { createKitchenAssistantHandler } from './handler.ts';

Deno.serve(createKitchenAssistantHandler({
  env: name => Deno.env.get(name),
  client: token => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: 'Bearer ' + token } },
    auth: { persistSession: false, autoRefreshToken: false },
  }),
  fetch,
}));
