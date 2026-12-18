import { supabase } from './supabase';

export async function reportContent(reason: string, target: { recipeId?: number; cookId?: string; messageId?: number }) {
  if (!supabase) throw new Error('Sign in to report content.');
  const { error } = await supabase.rpc('report_content', {
    p_reason: reason.trim(), p_recipe: target.recipeId ? -target.recipeId : null,
    p_cook: target.cookId ?? null, p_message: target.messageId ?? null,
  });
  if (error) throw new Error('Could not submit your report. Check your connection or try again later.');
}

export async function setCookBlocked(cookId: string, blocked: boolean) {
  if (!supabase) throw new Error('Sign in to manage blocked cooks.');
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error('Sign in to manage blocked cooks.');
  const { error } = blocked
    ? await supabase.from('cook_blocks').insert({ blocked_id: cookId })
    : await supabase.from('cook_blocks').delete().eq('blocker_id', user.id).eq('blocked_id', cookId);
  if (error && !(blocked && error.code === '23505')) throw new Error('Could not update your blocked cooks.');
}
