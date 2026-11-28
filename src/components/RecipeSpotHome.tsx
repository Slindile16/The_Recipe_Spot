import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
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
import { loadMyCommunityRecipes, loadCommunityRecipes, loadBookmarkedCommunityRecipes, publishCommunityRecipe, type CommunityRecipe } from '../lib/communityRecipes';
import type { ImagePickerAsset } from 'expo-image-picker';
import {
  Image, Modal, Pressable, SafeAreaView, ScrollView, StatusBar,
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
const RECIPES: Recipe[] = [
  {id:1,name:'Classic Malva Pudding',author:'Gogo Mary',category:'Desserts',minutes:60,emoji:'🍮',color:'#F1D6B9',description:'A comforting South African dessert with a warm, sweet sauce.',servings:6,
    ingredients:['1 cup cake flour','1 egg','½ cup sugar','1 tbsp apricot jam','1 tsp bicarbonate of soda','1 cup milk','Sauce ingredients (follow a tested recipe)'],
    steps:['Preheat your oven and prepare a baking dish.','Mix the batter ingredients according to a trusted, tested malva pudding recipe.','Bake until cooked through.','Prepare the sauce using the original recipe and pour it over the warm pudding.']},
  {id:2,name:'Creamy Spinach',author:'Lebo',category:'Meals',minutes:25,emoji:'🥬',color:'#D7E9D0',description:'A creamy side dish for everyday family meals.',servings:4,
    ingredients:['Fresh spinach','Onion','Butter or oil','Milk or cream','Seasoning to taste'],
    steps:['Wash the spinach thoroughly.','Soften chopped onion in a pan.','Add spinach and cook until wilted.','Add your chosen creamy sauce and simmer until heated through.']},
  {id:3,name:'Homemade Amagwinya',author:'Mama Z',category:'Traditional',minutes:90,emoji:'🥯',color:'#F3DEC4',description:'Golden, fluffy vetkoek, perfect with your favourite filling.',servings:8,
    ingredients:['Wheat flour','Yeast','Water','Salt','Sugar','Oil for frying'],
    steps:['Prepare and knead the dough using a tested vetkoek recipe.','Allow the dough to rise until ready.','Portion the dough evenly.','Fry carefully in hot oil until golden and cooked inside.']},
  {id:4,name:'Peppermint Crisp Tart',author:'Thando',category:'Baking',minutes:30,emoji:'🍰',color:'#E9DEEC',description:'A South African no-bake favourite for sharing.',servings:8,
    ingredients:['Tennis biscuits','Caramel treat','Cream','Peppermint Crisp chocolate'],
    steps:['Prepare the filling using a tested tart recipe.','Layer the biscuits and filling in a dish.','Add crushed chocolate on top.','Refrigerate until set before serving.']},
  {
    id: 5,
    name: "Buttermilk Amagwinya",
    author: "Auntie Nomsa (Demo)",
    category: "Traditional",
    minutes: 35,
    emoji: "🥯",
    color: "#F3DEC4",
    description: "Golden amagwinya with crisp outsides and fluffy centres. This buttermilk version uses baking powder and a short rest.",
    servings: 8,
    ingredients: [
      "2 cups cake flour",
      "2 tsp baking powder",
      "1 tbsp sugar",
      "½ tsp salt",
      "¾ cup buttermilk",
      "1 large egg",
      "750 ml sunflower oil, for frying"
    ],
    steps: [
      "Mix the flour, baking powder, sugar and salt in a bowl.",
      "Whisk the buttermilk and egg, then stir into the dry ingredients just until a soft, sticky dough forms.",
      "Cover and rest for 10 minutes.",
      "Heat the oil in a deep, heavy pot to 170°C. Keep the pot less than half full.",
      "Use two spoons to lower equal portions into the oil, frying 3–4 at a time until you have 8 amagwinya.",
      "Fry each batch for 5–6 minutes, turning halfway, until golden. Check that the centre is fluffy with no wet dough.",
      "Drain on paper towel for 1 minute and serve warm."
    ],
  },
  {
    id: 6, name: 'Orange Malva Pudding', author: 'Auntie Nandi (Demo)',
    category: 'Desserts', minutes: 55, servings: 6, emoji: '🍮', color: '#F1D6B9',
    description: 'A citrus version of malva pudding with orange zest and a warm butter sauce.',
    ingredients: [
      '1 cup cake flour', '1 tsp bicarbonate of soda', '¾ cup sugar', '1 large egg',
      '1 tbsp apricot jam', '1 tbsp melted butter', '1 tsp white vinegar',
      '½ cup milk', '1 tbsp orange zest', '½ cup fresh cream',
      '¼ cup orange juice', '¼ cup sugar for the sauce', '2 tbsp butter for the sauce',
    ],
    steps: [
      'Preheat the oven to 180°C and grease a 20 cm baking dish.',
      'Whisk the egg and ¾ cup sugar for 2 minutes. Stir in the jam, melted butter, vinegar and orange zest.',
      'Mix the flour and bicarbonate of soda. Fold into the egg mixture alternately with the milk.',
      'Pour into the dish and bake for 30–35 minutes, until a skewer comes out clean.',
      'Heat the cream, orange juice, ¼ cup sugar and 2 tbsp butter over low heat. Stir for 3–4 minutes until the sugar dissolves.',
      'Prick the hot pudding with a skewer, pour over the warm sauce and rest for 10 minutes before serving.',
    ],
  },
];

const knownDishes = ['Amagwinya', 'Creamy Spinach', 'Malva Pudding', 'Peppermint Crisp Tart', 'Chicken'];
const normalizeDishName = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function getDishName(recipe: Recipe) {
  const name = normalizeDishName(recipe.name);
  return knownDishes.find(dish => ` ${name} `.includes(` ${normalizeDishName(dish)} `)) ?? recipe.name;
}

const getDishKey = (recipe: Recipe) => normalizeDishName(getDishName(recipe));

export default function RecipeSpotHome() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<Category>('All');
  const [selected, setSelected] = useState<Recipe | null>(null);
  const [localSaved, setLocalSaved] = useState<number[]>([]);
  const [step, setStep] = useState<number | null>(null);
  const [published, setPublished] = useState<Recipe[]>([]);
  const [community, setCommunity] = useState<CommunityRecipe[]>([]);
  const [communityError, setCommunityError] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [signedInUserId, setSignedInUserId] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [cookbookOpen, setCookbookOpen] = useState(false);
  const [headerAvatar, setHeaderAvatar] = useState<string | null>(null);
  const [viewingPhoto, setViewingPhoto] = useState<string | null>(null);
  const bookmarkSaving = useRef(false);
  const [bookmarkError, setBookmarkError] = useState('');
  const [publishNotice, setPublishNotice] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const [storageError, setStorageError] = useState('');
  const [storageVersion, setStorageVersion] = useState(0);
  useEffect(() => {
    let active = true;
    setStorageReady(false);
    setStorageError('');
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
  }, [storageVersion]);
  useFocusEffect(useCallback(() => {
    if (!supabase) return;
    let live = true;
    const refreshAvatar = async (userId?: string) => {
      if (!userId) { if (live) setHeaderAvatar(null); return; }
      try {
        const profile = await readProfile(userId);
        if (!live) return;
        if (!profile?.avatar_path) { setHeaderAvatar(null); return; }
        const { data } = supabase.storage.from('avatars').getPublicUrl(profile.avatar_path);
        setHeaderAvatar(data.publicUrl);
      } catch {
        if (live) setHeaderAvatar(null);
      }
    };
    void supabase.auth.getSession().then(({data}) => { if (live) { setSignedIn(!!data.session?.user); setSignedInUserId(data.session?.user.id ?? null); } void refreshAvatar(data.session?.user.id); });
    const {data: {subscription}} = supabase.auth.onAuthStateChange((_event, session) => {
      if (live) { setSignedIn(!!session?.user); setSignedInUserId(session?.user.id ?? null); }
      void refreshAvatar(session?.user.id);
    });
    return () => { live = false; subscription.unsubscribe(); };
  }, []));

  useFocusEffect(useCallback(() => {
    if (!supabase) return;
    let active = true;
    loadCommunityRecipes().then(items => {
      if (active) { setCommunity(items); setCommunityError(''); }
    }).catch(() => {
      if (active) setCommunityError('Could not load online recipes. Your locally saved recipes are still available.');
    });
    return () => { active = false; };
  }, []));

  const [followingOnly, setFollowingOnly] = useState(false);
  const [follows, setFollows] = useState<{ userId: string; ids: string[] } | null>(null);
  const [followError, setFollowError] = useState('');
  const [followBusy, setFollowBusy] = useState(false);
  const [cook, setCook] = useState<CommunityRecipe | null>(null);
  const [cookRecipes, setCookRecipes] = useState<CommunityRecipe[] | null>(null);
  const [cookError, setCookError] = useState('');
  const cookId = cook?.ownerId;
  const followingIds = follows && follows.userId === signedInUserId ? follows.ids : [];
  const selectedCook = selected && 'cloud' in selected ? selected as CommunityRecipe : null;

  useEffect(() => {
    if (!supabase || !signedInUserId) return;
    let active = true;
    setFollowError('');
    void supabase.from('cook_follows').select('cook_id').eq('follower_id', signedInUserId)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setFollowError('Could not load followed cooks.');
        else setFollows({ userId: signedInUserId, ids: (data ?? []).map(row => row.cook_id) });
      });
    return () => { active = false; };
  }, [signedInUserId]);

  useEffect(() => {
    if (!cookId) return;
    let active = true;
    setCookRecipes(null);
    setCookError('');
    void loadMyCommunityRecipes(cookId).then(recipes => {
      if (active) setCookRecipes(recipes);
    }).catch(() => {
      if (active) setCookError('Could not load this cook’s recipes.');
    });
    return () => { active = false; };
  }, [cookId]);

  const toggleFollow = async (ownerId: string) => {
    if (!supabase || !signedInUserId || followBusy ||
        !follows || follows.userId !== signedInUserId || ownerId === signedInUserId) return;
    const wasFollowing = follows.ids.includes(ownerId);
    setFollowBusy(true);
    setFollowError('');
    try {
      const { error } = wasFollowing
        ? await supabase.from('cook_follows').delete().eq('follower_id', signedInUserId).eq('cook_id', ownerId)
        : await supabase.from('cook_follows').insert({ follower_id: signedInUserId, cook_id: ownerId });
      if (error && (wasFollowing || error.code !== '23505')) throw error;
      setFollows(current => current?.userId === signedInUserId ? {
        userId: signedInUserId,
        ids: wasFollowing ? current.ids.filter(id => id !== ownerId) : [...new Set([...current.ids, ownerId])],
      } : current);
    } catch {
      setFollowError('Could not update your follow. Please try again.');
    } finally {
      setFollowBusy(false);
    }
  };

  const [accountCookbook, setAccountCookbook] = useState<{
    userId: string; ids: number[]; recipes: CommunityRecipe[];
  } | null>(null);
  const [bookmarkRefresh, setBookmarkRefresh] = useState(0);
  const [bookmarkLoading, setBookmarkLoading] = useState(false);
  const [bookmarkNotice, setBookmarkNotice] = useState('');
  const cloudCookbook = signedInUserId && accountCookbook?.userId === signedInUserId ? accountCookbook : null;
  const isLocalRecipe = (id: number) => id > 0 && !RECIPES.some(recipe => recipe.id === id);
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
  }, [signedInUserId, bookmarkRefresh]));

  const allRecipes = useMemo(() => [...community, ...published, ...RECIPES], [community, published]);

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
  const handlePublish = async (recipe: PublishedRecipe, asset: ImagePickerAsset | null) => {
    const savedRecipe = await publishCommunityRecipe(recipe, asset);
    setCommunity(current => [savedRecipe, ...current.filter(item => item.id !== savedRecipe.id)]);
    setPublishing(false);
    setPublishNotice(true);
    setCategory('All');
    setSearch('');
    setSelected(savedRecipe);
    setStep(null);
  };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="dark-content" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open my profile"
            onPress={() => router.push('/profile')}
            style={styles.avatarShortcut}
          >
            {headerAvatar
              ? <Image source={{uri: headerAvatar}} style={styles.avatarImage} />
              : <Text style={styles.avatarFallback}>👤</Text>}
          </Pressable>
          <View style={styles.brandArea}>
            <Text style={styles.brand}>The Recipe Spot</Text>
            <Text style={styles.tagline}>One Dish. Endless Possibilities.</Text>
          </View>
          <Pressable accessibilityRole="button" style={styles.backButton}
            onPress={() => router.push(signedIn ? '/social' : '/profile')}>
            <Text style={styles.backText}>Inbox</Text>
          </Pressable>
        </View>

        <Text style={styles.eyebrow}>WELCOME TO YOUR KITCHEN</Text>
        <Text style={styles.hero}>What are we cooking today?</Text>
        <Text style={styles.muted}>Discover a new favourite from South African home cooks.</Text>

        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
          {[false, true].map(isFollowing => (
            <Pressable key={String(isFollowing)} accessibilityRole="button"
              accessibilityState={{ selected: followingOnly === isFollowing }}
              style={[styles.chip, followingOnly === isFollowing && styles.chipSelected]}
              onPress={() => {
                if (isFollowing && !signedIn) router.push('/profile');
                else setFollowingOnly(isFollowing);
              }}>
              <Text style={[styles.chipText, followingOnly === isFollowing && styles.chipTextSelected]}>
                {isFollowing ? 'Following' : 'Discover'}
              </Text>
            </Pressable>
          ))}
        </View>
        {followingOnly && !!followError && <Text style={styles.storageErrorText}>{followError}</Text>}
        {followingOnly && !followError && followingIds.length === 0 && (
          <Text style={styles.byline}>Follow a cook from their profile to see their recipes here.</Text>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel="Publish a recipe" style={styles.publishHomeButton} onPress={() => signedIn ? setPublishing(true) : router.push('/profile')}>
          <Text style={styles.publishHomeText}>{signedIn ? '＋ Share your recipe' : '👤 Log in to share a recipe'}</Text>
        </Pressable>
        {!!storageError && <View style={styles.storageMessage}>
          <Text style={styles.storageErrorText}>{storageError}</Text>
          <Pressable onPress={() => setStorageVersion(v => v + 1)}><Text style={styles.retryText}>Retry loading</Text></Pressable>
        </View>}
        {publishNotice && <Text style={styles.publishNotice}>Your recipe is live in The Recipe Spot community and linked to your account!</Text>}
        {!!communityError && <Text style={styles.storageErrorText}>{communityError}</Text>}
        <Pressable accessibilityRole="button" accessibilityLabel="Open My Cookbook" onPress={() => { setBookmarkNotice(''); setBookmarkRefresh(version => version + 1); setCookbookOpen(true); }} disabled={!storageReady} style={[styles.cookbookButton, !storageReady && styles.disabledButton]}>
          <Text style={styles.cookbookButtonText}>📖 My Cookbook · {saved.length} saved · {published.length} local</Text>
        </Pressable>
        {!!bookmarkError && <Text style={styles.storageErrorText}>{bookmarkError}</Text>}

        <TextInput value={search} onChangeText={setSearch}
          placeholder="Search malva pudding, spinach..."
          placeholderTextColor="#95837B" style={styles.search}
          accessibilityLabel="Search recipes" />

        <Text style={styles.section}>Explore categories</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {CATEGORIES.map(item => (
            <Pressable key={item} onPress={() => setCategory(item)}
              style={[styles.chip, category === item && styles.chipSelected]}>
              <Text style={[styles.chipText, category === item && styles.chipTextSelected]}>{item}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.aiCard}>
          <Text style={styles.aiTitle}>✨ Your kitchen companion</Text>
          <Text style={styles.aiDescription}>Missing an ingredient? Open a recipe and tap “What can I use instead?” under Ingredients.</Text>
        </View>

        <View style={styles.sectionRow}>
          <Text style={styles.section}>Discover recipes</Text>
          <Text style={styles.count}>{results.length} recipes</Text>
        </View>

        {results.length === 0 && (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No recipes found</Text>
            <Text style={styles.muted}>Try another dish or category.</Text>
            <Pressable onPress={() => { setSearch(''); setCategory('All'); }}>
              <Text style={styles.reset}>Clear search</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.grid}>
          {results.map(({ recipe, versions }) => (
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
              <Pressable onPress={() => openRecipe(recipe)} accessibilityRole="button" accessibilityLabel={'Open recipe ' + (versions.length > 1 ? getDishName(recipe) : recipe.name)}>
                <View style={styles.cardInner}>
                  <Text style={styles.recipeTitle} numberOfLines={2}>{versions.length > 1 ? getDishName(recipe) : recipe.name}</Text>
                  <Text style={styles.byline}>{versions.length > 1 ? `${versions.length} versions` : `by ${recipe.author}`}</Text>
                  <Text style={styles.time}>⏱ {recipe.minutes} min</Text>
                </View>
              </Pressable>
              <Pressable onPress={() => toggleSaved(recipe.id)} style={styles.heart}
                accessibilityLabel={saved.includes(recipe.id) ? 'Unsave recipe' : 'Save recipe'}>
                <Text style={styles.heartText}>{saved.includes(recipe.id) ? '♥' : '♡'}</Text>
              </Pressable>
            </View>
          ))}
        </View>
        <Text style={styles.disclaimer}>Community recipes are shared by cooks. Demo recipes are for testing and may not be fully verified.</Text>
      </ScrollView>

      <Modal visible={cookbookOpen} animationType="slide" onRequestClose={() => setCookbookOpen(false)}>
        <MyCookbook
          recipes={[...allRecipes, ...(cloudCookbook?.recipes ?? []).filter(recipe => !allRecipes.some(item => item.id === recipe.id))]}
          bookmarkStatus={bookmarkLoading ? 'Syncing saved recipes…' : bookmarkError || bookmarkNotice}
          onImport={cloudCookbook && !bookmarkLoading && importable.length ? () => { void updateBookmarks(); } : undefined}
          onRetry={signedInUserId && bookmarkError ? () => setBookmarkRefresh(version => version + 1) : undefined}
          myRecipes={community.filter(item => item.ownerId === signedInUserId).concat(published)}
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
        <PublishRecipeForm onClose={() => setPublishing(false)} onPublish={handlePublish} />
      </Modal>

      <Modal visible={selected !== null && cook === null} animationType="slide" onRequestClose={closeRecipe}>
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
                  style={styles.backButton} onPress={() => setCook(selectedCook)}>
                  <Text style={styles.backText}>Recipe shared by {selected.author} ›</Text>
                </Pressable>
              ) : <Text style={styles.byline}>Recipe shared by {selected.author}</Text>}
              <Text style={styles.byline}>{selected.minutes} min · {selected.servings} servings</Text>
              <Text style={styles.detailDescription}>{selected.description}</Text>
              {!published.some(recipe => recipe.id === selected.id) &&
                !(selectedCook !== null && selectedCook.ownerId === signedInUserId) && (
                  <RecipeVersions key={selected.id} recipeName={selected.name} onCreate={() => {
                    if (!signedIn) {
                      closeRecipe();
                      router.push('/profile');
                      return;
                    }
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
                  <Text style={styles.disclaimer}>Prototype instructions only. Use a fully tested recipe before cooking.</Text>
                </View>
              )}
            </ScrollView>
          </SafeAreaView>
        )}
      </Modal>
      <Modal visible={cook !== null} animationType="slide" onRequestClose={() => setCook(null)}>
        {cook && (
          <SafeAreaView style={styles.root}>
            <ScrollView contentContainerStyle={styles.page}>
              <Pressable accessibilityRole="button" style={styles.backButton} onPress={() => setCook(null)}>
                <Text style={styles.backText}>‹ Back to recipe</Text>
              </Pressable>
              <Text style={styles.detailTitle}>{cook.author}</Text>
              {cook.ownerId !== signedInUserId && (
                <Pressable accessibilityRole="button" style={styles.primaryButton}
                  disabled={followBusy || (signedIn && follows?.userId !== signedInUserId)}
                  onPress={() => {
                    if (signedIn) void toggleFollow(cook.ownerId);
                    else { setCook(null); closeRecipe(); router.push('/profile'); }
                  }}>
                  <Text style={styles.primaryText}>
                    {signedIn ? (followingIds.includes(cook.ownerId) ? 'Unfollow' : 'Follow') : 'Sign in to follow'}
                  </Text>
                </Pressable>
              )}
              {cook.ownerId !== signedInUserId && (
                <Pressable accessibilityRole="button" style={styles.secondaryButton} onPress={() => {
                  setCook(null);
                  closeRecipe();
                  if (signedIn) router.push({ pathname: '/social', params: { cookId: cook.ownerId, name: cook.author } });
                  else router.push('/profile');
                }}>
                  <Text style={styles.secondaryText}>{signedIn ? 'Message' : 'Sign in to message'}</Text>
                </Pressable>
              )}
              {!!followError && <Text style={styles.storageErrorText}>{followError}</Text>}
              <Text style={styles.section}>Published recipes</Text>
              {!!cookError && <Text style={styles.storageErrorText}>{cookError}</Text>}
              {!cookRecipes && !cookError && <Text style={styles.byline}>Loading recipes…</Text>}
              {(cookRecipes ?? [cook]).map(recipe => (
                <Pressable key={recipe.id} accessibilityRole="button" style={styles.backButton}
                  onPress={() => { setCook(null); openRecipe(recipe); }}>
                  <Text style={styles.backText}>{recipe.name} ›</Text>
                  <Text style={styles.byline}>{recipe.minutes} min</Text>
                </Pressable>
              ))}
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
  page:{paddingHorizontal:20,paddingTop:18,paddingBottom:65},
  header:{flexDirection:'row',alignItems:'center',gap:13,marginBottom:32},
  brandArea:{flex:1},
  brand:{fontSize:23,fontWeight:'800',color:C.accent},
  tagline:{fontSize:11,color:C.muted,marginTop:3},
  avatarShortcut:{width:52,height:52,borderRadius:26,overflow:'hidden',backgroundColor:'#F1E7E0',borderColor:'#875244',borderWidth:2,alignItems:'center',justifyContent:'center'},
  avatarImage:{width:'100%',height:'100%'},
  avatarFallback:{fontSize:26,color:'#875244'},
  eyebrow:{color:C.accent,fontSize:11,fontWeight:'800',letterSpacing:1.1,marginBottom:9},
  hero:{fontSize:31,fontWeight:'800',lineHeight:37,color:C.ink,marginBottom:9},
  muted:{color:C.muted,fontSize:14,lineHeight:21,marginBottom:22},
  search:{backgroundColor:C.surface,borderColor:C.line,borderWidth:1,borderRadius:15,padding:16,fontSize:14,color:C.ink,marginBottom:26},
  section:{fontSize:19,fontWeight:'800',color:C.ink,marginBottom:14},
  chips:{gap:8,paddingBottom:2,marginBottom:27},
  chip:{backgroundColor:'#F1E7E0',paddingVertical:10,paddingHorizontal:17,borderRadius:30},
  chipSelected:{backgroundColor:C.accent},
  chipText:{color:'#765D51',fontWeight:'600',fontSize:13},
  chipTextSelected:{color:'white'},
  aiCard:{padding:20,borderRadius:18,backgroundColor:'#F5E6DE',marginBottom:30},
  aiTitle:{fontSize:17,fontWeight:'800',color:'#774739',marginBottom:8},
  aiDescription:{color:'#80675D',lineHeight:20,fontSize:13},
  sectionRow:{flexDirection:'row',alignItems:'baseline',justifyContent:'space-between'},
  count:{color:C.muted,fontSize:12},
  grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between'},
  card:{width:'48%',backgroundColor:C.surface,borderRadius:16,borderColor:C.line,borderWidth:1,overflow:'hidden',marginBottom:15},
  imagePlaceholder:{height:128,justifyContent:'center',alignItems:'center'},
  foodEmoji:{fontSize:57},
  thumbnail:{width:'100%',height:'100%'},
  detailPhoto:{width:'100%',height:'100%'},
  photoTapHint:{fontSize:12,color:'#875244',marginBottom:12,textAlign:'center'},
  publishHomeButton:{backgroundColor:'#875244',paddingVertical:13,paddingHorizontal:16,borderRadius:14,alignItems:'center',marginBottom:21},
  publishHomeText:{fontWeight:'800',fontSize:14,color:'#FFFFFF'},
  cookbookButton:{backgroundColor:'#F1E7E0',paddingVertical:13,paddingHorizontal:14,borderRadius:14,alignItems:'center',marginBottom:19},
  cookbookButtonText:{fontWeight:'800',fontSize:13,color:'#875244'},
  disabledButton:{opacity:0.6},
  storageMessage:{padding:12,backgroundColor:'#FCEBE7',borderRadius:12,marginBottom:15},
  storageErrorText:{color:'#9B3434',fontSize:13},
  retryText:{color:'#875244',fontWeight:'800',fontSize:13,marginTop:9},
  publishNotice:{fontSize:12,color:'#875244',marginBottom:15,lineHeight:18},
  cardInner:{padding:12,paddingBottom:15},
  recipeTitle:{fontSize:14,color:C.ink,fontWeight:'800',minHeight:36},
  byline:{color:C.muted,fontSize:12,marginTop:5},
  time:{color:C.accent,fontSize:11,fontWeight:'700',marginTop:11},
  heart:{position:'absolute',right:8,top:8,backgroundColor:'rgba(255,255,255,.92)',borderRadius:50,width:34,height:34,alignItems:'center',justifyContent:'center'},
  heartText:{fontSize:23,color:C.accent},
  empty:{padding:24,backgroundColor:C.surface,borderRadius:14,alignItems:'center',marginBottom:20},
  emptyTitle:{fontWeight:'700',fontSize:17,color:C.ink},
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
