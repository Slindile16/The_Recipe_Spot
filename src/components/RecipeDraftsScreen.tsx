import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { supabase } from '../lib/supabase';
import { deleteRecipeDraft, recipeDraftStore } from '../lib/draftStorage';
import { createDraftId, type RecipeDraft } from '../lib/recipeDrafts';
import { publishCommunityRecipe } from '../lib/communityRecipes';
import PublishRecipeForm from './PublishRecipeForm';
import DeleteConfirmation from './DeleteConfirmation';
import RecipePhoto from './RecipePhoto';

export default function RecipeDraftsScreen() {
  const router = useRouter();
  const [drafts, setDrafts] = useState<RecipeDraft[]>([]);
  const [selected, setSelected] = useState<RecipeDraft | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    let changed = false;
    void supabase.auth.getSession().then(({ data }) => { if (active && !changed) setSignedIn(!!data.session?.user); })
      .catch(() => { if (active && !changed) setSignedIn(false); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      changed = true; if (active) setSignedIn(!!session?.user);
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);
  useFocusEffect(useCallback(() => {
    let active = true;
    void recipeDraftStore.list().then(items => {
      if (active) { setDrafts(items); setError(''); }
    }).catch(() => { if (active) setError('Could not load drafts from this device. Please retry.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  // Saving or deleting a draft refreshes the list without a network request.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, selected]));
  const openProfile = () => router.push('/profile');

  if (selected) return <PublishRecipeForm key={selected.id} initialDraft={selected} signedIn={signedIn}
    onClose={() => setSelected(null)} onDraftSaved={() => { setSelected(null); setNotice('Draft saved on this device.'); }}
    onSignIn={openProfile} onReviewRecipes={openProfile}
    onPublish={publishCommunityRecipe}
    onPublished={() => {
      setSelected(null); setNotice('Your recipe is ready for the community!');
      setDrafts(current => current.filter(draft => draft.id !== selected.id));
    }} />;

  return <SafeAreaView style={styles.root}><ScrollView contentContainerStyle={styles.page}>
    <Pressable accessibilityRole="button" style={styles.back} onPress={() => router.canGoBack() ? router.back() : router.replace('/')}>
      <Text style={styles.link}>‹ Back</Text>
    </Pressable>
    <Text style={styles.eyebrow}>A LITTLE SOMETHING FOR LATER</Text>
    <Text accessibilityRole="header" style={styles.title}>Recipe drafts</Text>
    <Text style={styles.description}>Only on this device. Nothing is shared until you publish. Drafts are available to anyone using this app on this device and are not synced to your account.</Text>
    <Pressable accessibilityRole="button" style={styles.primary} onPress={() => {
      setNotice(''); setSelected({ id: createDraftId(), name: '', author: '', category: 'Meals', description: '',
        minutes: '', servings: '', ingredients: '', steps: '', updatedAt: new Date().toISOString() });
    }}><Text style={styles.primaryText}>＋ New draft</Text></Pressable>
    {!!notice && <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
    {loading && <ActivityIndicator color="#875244" accessibilityLabel="Loading drafts" />}
    {!!error && <><Text accessibilityRole="alert" style={styles.error}>{error}</Text>
      <Pressable accessibilityRole="button" style={styles.back} onPress={() => setRevision(value => value + 1)}><Text style={styles.link}>Retry loading drafts</Text></Pressable></>}
    {!loading && !error && drafts.length === 0 && <View style={styles.card}>
      <Text style={styles.name}>Your next great recipe starts here.</Text>
      <Text style={styles.description}>Save a few ingredients, a photo or a whole recipe. Come back and finish it whenever you’re ready—even offline.</Text>
    </View>}
    {drafts.map(draft => <View key={draft.id} style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Continue draft ${draft.name.trim() || 'Untitled recipe'}`}
        style={styles.row} onPress={() => { setNotice(''); setSelected(draft); }}>
        {draft.photoUri && <RecipePhoto uri={draft.photoUri} style={styles.photo} />}
        <View style={styles.copy}>
          <Text style={styles.name}>{draft.name.trim() || 'Untitled recipe'}</Text>
          <Text style={styles.meta}>{draft.category} · Saved {new Date(draft.updatedAt).toLocaleDateString()}</Text>
          <Text style={styles.link}>Continue writing →</Text>
        </View>
      </Pressable>
      {draft.publishAttempt && <Text style={styles.error}>Previous sharing wasn’t confirmed. Check My Recipes before another attempt.</Text>}
      <DeleteConfirmation label={`Delete draft ${draft.name.trim() || 'Untitled recipe'}`}
        description="This removes the unfinished recipe and its draft photo from this device."
        onDelete={async () => { await deleteRecipeDraft(draft.id); setDrafts(current => current.filter(item => item.id !== draft.id)); }} />
    </View>)}
  </ScrollView></SafeAreaView>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFF9F5' }, page: { padding: 20, paddingBottom: 80, maxWidth: 720, width: '100%', alignSelf: 'center' },
  back: { paddingVertical: 14, minHeight: 44 }, link: { color: '#875244', fontWeight: '700', fontSize: 13 },
  eyebrow: { color: '#627C52', fontSize: 10, letterSpacing: 1.1, fontWeight: '800', marginTop: 18 },
  title: { color: '#372A25', fontSize: 30, fontWeight: '800', marginVertical: 12 },
  description: { color: '#765D51', fontSize: 13, lineHeight: 21, marginVertical: 10 },
  primary: { backgroundColor: '#875244', padding: 16, borderRadius: 15, alignItems: 'center', marginVertical: 14 },
  primaryText: { color: '#FFF', fontWeight: '800', fontSize: 14 },
  card: { padding: 16, backgroundColor: '#FFF', borderRadius: 18, borderWidth: 1, borderColor: '#EDE1DA', marginTop: 14 },
  row: { flexDirection: 'row', gap: 14, paddingVertical: 8 }, copy: { flex: 1, gap: 10, justifyContent: 'center' },
  photo: { width: 80, height: 80, borderRadius: 12 }, name: { color: '#372A25', fontWeight: '800', fontSize: 17 },
  meta: { color: '#8C7870', fontSize: 12 }, error: { color: '#9E2E2E', fontSize: 13, lineHeight: 20, marginTop: 12 },
  notice: { color: '#345C37', padding: 14, backgroundColor: '#E0EEDB', borderRadius: 12, lineHeight: 20 },
});
