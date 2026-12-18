import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import RecipeVersions from './RecipeVersions';
import IngredientSwap from './IngredientSwap';
import ExplainRecipeStep from './ExplainRecipeStep';
import FixRecipe from './FixRecipe';
import MyCookbook from './MyCookbook';
import { supabase, readProfile } from '../lib/supabase';
import RecipePhoto from './RecipePhoto';
import FullPhotoViewer from './FullPhotoViewer';
import { loadSavedRecipeIds, saveSavedRecipeIds, loadAccountBookmarks, addAccountBookmarks, removeAccountBookmark } from '../lib/cookbookStorage';
import PublishRecipeForm, { type PublishedRecipe } from './PublishRecipeForm';
import { loadPublishedRecipes } from '../lib/recipeStorage';
import { COMMUNITY_PAGE_SIZE, loadCommunityRecipe, loadCommunityRecipes, loadBookmarkedCommunityRecipes, publishCommunityRecipe, type CommunityRecipe } from '../lib/communityRecipes';
import ReportContent from './ReportContent';
import SteamingPot from './SteamingPot';
import type { ImagePickerAsset } from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  FlatList, Image, Modal, Pressable, ScrollView, StatusBar,
  StyleSheet, Text, TextInput, View,
} from 'react-native';

type Category = 'All' | 'Baking' | 'Meals' | 'Traditional' | 'Desserts';
type Recipe = {
  id: number; name: string; author: string; category: Exclude<Category,'All'>;
  minutes: number; emoji: string; color: string; description: string;
  servings: number; ingredients: string[]; steps: string[];
  photoUri?: string;
};

const CATEGORIES: Category[] = ['All','Baking','Meals','Traditional','Desserts'];

const knownDishes = ['Amagwinya', 'Creamy Spinach', 'Malva Pudding', 'Peppermint Crisp Tart'];
const normalizeDishName = (name: string) =>
  name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function getDishName(recipe: Recipe) {
  const name = normalizeDishName(recipe.name);
  return knownDishes.find(dish => ` ${name} `.includes(` ${normalizeDishName(dish)} `)) ?? recipe.name;
}

const getDishKey = (recipe: Recipe) => normalizeDishName(getDishName(recipe));

