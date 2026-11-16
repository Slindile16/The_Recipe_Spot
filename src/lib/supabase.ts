import 'react-native-url-polyfill/auto';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// Do not initialize a client with placeholder or unrelated-project credentials.
export const isAuthConfigured = Boolean(url && key && /^https:\/\/.+\.supabase\.co$/.test(url));

// Expo Router also renders web pages on the server, where window/localStorage do not exist.
// Do not create a Supabase Auth client during server-side rendering: its session
// initialization would try to read browser storage and crash with window undefined.
const canInitializeAuth = Platform.OS !== 'web' || typeof window !== 'undefined';

export const supabase = isAuthConfigured && canInitializeAuth
  ? createClient(url!, key!, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', state => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

export type CookProfile = {
  id: string;
  full_name: string;
  bio: string;
  avatar_path: string | null;
  updated_at: string;
};

export async function readProfile(userId: string): Promise<CookProfile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('profiles').select('id, full_name, bio, avatar_path, updated_at').eq('id', userId).maybeSingle();
  if (error) throw error;
  return data as CookProfile | null;
}

export async function publicAvatarUrl(path: string): Promise<string | null> {
  if (!supabase) return null;
  const { data } = supabase.storage.from('avatars').getPublicUrl(path);
  return data.publicUrl ?? null;
}
