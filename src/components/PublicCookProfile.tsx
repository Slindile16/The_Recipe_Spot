import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isAuthConfigured, readProfile, supabase, type CookProfile } from '../lib/supabase';
import { loadMyCommunityRecipes, type CommunityRecipe } from '../lib/communityRecipes';
import RecipePhoto from './RecipePhoto';
import FullPhotoViewer from './FullPhotoViewer';
import BlockCook from './BlockCook';
import ReportContent from './ReportContent';

type Props = { cookId: string; fallbackName?: string };
type ProfileResult = {
  cookId: string; version: number; profile: CookProfile | null; recipes: CommunityRecipe[] | null;
  profileError: string; recipesError: string;
};

export default function PublicCookProfile({ cookId, fallbackName }: Props) {
  const router = useRouter();
  const [result, setResult] = useState<ProfileResult | null>(null);
  const [retry, setRetry] = useState(0);
  const [account, setAccount] = useState<{ id: string | null; ready: boolean }>({ id: null, ready: !isAuthConfigured });
  const [follow, setFollow] = useState<{ accountId: string; cookId: string; following: boolean; blocked: boolean; error: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const data = result?.cookId === cookId && result.version === retry ? result : null;
  const name = data?.profile?.full_name.trim() || fallbackName?.trim() || 'Community cook';
  const avatar = data?.profile?.avatar_path && supabase
    ? supabase.storage.from('avatars').getPublicUrl(data.profile.avatar_path).data.publicUrl
    : null;
  const initials = name.split(/\s+/).slice(0, 2).map(word => [...word][0]).join('').toUpperCase();
  const currentFollow = follow?.accountId === account.id && follow.cookId === cookId ? follow : null;

  useFocusEffect(useCallback(() => {
    let active = true;
    const load = async () => {
      if (!supabase) {
        if (active) setResult({ cookId, version: retry, profile: null, recipes: null,
          profileError: 'Could not load this cook’s profile.', recipesError: 'Online recipes are unavailable right now.' });
        return;
      }
      const [profile, recipes] = await Promise.allSettled([readProfile(cookId), loadMyCommunityRecipes(cookId)]);
      if (active) setResult({
        cookId, version: retry,
        profile: profile.status === 'fulfilled' ? profile.value : null,
        recipes: recipes.status === 'fulfilled' ? recipes.value : null,
        profileError: profile.status === 'rejected' ? 'Could not load this cook’s profile.'
          : profile.value ? '' : 'This cook’s profile is no longer available.',
        recipesError: recipes.status === 'rejected' ? 'Could not load published recipes.' : '',
      });
    };
    void load();
    return () => { active = false; };
  }, [cookId, retry]));

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let active = true;
    let changed = false;
    void client.auth.getSession().then(({ data }) => {
      if (active && !changed) setAccount({ id: data.session?.user.id ?? null, ready: true });
    }).catch(() => {
      if (active && !changed) setAccount({ id: null, ready: true });
    });
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      changed = true;
      if (active) setAccount({ id: session?.user.id ?? null, ready: true });
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    const client = supabase;
    const accountId = account.id;
    if (!client || !accountId || accountId === cookId) return;
    let active = true;
    void Promise.all([
      client.from('cook_follows').select('cook_id').eq('follower_id', accountId).eq('cook_id', cookId).maybeSingle(),
      client.rpc('is_cook_blocked', { p_cook: cookId }),
    ]).then(([following, blocked]) => {
      if (active) setFollow({ accountId, cookId, following: !!following.data, blocked: !!blocked.data,
        error: following.error || blocked.error ? 'Could not load contact status. Try again.' : '' });
    });
    return () => { active = false; };
  }, [account.id, cookId, retry]);

  const toggleFollow = async () => {
    const client = supabase;
    const accountId = account.id;
    if (!accountId) { router.push('/profile'); return; }
    if (!client || !currentFollow || currentFollow.error || currentFollow.blocked || pending.current) return;
    pending.current = true;
    setBusy(true);
    const wasFollowing = currentFollow.following;
    try {
      const { error } = wasFollowing
        ? await client.from('cook_follows').delete().eq('follower_id', accountId).eq('cook_id', cookId)
        : await client.from('cook_follows').insert({ follower_id: accountId, cook_id: cookId });
      if (error && (wasFollowing || error.code !== '23505')) throw error;
      setFollow({ accountId, cookId, following: !wasFollowing, blocked: false, error: '' });
    } catch {
      setFollow({ accountId, cookId, following: wasFollowing, blocked: false, error: 'Could not update your follow. Try again.' });
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.page}>
        <Pressable accessibilityRole="button" style={styles.back} onPress={() => router.canGoBack() ? router.back() : router.replace('/')}>
          <Text style={styles.link}>‹ Back</Text>
        </Pressable>
        <View style={styles.identity}>
          <Text accessibilityRole="header" style={styles.name}>{name}</Text>
          <View style={styles.avatar}>
            {avatar ? <RecipePhoto uri={avatar} style={styles.avatarImage} label={`Profile picture of ${name}`}
              onPress={() => setPhoto(avatar)} />
              : <Text accessibilityLabel={`No profile picture for ${name}`} style={styles.initials}>{initials}</Text>}
          </View>
          {!data ? <View accessibilityLiveRegion="polite" style={styles.loading}>
            <ActivityIndicator color="#875244" /><Text style={styles.muted}>Loading profile…</Text>
          </View> : <>
            {!!data.profileError && <Text accessibilityRole="alert" style={styles.error}>{data.profileError}</Text>}
            {!!data.profile && <Text style={[styles.bio, !data.profile.bio.trim() && styles.muted]}>
              {data.profile.bio.trim() || 'This cook hasn’t added a bio yet.'}
            </Text>}
          </>}
        </View>

        {account.id !== cookId && <View style={styles.actions}>
          <Pressable accessibilityRole="button" accessibilityLabel={currentFollow?.following ? `Unfollow ${name}` : `Follow ${name}`}
            disabled={!account.ready || busy || (!!account.id && (!currentFollow || !!currentFollow.error || currentFollow.blocked))}
            style={[styles.primary, (!account.ready || busy || (!!account.id && (!currentFollow || !!currentFollow.error || currentFollow.blocked))) && styles.disabled]}
            onPress={() => void toggleFollow()}>
            <Text style={styles.primaryText}>{busy ? 'Updating…' : !account.id ? 'Sign in to follow' : currentFollow?.blocked ? 'Contact unavailable' : currentFollow?.following ? 'Unfollow' : 'Follow'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={[styles.secondary, !!currentFollow?.blocked && styles.disabled]}
            disabled={!account.ready || (!!account.id && (!currentFollow || !!currentFollow.error || currentFollow.blocked))} onPress={() => {
            if (account.id) router.push({ pathname: '/social', params: { cookId, name } });
            else router.push('/profile');
          }}><Text style={styles.link}>{account.id ? 'Message' : 'Sign in to message'}</Text></Pressable>
        </View>}
        {!!currentFollow?.error && <Text accessibilityRole="alert" style={styles.error}>{currentFollow.error}</Text>}
        {account.id && account.id !== cookId && <>
          <BlockCook key={`${account.id}/${cookId}`} cookId={cookId} accountId={account.id} onChange={() => setRetry(v => v + 1)} />
          <ReportContent key={'report-' + cookId} cookId={cookId} />
        </>}
        {(!!data?.profileError || !!data?.recipesError || !!currentFollow?.error) &&
          <Pressable accessibilityRole="button" style={styles.retry} onPress={() => setRetry(version => version + 1)}>
            <Text style={styles.link}>Try again</Text>
          </Pressable>}

        <View style={styles.recipesHeading}>
          <Text accessibilityRole="header" style={styles.section}>Published recipes</Text>
          {data?.recipes && <Text style={styles.muted}>{data.recipes.length}</Text>}
        </View>
        {!data && <Text style={styles.muted}>Loading recipes…</Text>}
        {!!data?.recipesError && <Text accessibilityRole="alert" style={styles.error}>{data.recipesError}</Text>}
        {data?.recipes?.length === 0 && <View style={styles.empty}>
          <Text style={styles.muted}>No published recipes yet.</Text>
        </View>}
        {data?.recipes?.map(recipe => <Pressable key={recipe.id} accessibilityRole="button"
          accessibilityLabel={`Open ${recipe.name}`} style={styles.recipe}
          onPress={() => router.push({ pathname: '/', params: { recipeId: String(recipe.id) } })}>
          <View style={[styles.thumbnail, { backgroundColor: recipe.color }]}>
            {recipe.photoUri ? <RecipePhoto uri={recipe.photoUri} style={styles.recipeImage} label={recipe.name} />
              : <Text style={styles.emoji}>{recipe.emoji}</Text>}
          </View>
          <View style={styles.recipeBody}>
            <Text style={styles.recipeName}>{recipe.name}</Text>
            <Text style={styles.muted}>{recipe.category} · {recipe.minutes} min · {recipe.servings} servings</Text>
            <Text numberOfLines={2} style={styles.description}>{recipe.description}</Text>
            <Text style={styles.link}>View recipe ›</Text>
          </View>
        </Pressable>)}
      </ScrollView>
      <FullPhotoViewer uri={photo} onClose={() => setPhoto(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFF9F5' },
  page: { padding: 20, paddingBottom: 80, width: '100%', maxWidth: 720, alignSelf: 'center' },
  back: { alignSelf: 'flex-start', paddingVertical: 12, marginBottom: 16 },
  link: { color: '#875244', fontSize: 14, fontWeight: '700' },
  identity: { alignItems: 'center', gap: 18, paddingVertical: 18, paddingHorizontal: 16,
    backgroundColor: '#FFF', borderWidth: 1, borderColor: '#EDE1DA', borderRadius: 22 },
  name: { color: '#372A25', fontSize: 28, fontWeight: '800', textAlign: 'center' },
  avatar: { width: 112, height: 112, borderRadius: 56, overflow: 'hidden', backgroundColor: '#F1E7E0', justifyContent: 'center', alignItems: 'center' },
  avatarImage: { width: 112, height: 112 },
  initials: { fontSize: 36, fontWeight: '800', color: '#875244' },
  bio: { color: '#59453C', fontSize: 15, lineHeight: 23, textAlign: 'center' },
  muted: { color: '#765D51', fontSize: 13, lineHeight: 20 },
  loading: { gap: 8, alignItems: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 18, marginBottom: 12 },
  primary: { backgroundColor: '#875244', borderRadius: 13, padding: 15, alignItems: 'center', flexGrow: 1, minWidth: 120 },
  primaryText: { color: '#FFF', fontWeight: '800', fontSize: 14 },
  secondary: { backgroundColor: '#F1E7E0', borderRadius: 13, padding: 15, alignItems: 'center', flexGrow: 1, minWidth: 120 },
  disabled: { opacity: 0.5 },
  error: { color: '#9B3434', fontSize: 13, lineHeight: 20, marginVertical: 8 },
  retry: { alignSelf: 'flex-start', paddingVertical: 14 },
  recipesHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 28, marginBottom: 16 },
  section: { color: '#372A25', fontSize: 21, fontWeight: '800' },
  recipe: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: '#FFF', borderWidth: 1, borderColor: '#EDE1DA', borderRadius: 16, overflow: 'hidden', marginBottom: 14 },
  thumbnail: { width: 100, minHeight: 132, alignItems: 'center', justifyContent: 'center' },
  recipeImage: { width: 100, height: '100%', minHeight: 132 },
  emoji: { fontSize: 40 },
  recipeBody: { flex: 1, minWidth: 140, padding: 14, gap: 6 },
  recipeName: { color: '#372A25', fontWeight: '800', fontSize: 16 },
  description: { color: '#59453C', fontSize: 13, lineHeight: 19 },
  empty: { padding: 22, backgroundColor: '#F1E7E0', borderRadius: 14 },
});