export default function RecipeSpotHome() {
  const router = useRouter();
  const { recipeId } = useLocalSearchParams<{ recipeId?: string }>();
  const [recipeLinkError, setRecipeLinkError] = useState('');
  const [recipeLinkLoading, setRecipeLinkLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<Category>('All');
  const [selected, setSelected] = useState<Recipe | null>(null);
  const [localSaved, setLocalSaved] = useState<number[]>([]);
  const [step, setStep] = useState<number | null>(null);
  const [published, setPublished] = useState<Recipe[]>([]);
  const [community, setCommunity] = useState<CommunityRecipe[]>([]);
  const [communityError, setCommunityError] = useState('');
  const [hasMoreCommunity, setHasMoreCommunity] = useState(false);
  const [loadingCommunity, setLoadingCommunity] = useState(false);
  const [communityRetry, setCommunityRetry] = useState(0);
  const communityRequest = useRef(0);
  const morePending = useRef(false);
  const [signedIn, setSignedIn] = useState(false);
  const [signedInUserId, setSignedInUserId] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [versionSource, setVersionSource] = useState<Recipe | null>(null);
  const [cookName, setCookName] = useState('');
  const [cookbookOpen, setCookbookOpen] = useState(false);
  const [headerAvatar, setHeaderAvatar] = useState<string | null>(null);
  const [viewingPhoto, setViewingPhoto] = useState<string | null>(null);
  const bookmarkSaving = useRef(false);
  const [bookmarkError, setBookmarkError] = useState('');
  const [publishNotice, setPublishNotice] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const [storageError, setStorageError] = useState('');
  const [storageVersion, setStorageVersion] = useState(0);
  const [homeFocused, setHomeFocused] = useState(true);
  useFocusEffect(useCallback(() => {
    setHomeFocused(true);
    return () => setHomeFocused(false);
  }, []));
  useFocusEffect(useCallback(() => {
    if (typeof recipeId !== 'string') return;
    const id = Number(recipeId);
    if (!/^-\d+$/.test(recipeId) || !Number.isSafeInteger(id) || id >= 0) {
      setRecipeLinkError('This recipe link is invalid.');
      router.setParams({ recipeId: undefined });
      return;
    }
    let active = true;
    setRecipeLinkLoading(true);
    setRecipeLinkError('');
    void loadCommunityRecipe(id).then(recipe => {
      if (!active) return;
      if (recipe) { setSelected(recipe); setStep(null); }
      else setRecipeLinkError('This recipe is no longer available.');
    }).catch(() => {
      if (active) setRecipeLinkError('Could not open this recipe. Please return to the cook’s profile and try again.');
    }).finally(() => {
      if (active) { setRecipeLinkLoading(false); router.setParams({ recipeId: undefined }); }
    });
    return () => { active = false; };
  }, [recipeId, router]));
  useFocusEffect(useCallback(() => {
    let active = true;
    Promise.all([loadPublishedRecipes(), loadSavedRecipeIds()])
      .then(([recipes, bookmarked]) => {
        if (active) {
          setPublished(recipes);
          setLocalSaved(bookmarked);
          setStorageReady(true);
        }
      })
      .catch(() => {
        if (active) setStorageError('Saved recipes or bookmarks could not be loaded. Please retry.');
      });
    return () => { active = false; };
  // Reload device recipes after returning from profile edits or deletion.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageVersion]));
  useFocusEffect(useCallback(() => {
    const client = supabase;
    if (!client) return;
    let live = true;
    const refreshAvatar = async (userId?: string) => {
      if (!userId) { if (live) { setHeaderAvatar(null); setCookName(''); } return; }
      try {
        const profile = await readProfile(userId);
        if (!live) return;
        setCookName(profile?.full_name ?? '');
        if (!profile?.avatar_path) { setHeaderAvatar(null); return; }
        const { data } = client.storage.from('avatars').getPublicUrl(profile.avatar_path);
        setHeaderAvatar(data.publicUrl);
      } catch {
        if (live) { setHeaderAvatar(null); setCookName(''); }
      }
    };
    void client.auth.getSession().then(({data}) => { if (live) { setSignedIn(!!data.session?.user); setSignedInUserId(data.session?.user.id ?? null); } void refreshAvatar(data.session?.user.id); });
    const {data: {subscription}} = client.auth.onAuthStateChange((_event, session) => {
      if (live) { setSignedIn(!!session?.user); setSignedInUserId(session?.user.id ?? null); }
      void refreshAvatar(session?.user.id);
    });
    return () => { live = false; subscription.unsubscribe(); };
  }, []));

  useFocusEffect(useCallback(() => {
    if (!supabase) return;
    let active = true;
    const version = ++communityRequest.current;
    morePending.current = false;
    setLoadingCommunity(true);
    setCommunity([]);
    setHasMoreCommunity(false);
    loadCommunityRecipes().then(items => {
      if (active && version === communityRequest.current) {
        setCommunity(items); setHasMoreCommunity(items.length === COMMUNITY_PAGE_SIZE); setCommunityError('');
      }
    }).catch(() => {
      if (active) setCommunityError('Could not load online recipes. Your locally saved recipes are still available.');
    }).finally(() => { if (active && version === communityRequest.current) setLoadingCommunity(false); });
    return () => { active = false; ++communityRequest.current; };
  // Refresh when account permissions or an explicit retry change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedInUserId, communityRetry]));

  const loadMoreCommunity = async () => {
    if (morePending.current || loadingCommunity || !hasMoreCommunity || !community.length) return;
    const version = communityRequest.current;
    morePending.current = true; setLoadingCommunity(true); setCommunityError('');
    try {
      const items = await loadCommunityRecipes(community[community.length - 1].id);
      if (version !== communityRequest.current) return;
      setCommunity(current => [...current, ...items.filter(item => !current.some(existing => existing.id === item.id))]);
      setHasMoreCommunity(items.length === COMMUNITY_PAGE_SIZE);
    } catch {
      if (version === communityRequest.current) setCommunityError('Could not load more recipes. Please retry.');
    } finally {
      if (version === communityRequest.current) { morePending.current = false; setLoadingCommunity(false); }
    }
  };

  const [followingOnly, setFollowingOnly] = useState(false);
  const [follows, setFollows] = useState<{ userId: string; ids: string[] } | null>(null);
  const [followError, setFollowError] = useState('');
  const followingIds = follows && follows.userId === signedInUserId ? follows.ids : [];
  const selectedCook = selected && 'cloud' in selected ? selected as CommunityRecipe : null;

  useFocusEffect(useCallback(() => {
    if (!supabase || !signedInUserId) return;
    let active = true;
    void supabase.from('cook_follows').select('cook_id').eq('follower_id', signedInUserId)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setFollowError('Could not load followed cooks.');
        else { setFollowError(''); setFollows({ userId: signedInUserId, ids: (data ?? []).map(row => row.cook_id) }); }
      });
    return () => { active = false; };
  }, [signedInUserId]));

  const [accountCookbook, setAccountCookbook] = useState<{
    userId: string; ids: number[]; recipes: CommunityRecipe[];
  } | null>(null);
  const [bookmarkRefresh, setBookmarkRefresh] = useState(0);
  const [bookmarkLoading, setBookmarkLoading] = useState(false);
  const [bookmarkNotice, setBookmarkNotice] = useState('');
  const cloudCookbook = signedInUserId && accountCookbook?.userId === signedInUserId ? accountCookbook : null;
  const isLocalRecipe = (id: number) => id > 0;
  const saved = signedInUserId
    ? [...(cloudCookbook?.ids ?? []), ...localSaved.filter(isLocalRecipe)]
    : localSaved;
  const importable = localSaved.filter(id => !isLocalRecipe(id));

  useFocusEffect(useCallback(() => {
    if (!signedInUserId) {
      setAccountCookbook(null);
      setBookmarkLoading(false);
      return;
    }
    let active = true;
    setBookmarkLoading(true);
    setBookmarkError('');
    void loadAccountBookmarks(signedInUserId).then(async ids => {
      const recipes = await loadBookmarkedCommunityRecipes(ids);
      if (active) setAccountCookbook({ userId: signedInUserId, ids, recipes });
    }).catch(() => {
      if (active) setBookmarkError('Could not sync your cookbook.');
    }).finally(() => {
      if (active) setBookmarkLoading(false);
    });
    return () => { active = false; };
  // The counter deliberately reruns this focus subscription for Retry and Import.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedInUserId, bookmarkRefresh]));

  const allRecipes = useMemo(() => [...community, ...published], [community, published]);

  const dishGroups = useMemo(() => {
    const groups = new Map<string, Recipe[]>();
    for (const recipe of allRecipes) {
      const key = getDishKey(recipe);
      const versions = groups.get(key);
      if (versions) versions.push(recipe);
      else groups.set(key, [recipe]);
    }
    return groups;
  }, [allRecipes]);
  const results = [...dishGroups.values()].flatMap(versions => {
    const visibleVersions = followingOnly ? versions.filter(recipe =>
      community.some(item => item.id === recipe.id && followingIds.includes(item.ownerId))
    ) : versions;
    const match = visibleVersions.find(recipe =>
      (category === 'All' || recipe.category === category) &&
      (recipe.name + ' ' + recipe.author + ' ' + recipe.description).toLowerCase().includes(search.trim().toLowerCase())
    );
    return match ? [{ recipe: match, versions: visibleVersions }] : [];
  });
  const selectedVersions = selected ? dishGroups.get(getDishKey(selected)) ?? [selected] : [];

  const updateBookmarks = async (id?: number) => {
    if (!storageReady || bookmarkSaving.current || bookmarkLoading) return;
    const userId = signedInUserId;
    const useAccount = userId && (id === undefined || !isLocalRecipe(id));
    if (useAccount && !cloudCookbook) return;
    if (id === undefined && (!useAccount || !importable.length)) return;

    bookmarkSaving.current = true;
    setBookmarkError('');
    setBookmarkNotice('');
    try {
      if (useAccount) {
        if (id === undefined) {
          await addAccountBookmarks(userId, importable);
          // Clear imported entries after the upload so a later unsave stays unsaved.
          const remaining = localSaved.filter(bookmark => !importable.includes(bookmark));
          await saveSavedRecipeIds(remaining);
          setLocalSaved(remaining);
          setBookmarkNotice('Saved recipes imported.');
        } else if (saved.includes(id)) {
          await removeAccountBookmark(userId, id);
        } else {
          await addAccountBookmarks(userId, [id]);
        }
        setBookmarkRefresh(version => version + 1);
      } else if (id !== undefined) {
        const next = localSaved.includes(id) ? localSaved.filter(item => item !== id) : [...localSaved, id];
        await saveSavedRecipeIds(next);
        setLocalSaved(next);
      }
    } catch {
      setBookmarkError('Could not update your cookbook. Please try again.');
    } finally {
      bookmarkSaving.current = false;
    }
  };

  const toggleSaved = (id: number) => updateBookmarks(id);

  const openRecipe = (recipe: Recipe) => { setSelected(recipe); setStep(null); };
  const closeRecipe = () => { setSelected(null); setStep(null); };
  const openCook = (ownerId: string, name: string) => {
    closeRecipe();
    router.push({ pathname: '/cooks/[id]', params: { id: ownerId, name } });
  };
  const handlePublish = async (recipe: PublishedRecipe, asset: ImagePickerAsset | null) => {
    const savedRecipe = await publishCommunityRecipe(recipe, asset);
    setCommunity(current => [savedRecipe, ...current.filter(item => item.id !== savedRecipe.id)]);
    setPublishNotice(true);
    setCategory('All');
    setSearch('');
    return savedRecipe;
  };
  const startPublishing = () => {
    setVersionSource(null); setPublishing(true);
  };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="dark-content" />
      <FlatList data={results} keyExtractor={({ recipe }) => String(recipe.id)} numColumns={2}
        extraData={saved} columnWrapperStyle={styles.grid} keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.page} ListHeaderComponent={<>
        <View style={styles.header}>
          <Image source={require('../../assets/branding/icon.png')} style={styles.brandIcon} accessible={false} />
          <View style={styles.brandArea}>
            <Text style={styles.brand}>The Recipe Spot</Text>
            <Text style={styles.tagline}>Made with love. Shared here.</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Open inbox" style={styles.inboxButton}
            onPress={() => router.push(signedIn ? '/social' : '/profile')}>
            <Text style={styles.inboxText}>Inbox</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open my profile"
            onPress={() => router.push('/profile')}
            style={styles.avatarShortcut}
          >
            {headerAvatar
              ? <Image source={{uri: headerAvatar}} style={styles.avatarImage} />
              : <Text style={styles.avatarFallback}>{cookName.trim() ? [...cookName.trim()][0].toUpperCase() : 'You'}</Text>}
          </Pressable>
        </View>

        <View style={styles.welcomeCard}>
          <View style={styles.welcomeCopy}>
        <Text style={styles.eyebrow}>WELCOME TO YOUR KITCHEN</Text>
        <Text style={styles.hero}>What are we cooking today?</Text>
            <Text style={styles.heroDescription}>A little inspiration from South African home cooks.</Text>
          </View>
          <View style={styles.heroPot}>
            <SteamingPot size={88} active={homeFocused && !publishing && !cookbookOpen && !selected} />
          </View>
        </View>

        <View style={styles.searchBox}>
          <Text accessible={false} style={styles.searchIcon}>⌕</Text>
          <TextInput value={search} onChangeText={setSearch}
            placeholder="Find your next favourite…" returnKeyType="search"
            placeholderTextColor="#8C7870" style={styles.search} accessibilityLabel="Search recipes" />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {CATEGORIES.map(item => (
            <Pressable key={item} onPress={() => setCategory(item)} accessibilityRole="button"
              accessibilityState={{ selected: category === item }}
              style={[styles.chip, category === item && styles.chipSelected]}>
              <Text style={[styles.chipText, category === item && styles.chipTextSelected]}>{item}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.quickActions}>
          <Pressable accessibilityRole="button" style={styles.publishHomeButton} onPress={startPublishing}>
            <Text style={styles.publishHomeText}>＋ Share a recipe</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Open My Cookbook, ${saved.length} saved recipes`}
            onPress={() => { setBookmarkNotice(''); setBookmarkRefresh(version => version + 1); setCookbookOpen(true); }}
            disabled={!storageReady} style={[styles.cookbookButton, !storageReady && styles.disabledButton]}>
            <Text style={styles.cookbookButtonText}>Cookbook · {saved.length}</Text>
          </Pressable>
        </View>

        <Pressable accessibilityRole="button" style={styles.draftsShortcut} onPress={() => router.push('/drafts')}>
          <Text style={styles.draftsShortcutText}>Recipe drafts · Continue writing →</Text>
        </Pressable>

        <View style={styles.feedTabs}>
          {[false, true].map(isFollowing => (
            <Pressable key={String(isFollowing)} accessibilityRole="button"
              accessibilityState={{ selected: followingOnly === isFollowing }}
              style={[styles.feedTab, followingOnly === isFollowing && styles.feedTabSelected]}
              onPress={() => {
                if (isFollowing && !signedIn) router.push('/profile');
                else setFollowingOnly(isFollowing);
              }}>
              <Text style={[styles.feedTabText, followingOnly === isFollowing && styles.feedTabTextSelected]}>
                {isFollowing ? 'Following' : 'Discover'}
              </Text>
            </Pressable>
          ))}
        </View>
        {followingOnly && !!followError && <Text style={styles.storageErrorText}>{followError}</Text>}
        {followingOnly && !followError && followingIds.length === 0 && (
          <Text style={styles.byline}>Follow a cook from their profile to see their recipes here.</Text>
        )}
        {!!storageError && <View style={styles.storageMessage}>
          <Text style={styles.storageErrorText}>{storageError}</Text>
          <Pressable onPress={() => { setStorageReady(false); setStorageError(''); setStorageVersion(v => v + 1); }}><Text style={styles.retryText}>Retry loading</Text></Pressable>
        </View>}
        {publishNotice && <Text style={styles.publishNotice}>Your recipe is live in The Recipe Spot community and linked to your account!</Text>}
        {!!communityError && <><Text style={styles.storageErrorText}>{communityError}</Text>
          <Pressable accessibilityRole="button" style={styles.backButton} onPress={() => {
            if (community.length && hasMoreCommunity) void loadMoreCommunity();
            else setCommunityRetry(v => v + 1);
          }}><Text style={styles.backText}>Retry loading recipes</Text></Pressable></>}
        {recipeLinkLoading && <Text accessibilityLiveRegion="polite" style={styles.byline}>Opening recipe…</Text>}
        {!!recipeLinkError && <Text accessibilityRole="alert" style={styles.storageErrorText}>{recipeLinkError}</Text>}
        {!!bookmarkError && <Text style={styles.storageErrorText}>{bookmarkError}</Text>}

        <View style={styles.sectionRow}>
          <Text style={styles.section}>{followingOnly ? 'From cooks you follow' : 'From our community'}</Text>
          {results.length > 0 && <Text style={styles.count}>{results.length} {results.length === 1 ? 'recipe' : 'recipes'}</Text>}
        </View>

        {results.length === 0 && !loadingCommunity && !communityError && (
          <View style={styles.empty}>
            {allRecipes.length === 0 && !followingOnly && !search.trim() && category === 'All' ? <>
              <Text style={styles.emptyEyebrow}>THERE’S ROOM AT THE TABLE</Text>
              <Text style={styles.emptyTitle}>Every great recipe{ '\n' }starts somewhere.</Text>
              <Text style={styles.emptyDescription}>Share yours first and help fill our community cookbook.</Text>
              <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={startPublishing}>
                <Text style={styles.primaryText}>Share a recipe →</Text>
              </Pressable>
            </> : <>
              <Text style={styles.emptyTitle}>{followingOnly ? 'Something good is on its way.' : 'No recipes found'}</Text>
              <Text style={styles.emptyDescription}>{followingOnly ? 'Recipes from the cooks you follow will appear here.' : 'Try another dish or category.'}</Text>
              <Pressable accessibilityRole="button" style={styles.clearButton} onPress={() => { setSearch(''); setCategory('All'); setFollowingOnly(false); }}>
                <Text style={styles.reset}>{followingOnly ? 'Explore community recipes' : 'Clear search'}</Text>
              </Pressable>
            </>}
          </View>
        )}

        </>}
        renderItem={({ item: { recipe, versions } }) => (
            <View style={styles.card} key={recipe.id}>
              <Pressable
                onPress={() => recipe.photoUri ? setViewingPhoto(recipe.photoUri) : openRecipe(recipe)}
                accessibilityRole="button"
                accessibilityLabel={recipe.photoUri ? 'View full photo of ' + recipe.name : 'Open ' + recipe.name}
              >
                <View style={[styles.imagePlaceholder, {backgroundColor:recipe.color}]}>
                  {recipe.photoUri
                    ? <RecipePhoto uri={recipe.photoUri} style={styles.thumbnail} />
                    : <Text style={styles.foodEmoji}>{recipe.emoji}</Text>}
                </View>
              </Pressable>
              <View style={styles.cardInner}>
                <Pressable onPress={() => openRecipe(recipe)} accessibilityRole="button" accessibilityLabel={'Open recipe ' + (versions.length > 1 ? getDishName(recipe) : recipe.name)}>
                  <Text style={styles.recipeTitle} numberOfLines={2}>{versions.length > 1 ? getDishName(recipe) : recipe.name}</Text>
                </Pressable>
                  {versions.length > 1 && <Text style={styles.byline}>{versions.length} versions</Text>}
                  {'ownerId' in recipe && typeof recipe.ownerId === 'string' ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={`View cook profile for ${recipe.author}`}
                      style={styles.authorLink} onPress={() => openCook(recipe.ownerId as string, recipe.author)}>
                      <Text style={styles.authorName}>by {recipe.author} ›</Text>
                    </Pressable>
                  ) : <Text style={styles.byline}>by {recipe.author}</Text>}
                  <Text style={styles.time}>⏱ {recipe.minutes} min</Text>
              </View>
              <Pressable onPress={() => toggleSaved(recipe.id)} style={styles.heart}
                accessibilityLabel={saved.includes(recipe.id) ? 'Unsave recipe' : 'Save recipe'}>
                <Text style={styles.heartText}>{saved.includes(recipe.id) ? '♥' : '♡'}</Text>
              </Pressable>
            </View>
          )}
        ListFooterComponent={<>
        {loadingCommunity && <Text accessibilityLiveRegion="polite" style={styles.byline}>Loading recipes…</Text>}
        {hasMoreCommunity && <Pressable accessibilityRole="button" disabled={loadingCommunity}
          style={styles.secondaryButton} onPress={() => void loadMoreCommunity()}>
          <Text style={styles.secondaryText}>{loadingCommunity ? 'Loading…' : 'Load more recipes'}</Text>
        </Pressable>}
        {(search.trim() || followingOnly) && hasMoreCommunity && <Text style={styles.byline}>Filters apply to loaded recipes. Load more to search older posts.</Text>}
        <Pressable accessibilityRole="button" style={styles.assistantShortcut} onPress={() => router.push('/assistant')}>
          <View style={styles.assistantStar}><Text accessible={false} style={styles.assistantStarText}>✦</Text></View>
          <View style={styles.assistantCopy}>
            <Text style={styles.aiTitle}>A little help in the kitchen?</Text>
            <Text style={styles.aiDescription}>Ask your kitchen assistant</Text>
          </View>
          <Text accessible={false} style={styles.assistantArrow}>→</Text>
        </Pressable>
        <Text style={styles.disclaimer}>Community recipes are shared by cooks. Check ingredients, allergens and cooking guidance before preparing food.</Text>
        <Pressable accessibilityRole="button" style={styles.backButton} onPress={() => router.push('/about')}>
          <Text style={styles.backText}>Privacy, terms & support</Text>
        </Pressable>
        </>}
      />

      <Modal visible={cookbookOpen} animationType="slide" onRequestClose={() => setCookbookOpen(false)}>
        <MyCookbook
          recipes={[...allRecipes, ...(cloudCookbook?.recipes ?? []).filter(recipe => !allRecipes.some(item => item.id === recipe.id))]}
          bookmarkStatus={bookmarkLoading ? 'Syncing saved recipes…' : bookmarkError || bookmarkNotice}
          onImport={cloudCookbook && !bookmarkLoading && importable.length ? () => { void updateBookmarks(); } : undefined}
          onRetry={signedInUserId && bookmarkError ? () => setBookmarkRefresh(version => version + 1) : undefined}
          myRecipes={[...community.filter(item => item.ownerId === signedInUserId), ...published]}
          savedIds={saved}
          onClose={() => setCookbookOpen(false)}
          onOpen={recipe => {
            setCookbookOpen(false);
            openRecipe(recipe);
          }}
          onUnsave={id => { void toggleSaved(id); }}
          onViewPhoto={setViewingPhoto}
        />
      </Modal>

      <Modal visible={publishing} animationType="slide" onRequestClose={() => setPublishing(false)}>
        {publishing && <PublishRecipeForm
          sourceRecipe={versionSource ?? undefined}
          defaultAuthor={cookName}
          onClose={() => setPublishing(false)} onPublish={handlePublish}
          onPublished={recipe => { setPublishing(false); setSelected(recipe); setStep(null); }}
          signedIn={signedIn}
          onDraftSaved={() => { setPublishing(false); router.push('/drafts'); }}
          onSignIn={() => { setPublishing(false); router.push('/profile'); }}
          onReviewRecipes={() => { setPublishing(false); router.push('/profile'); }}
        />}
      </Modal>

      <Modal visible={selected !== null} animationType="slide" onRequestClose={closeRecipe}>
        {selected && (
          <SafeAreaView style={styles.root}>
            <ScrollView contentContainerStyle={styles.page}>
              <Pressable onPress={closeRecipe} style={styles.backButton}>
                <Text style={styles.backText}>‹ Back to recipes</Text>
              </Pressable>
              <View style={[styles.detailHero,{backgroundColor:selected.color}]}>
                {selected.photoUri
                  ? <RecipePhoto
                      uri={selected.photoUri} style={styles.detailPhoto}
                      onPress={() => setViewingPhoto(selected.photoUri ?? null)}
                      label={'View full photo of ' + selected.name}
                    />
                  : <Text style={styles.detailEmoji}>{selected.emoji}</Text>}
              </View>
              {!!selected.photoUri && <Text style={styles.photoTapHint}>Tap the photo to view it full size</Text>}
              <Text style={styles.detailTitle}>{selectedVersions.length > 1 ? getDishName(selected) : selected.name}</Text>
              {selectedVersions.length > 1 && (
                <>
                  <Text style={styles.section}>One dish, different versions</Text>
                  {selectedVersions.map(version => (
                    <Pressable
                      key={version.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: selected.id === version.id }}
                      onPress={() => openRecipe(version)}
                      style={[styles.chip, selected.id === version.id && styles.chipSelected]}
                    >
                      <Text style={[styles.chipText, selected.id === version.id && styles.chipTextSelected]}>
                        {version.name} · {version.author} · {version.minutes} min
                      </Text>
                    </Pressable>
                  ))}
                </>
              )}
              {selectedCook ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`View cook profile for ${selected.author}`}
                  style={styles.backButton} onPress={() => openCook(selectedCook.ownerId, selected.author)}>
                  <Text style={styles.backText}>Recipe shared by {selected.author} ›</Text>
                </Pressable>
              ) : <Text style={styles.byline}>Recipe shared by {selected.author}</Text>}
              <Text style={styles.byline}>{selected.minutes} min · {selected.servings} servings</Text>
              <Text style={styles.detailDescription}>{selected.description}</Text>
              {selectedCook && signedIn && selectedCook.ownerId !== signedInUserId &&
                <ReportContent key={'report-' + selected.id} recipeId={selected.id} />}
              {!published.some(recipe => recipe.id === selected.id) &&
                !(selectedCook !== null && selectedCook.ownerId === signedInUserId) && (
                  <RecipeVersions key={selected.id} recipeName={selected.name} onCreate={() => {
                    if (!signedIn) {
                      closeRecipe();
                      router.push('/profile');
                      return;
                    }
                    setVersionSource(selected);
                    closeRecipe();
                    setPublishing(true);
                  }} />
                )}

              {step === null ? (
                <>
                  <Text style={styles.section}>Ingredients</Text>
                  {selected.ingredients.map((ingredient, index) => (
                    <View style={styles.ingredientRow} key={index}><Text style={styles.bullet}>•</Text><Text style={styles.ingredient}>{ingredient}</Text></View>
                  ))}
                  <IngredientSwap key={`swap-${selected.id}`} recipe={selected} signedIn={signedIn} />
                  <FixRecipe key={`fix-${selected.id}`} signedIn={signedIn} />
                  <Text style={styles.section}>Method</Text>
                  {selected.steps.map((instruction, index) => (
                    <View style={styles.stepRow} key={index}>
                      <Text style={styles.stepNumber}>{index+1}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.ingredient}>{instruction}</Text>
                        <ExplainRecipeStep key={selected.id + ':' + instruction} step={instruction} signedIn={signedIn} />
                      </View>
                    </View>
                  ))}
                  <Pressable style={styles.primaryButton} onPress={() => setStep(0)}>
                    <Text style={styles.primaryText}>Cook With Me →</Text>
                  </Pressable>
                </>
              ) : (
                <View style={styles.cookCard}>
                  <Text style={styles.eyebrow}>COOK WITH ME · STEP {step+1} OF {selected.steps.length}</Text>
                  <Text style={styles.cookInstruction}>{selected.steps[step]}</Text>
                  <ExplainRecipeStep key={selected.id + ':' + step} step={selected.steps[step]} signedIn={signedIn} />
                  <FixRecipe key={`fix-${selected.id}`} signedIn={signedIn} />
                  <View style={styles.stepButtons}>
                    <Pressable onPress={() => setStep(Math.max(0,step-1))} style={styles.secondaryButton}>
                      <Text style={styles.secondaryText}>Previous</Text>
                    </Pressable>
                    <Pressable onPress={() => step === selected.steps.length-1 ? setStep(null) : setStep(step+1)}
                      style={styles.primaryButton}>
                      <Text style={styles.primaryText}>{step === selected.steps.length-1 ? 'Finish' : 'Next →'}</Text>
                    </Pressable>
                  </View>
                  <Text style={styles.disclaimer}>Check ingredient labels for allergens and follow appropriate food handling and cooking guidance.</Text>
                </View>
              )}
            </ScrollView>
          </SafeAreaView>
        )}
      </Modal>
      <FullPhotoViewer uri={viewingPhoto} onClose={() => setViewingPhoto(null)} />
    </SafeAreaView>
  );
}

const C = {background:'#FFF9F5',ink:'#372A25',accent:'#875244',muted:'#8C7870',line:'#EDE1DA',surface:'#FFFFFF'};
const styles = StyleSheet.create({
  root:{flex:1,backgroundColor:C.background},
  page:{paddingHorizontal:20,paddingTop:18,paddingBottom:65,width:'100%',maxWidth:760,alignSelf:'center'},
  header:{flexDirection:'row',alignItems:'center',gap:10,marginBottom:25},
  brandIcon:{width:38,height:38,borderRadius:13},
  brandArea:{flex:1},
  brand:{fontSize:17,fontWeight:'800',color:C.accent,letterSpacing:-0.4},
  tagline:{fontSize:10,color:C.muted,marginTop:3,lineHeight:14},
  inboxButton:{minHeight:44,justifyContent:'center',paddingHorizontal:7},
  inboxText:{color:C.accent,fontSize:12,fontWeight:'700'},
  avatarShortcut:{width:42,height:42,borderRadius:21,overflow:'hidden',backgroundColor:'#F1E7E0',borderColor:'#E3CFC1',borderWidth:1,alignItems:'center',justifyContent:'center'},
  avatarImage:{width:'100%',height:'100%'},
  avatarFallback:{fontSize:13,fontWeight:'800',color:'#875244'},
  welcomeCard:{flexDirection:'row',alignItems:'center',gap:10,backgroundColor:'#FFF0E0',borderRadius:24,padding:20,marginBottom:22},
  welcomeCopy:{flex:1},
  heroPot:{alignSelf:'center',paddingTop:12},
  eyebrow:{color:C.accent,fontSize:9,fontWeight:'800',letterSpacing:1.1,marginBottom:10},
  hero:{fontSize:30,fontWeight:'800',lineHeight:36,color:C.ink,letterSpacing:-1,marginBottom:10},
  heroDescription:{color:'#80675D',fontSize:12,lineHeight:19,maxWidth:245},
  muted:{color:C.muted,fontSize:14,lineHeight:21,marginBottom:22},
  searchBox:{flexDirection:'row',alignItems:'center',backgroundColor:C.surface,borderColor:'#E5D5CA',borderWidth:1,borderRadius:17,marginBottom:15,paddingHorizontal:15,gap:10},
  searchIcon:{fontSize:29,lineHeight:34,color:C.accent},
  search:{flex:1,paddingVertical:16,minHeight:54,fontSize:14,color:C.ink},
  section:{fontSize:19,fontWeight:'800',color:C.ink,marginBottom:14},
  chips:{gap:8,paddingBottom:2,marginBottom:18},
  chip:{backgroundColor:'#F1E7E0',paddingVertical:12,paddingHorizontal:17,borderRadius:30,minHeight:44,justifyContent:'center'},
  chipSelected:{backgroundColor:C.accent},
  chipText:{color:'#765D51',fontWeight:'600',fontSize:13},
  chipTextSelected:{color:'white'},
  assistantShortcut:{flexDirection:'row',alignItems:'center',gap:12,padding:16,borderRadius:19,backgroundColor:'#EEF1E8',marginTop:22,marginBottom:8,borderWidth:1,borderColor:'#E0E5D5'},
  assistantStar:{width:38,height:38,borderRadius:19,backgroundColor:'#E0E7D6',alignItems:'center',justifyContent:'center'},
  assistantStarText:{color:'#627C52',fontSize:23},
  assistantCopy:{flex:1},
  assistantArrow:{color:'#627C52',fontSize:22},
  aiTitle:{fontSize:13,fontWeight:'800',color:'#43583B',marginBottom:4},
  aiDescription:{color:'#65765B',lineHeight:18,fontSize:12},
  feedTabs:{flexDirection:'row',gap:24,borderBottomWidth:1,borderColor:C.line,marginBottom:22},
  feedTab:{minHeight:46,justifyContent:'center',paddingHorizontal:2,borderBottomWidth:3,borderBottomColor:'transparent'},
  feedTabSelected:{borderBottomColor:C.accent},
  feedTabText:{color:C.muted,fontSize:14,fontWeight:'600'},
  feedTabTextSelected:{color:C.accent,fontWeight:'800'},
  sectionRow:{flexDirection:'row',alignItems:'baseline',justifyContent:'space-between',gap:10},
  count:{color:C.muted,fontSize:12},
  grid:{justifyContent:'space-between'},
  card:{width:'48%',backgroundColor:C.surface,borderRadius:16,borderColor:C.line,borderWidth:1,overflow:'hidden',marginBottom:15},
  imagePlaceholder:{height:128,justifyContent:'center',alignItems:'center'},
  foodEmoji:{fontSize:57},
  thumbnail:{width:'100%',height:'100%'},
  detailPhoto:{width:'100%',height:'100%'},
  photoTapHint:{fontSize:12,color:'#875244',marginBottom:12,textAlign:'center'},
  quickActions:{flexDirection:'row',gap:10,marginBottom:18},
  draftsShortcut:{paddingVertical:12,minHeight:44,marginTop:-12,marginBottom:10},
  draftsShortcutText:{color:'#875244',fontWeight:'700',fontSize:12},
  publishHomeButton:{flex:1.25,backgroundColor:'#875244',paddingVertical:15,paddingHorizontal:10,borderRadius:15,alignItems:'center',justifyContent:'center',minHeight:50},
  publishHomeText:{fontWeight:'800',fontSize:14,color:'#FFFFFF'},
  cookbookButton:{flex:1,backgroundColor:'#F1E7E0',paddingVertical:15,paddingHorizontal:8,borderRadius:15,alignItems:'center',justifyContent:'center',minHeight:50},
  cookbookButtonText:{fontWeight:'800',fontSize:13,color:'#875244'},
  disabledButton:{opacity:0.6},
  storageMessage:{padding:12,backgroundColor:'#FCEBE7',borderRadius:12,marginBottom:15},
  storageErrorText:{color:'#9B3434',fontSize:13},
  retryText:{color:'#875244',fontWeight:'800',fontSize:13,marginTop:9},
  publishNotice:{fontSize:12,color:'#875244',marginBottom:15,lineHeight:18},
  cardInner:{padding:12,paddingBottom:15},
  recipeTitle:{fontSize:14,color:C.ink,fontWeight:'800',minHeight:36},
  byline:{color:C.muted,fontSize:12,marginTop:5},
  authorLink:{paddingVertical:10,minHeight:40,justifyContent:'center'},
  authorName:{color:C.accent,fontSize:12,fontWeight:'700'},
  time:{color:C.accent,fontSize:11,fontWeight:'700',marginTop:11},
  heart:{position:'absolute',right:8,top:8,backgroundColor:'rgba(255,255,255,.92)',borderRadius:50,width:34,height:34,alignItems:'center',justifyContent:'center'},
  heartText:{fontSize:23,color:C.accent},
  empty:{padding:26,backgroundColor:C.surface,borderRadius:22,alignItems:'center',marginBottom:8,borderWidth:1,borderColor:C.line},
  emptyEyebrow:{color:'#627C52',fontSize:9,fontWeight:'800',letterSpacing:1.5,marginBottom:13,textAlign:'center'},
  emptyTitle:{fontWeight:'800',fontSize:23,lineHeight:30,letterSpacing:-0.6,color:C.ink,textAlign:'center'},
  emptyDescription:{color:C.muted,fontSize:13,lineHeight:21,textAlign:'center',marginTop:10,maxWidth:280},
  clearButton:{minHeight:44,justifyContent:'center',marginTop:10},
  reset:{color:C.accent,fontWeight:'800'},
  disclaimer:{marginTop:16,color:C.muted,fontSize:11,lineHeight:16},
  backButton:{marginBottom:18},
  backText:{color:C.accent,fontSize:15,fontWeight:'700'},
  detailHero:{height:220,borderRadius:20,alignItems:'center',justifyContent:'center',marginBottom:20},
  detailEmoji:{fontSize:96},
  detailTitle:{fontWeight:'800',fontSize:28,color:C.ink},
  detailDescription:{color:C.ink,fontSize:14,lineHeight:22,marginTop:15,marginBottom:24},
  ingredientRow:{flexDirection:'row',gap:12,marginBottom:13},
  bullet:{color:C.accent,fontWeight:'800',fontSize:20},
  ingredient:{flex:1,fontSize:14,color:C.ink,lineHeight:22},
  stepRow:{flexDirection:'row',gap:12,marginBottom:16},
  stepNumber:{backgroundColor:'#EADBD3',width:29,height:29,borderRadius:15,textAlign:'center',textAlignVertical:'center',color:C.accent,fontWeight:'800'},
  primaryButton:{backgroundColor:C.accent,paddingHorizontal:20,paddingVertical:15,borderRadius:14,alignItems:'center',justifyContent:'center',marginTop:15},
  primaryText:{color:'#FFF',fontWeight:'800',fontSize:14},
  cookCard:{backgroundColor:C.surface,padding:20,borderRadius:17,borderColor:C.line,borderWidth:1},
  cookInstruction:{color:C.ink,fontSize:19,lineHeight:28,fontWeight:'600',marginVertical:16},
  stepButtons:{flexDirection:'row',alignItems:'center',gap:12},
  secondaryButton:{backgroundColor:'#F0E6DF',paddingHorizontal:18,paddingVertical:15,borderRadius:14,marginTop:15},
  secondaryText:{color:C.accent,fontWeight:'800'},
});
