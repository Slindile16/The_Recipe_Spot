import React, { useRef, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';

import FullPhotoViewer from './FullPhotoViewer';
import RecipePhoto from './RecipePhoto';
import { createDraftId, type RecipeDraft } from '../lib/recipeDrafts';
import { deleteRecipeDraft, recipeDraftStore } from '../lib/draftStorage';
import { keepRecipePhoto, loadStoredRecipePhotoAsset, removeKeptRecipePhoto } from '../lib/recipePhotoStorage';
import { ensureRecipeConnection } from '../lib/checkRecipeConnection';
import { RecipeConnectionError, waitForRecipeShare } from '../lib/recipeConnection';

export type RecipeCategory = 'Baking' | 'Meals' | 'Traditional' | 'Desserts';

export type PublishedRecipe = {
  id: number;
  name: string;
  author: string;
  category: RecipeCategory;
  minutes: number;
  emoji: string;
  color: string;
  description: string;
  servings: number;
  ingredients: string[];
  steps: string[];
  photoUri?: string;
};

type Props = {
  onClose: () => void;
  onPublish?: (recipe: PublishedRecipe, asset: ImagePicker.ImagePickerAsset | null) => Promise<PublishedRecipe>;
  existingRecipe?: PublishedRecipe;
  sourceRecipe?: PublishedRecipe;
  defaultAuthor?: string;
  onUpdate?: (recipe: PublishedRecipe, asset: ImagePicker.ImagePickerAsset | null, removePhoto: boolean) => Promise<void>;
  initialDraft?: RecipeDraft;
  onDraftSaved?: () => void;
  signedIn?: boolean;
  onSignIn?: () => void;
  onReviewRecipes?: () => void;
  onPublished?: (recipe: PublishedRecipe) => void;
};

const CATEGORIES: RecipeCategory[] = ['Baking', 'Meals', 'Traditional', 'Desserts'];

const parseLines = (value: string) =>
  value.split('\n').map(item => item.trim()).filter(Boolean);

export default function PublishRecipeForm({ onClose, onPublish, existingRecipe, sourceRecipe, defaultAuthor = '', onUpdate,
  initialDraft, onDraftSaved, signedIn = true, onSignIn, onReviewRecipes, onPublished }: Props) {
  const editing = !!existingRecipe;
  const initial = existingRecipe ?? sourceRecipe;
  const source = sourceRecipe ? { name: sourceRecipe.name, author: sourceRecipe.author } : initialDraft?.source;
  const [draftId] = useState(() => initialDraft?.id ?? createDraftId());
  const [draftSnapshot, setDraftSnapshot] = useState(initialDraft);
  const [unconfirmed, setUnconfirmed] = useState(initialDraft?.publishAttempt === 'pending');
  const [name, setName] = useState(initialDraft?.name ?? initial?.name ?? '');
  const [author, setAuthor] = useState(initialDraft?.author ?? existingRecipe?.author ?? defaultAuthor);
  const [category, setCategory] = useState<RecipeCategory>(initialDraft?.category ?? initial?.category ?? 'Meals');
  const [description, setDescription] = useState(initialDraft?.description ?? initial?.description ?? '');
  const [minutes, setMinutes] = useState(initialDraft?.minutes ?? (initial ? String(initial.minutes) : ''));
  const [servings, setServings] = useState(initialDraft?.servings ?? (initial ? String(initial.servings) : ''));
  const [ingredients, setIngredients] = useState(initialDraft?.ingredients ?? initial?.ingredients.join('\n') ?? '');
  const [steps, setSteps] = useState(initialDraft?.steps ?? initial?.steps.join('\n') ?? '');
  const [photoUri, setPhotoUri] = useState<string | undefined>(initialDraft?.photoUri ?? existingRecipe?.photoUri);
  const [removeExistingPhoto, setRemoveExistingPhoto] = useState(false);
  const [photoPreviewOpen, setPhotoPreviewOpen] = useState(false);
  const [pickedAsset, setPickedAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState('');
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(false);

  const persistDraft = async (): Promise<RecipeDraft> => {
    const storedPhoto = pickedAsset ? await keepRecipePhoto(pickedAsset) : photoUri;
    const draft: RecipeDraft = {
      id: draftId, name, author, category, description, minutes, servings, ingredients, steps,
      updatedAt: new Date().toISOString(), source,
      ...(unconfirmed ? { publishAttempt: 'pending' as const } : {}),
      ...(storedPhoto ? { photoUri: storedPhoto, photoDetails: pickedAsset
        ? { width: pickedAsset.width, height: pickedAsset.height, mimeType: pickedAsset.mimeType }
        : draftSnapshot?.photoDetails } : {}),
    };
    try { await recipeDraftStore.save(draft); }
    catch (cause) {
      if (pickedAsset && storedPhoto) await removeKeptRecipePhoto(storedPhoto);
      throw cause;
    }
    setDraftSnapshot(draft); setPhotoUri(storedPhoto); setPickedAsset(null);
    if (draftSnapshot?.photoUri && draftSnapshot.photoUri !== storedPhoto) await removeKeptRecipePhoto(draftSnapshot.photoUri);
    return draft;
  };

  const saveDraft = async (afterSave = onDraftSaved) => {
    if (pending.current || editing) return;
    pending.current = true; setSaving(true); setError(''); setNotice(''); setProgress('Saving your draft…');
    try {
      await persistDraft();
      setNotice('Draft saved on this device. Come back whenever you’re ready.');
      afterSave?.();
    } catch { setError('Your draft could not be saved. Check free space on this device and try again. Your form is still here.'); }
    finally { pending.current = false; setSaving(false); setProgress(''); }
  };

  const allowAnotherAttempt = async () => {
    if (pending.current) return;
    pending.current = true; setSaving(true); setError('');
    try {
      const draft = await persistDraft();
      await recipeDraftStore.save({ ...draft, publishAttempt: undefined });
      setDraftSnapshot({ ...draft, publishAttempt: undefined }); setUnconfirmed(false);
      setNotice('You can now try sharing your recipe again.');
    } catch { setError('Could not update your draft. Please retry.'); }
    finally { pending.current = false; setSaving(false); }
  };

  const choosePhoto = async () => {
    if (pending.current) return;
    try {
      // Keep the picker in this direct button action so it also works on web.
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], allowsEditing: false, quality: 0.85,
        base64: Platform.OS !== 'web',
      });
      if (!result.canceled && result.assets[0]?.uri) {
        setPhotoUri(result.assets[0].uri);
        setPickedAsset(result.assets[0]);
        setRemoveExistingPhoto(false);
        setError('');
      }
    } catch {
      setError('Could not open your photos. Please try again or continue without a photo.');
    }
  };

  const publish = async () => {
    if (pending.current) return;
    if (!editing && !signedIn && onSignIn) { await saveDraft(onSignIn); return; }
    if (unconfirmed) return;
    const ingredientLines = parseLines(ingredients);
    const stepLines = parseLines(steps);
    const time = Number(minutes);
    const count = Number(servings);
    if (name.trim().length < 2 || name.trim().length > 150 ||
        author.trim().length < 2 || author.trim().length > 120 ||
        !description.trim() || description.trim().length > 3000) {
      setError('Use a recipe name of 2–150 characters, a display name of 2–120 characters and a description of up to 3000 characters.');
      return;
    }
    if (!Number.isSafeInteger(time) || time < 1 || time > 1440 ||
        !Number.isSafeInteger(count) || count < 1 || count > 100) {
      setError('Enter a valid cooking time (1–1440 minutes) and servings (1–100).');
      return;
    }
    if (ingredientLines.length < 2 || stepLines.length < 2) {
      setError('Add at least two ingredients and two instructions, each on a new line.');
      return;
    }
    if (ingredientLines.length > 100 || stepLines.length > 100 ||
        ingredientLines.some(line => line.length > 300) || stepLines.some(line => line.length > 1500)) {
      setError('Use up to 100 ingredients and 100 steps. Keep each ingredient under 300 characters and each step under 1500.');
      return;
    }
    if (ingredientLines.some(line => !/\d|[¼½¾⅐-⅞]|\b(?:to taste|as needed)\b/i.test(line))) {
      setError('Include quantities for each ingredient, e.g. "2 cups flour", "½ tsp salt" or "salt to taste".');
      return;
    }

    setError('');
    setNotice(''); setRetry(false);
    pending.current = true;
    setSaving(true);
    let savedDraft: RecipeDraft | undefined;
    let attemptedShare = false;
    let releasePhoto: (() => void) | undefined;
    try {
      if (!editing) savedDraft = await persistDraft();
      if (!existingRecipe || existingRecipe.id < 0) {
        setProgress('Checking your connection…');
        await ensureRecipeConnection();
      }
      setProgress(editing ? 'Saving changes…' : 'Sharing your recipe…');
      const payload: PublishedRecipe = {
        id: existingRecipe?.id ?? Date.now(),
        name: name.trim(), author: author.trim(), category,
        description: description.trim(), minutes: time,
        servings: count, ingredients: ingredientLines, steps: stepLines,
        emoji: category === 'Baking' ? '🧁' : category === 'Desserts' ? '🍮' : category === 'Traditional' ? '🥘' : '🍲',
        color: '#F1D7C8',
      };
      if (existingRecipe) {
        if (!onUpdate) throw new Error('The recipe editor is unavailable.');
        await onUpdate(payload, pickedAsset, removeExistingPhoto);
      } else {
        if (!onPublish) throw new Error('Recipe publishing is unavailable.');
        let uploadAsset = pickedAsset;
        if (savedDraft?.photoUri) {
          const storedPhoto = await loadStoredRecipePhotoAsset(savedDraft.photoUri, savedDraft.photoDetails);
          uploadAsset = storedPhoto.asset; releasePhoto = storedPhoto.release;
        }
        // Persist uncertainty before sending a write. Never automatically retry an upload.
        await recipeDraftStore.save({ ...savedDraft!, publishAttempt: 'pending' });
        attemptedShare = true;
        const published = await waitForRecipeShare(onPublish(payload, uploadAsset));
        try { await deleteRecipeDraft(draftId); }
        catch {
          // A tombstone hides the completed draft if deletion temporarily fails.
          await recipeDraftStore.save({ ...savedDraft!, publishedRecipeId: published.id }).catch(() => {});
        }
        onPublished?.(published);
      }
    } catch (cause) {
      if (attemptedShare) {
        setUnconfirmed(true);
        setError('Sharing couldn’t be confirmed. Your draft is saved. Check My Recipes before trying again.');
      } else if (cause instanceof RecipeConnectionError) {
        setRetry(true); setError(cause.message + (savedDraft ? ' Your draft is saved on this device.' : ' Your changes are still in this form.'));
      } else {
        setError(cause instanceof Error ? cause.message : 'Could not save your recipe. Please try again.');
      }
    } finally {
      releasePhoto?.();
      pending.current = false;
      setSaving(false);
      setProgress('');
    }
  };

  return (
    <SafeAreaView style={styles.root}>
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
        <Pressable onPress={onClose} disabled={saving} accessibilityRole="button" style={styles.back}>
          <Text style={styles.backText}>{editing ? '‹ Back to my profile' : initialDraft ? '‹ Back to drafts' : '‹ Back to recipes'}</Text>
        </Pressable>
        <Text style={styles.eyebrow}>SHARE YOUR KITCHEN STORY</Text>
        <Text style={styles.title}>{editing ? 'Edit your recipe' : source ? 'Make it your own' : initialDraft ? 'Your recipe draft' : 'Share a recipe'}</Text>
        <Text style={styles.subtitle}>
          {editing ? 'Update your recipe without creating another copy.' : 'Every delicious dish has a story. Add your method and measurements so others can try it too.'}
        </Text>
        {!editing && <Text style={styles.hint}>Not ready to share? Save an unfinished draft, including your photo, on this device. Drafts are never uploaded automatically.</Text>}
        {source && <Text style={styles.hint}>Starting from {source.name} by {source.author}. Change the ingredients and method to share your version. The dish name stays the same so cooks can find the versions together. Add your own photo if you wish.</Text>}

        <Text style={styles.label}>Recipe photo (optional)</Text>
        {photoUri ? (
          <View>
            <Pressable accessibilityRole="button" accessibilityLabel="View selected photo full screen" onPress={() => setPhotoPreviewOpen(true)} style={styles.photoChooser}>
              <RecipePhoto uri={photoUri} style={styles.photo} resizeMode="cover" />
            </Pressable>
            <Text style={styles.photoHint}>Tap the picture to see it full size.</Text>
            <Pressable accessibilityRole="button" onPress={choosePhoto} disabled={saving} style={styles.replacePhoto}>
              <Text style={styles.removePhotoText}>Choose a different photo</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={choosePhoto} disabled={saving} accessibilityRole="button" style={styles.photoChooser}>
            <View style={styles.photoPrompt}>
              <Text style={styles.photoEmoji}>📷</Text>
              <Text style={styles.photoText}>Choose a photo from your device</Text>
            </View>
          </Pressable>
        )}
        {photoUri && (
          <Pressable disabled={saving} onPress={() => { setPhotoUri(undefined); setPickedAsset(null); setRemoveExistingPhoto(true); }} style={styles.removePhoto}>
            <Text style={styles.removePhotoText}>Remove photo</Text>
          </Pressable>
        )}

        <Text style={styles.label}>Recipe name *</Text>
        <TextInput value={name} onChangeText={setName} style={styles.input} maxLength={150} editable={!source && !saving}
          accessibilityLabel="Recipe name" placeholder="e.g. My Sunday Chicken Stew" placeholderTextColor="#95837B" />

        <Text style={styles.label}>Your display name *</Text>
        <TextInput value={author} onChangeText={setAuthor} editable={!saving} style={styles.input} maxLength={120}
          accessibilityLabel="Your display name" placeholder="e.g. Sli" placeholderTextColor="#95837B" />

        <Text style={styles.label}>Category *</Text>
        <View style={styles.categories}>
          {CATEGORIES.map(item => (
            <Pressable key={item} onPress={() => setCategory(item)} disabled={saving}
              style={[styles.chip, item === category && styles.chipActive]}>
              <Text style={[styles.chipText, item === category && styles.chipTextActive]}>{item}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Description *</Text>
        <TextInput value={description} onChangeText={setDescription} maxLength={3000} editable={!saving}
          accessibilityLabel="Recipe description" multiline
          placeholder="Tell people what makes this recipe special..."
          placeholderTextColor="#95837B" style={[styles.input, styles.medium]} />

        <View style={styles.numberRow}>
          <View style={styles.half}>
            <Text style={styles.label}>Time (minutes) *</Text>
            <TextInput value={minutes} onChangeText={setMinutes} maxLength={6} editable={!saving}
              accessibilityLabel="Cooking time in minutes" keyboardType="number-pad"
              placeholder="45" placeholderTextColor="#95837B" style={styles.input} />
          </View>
          <View style={styles.half}>
            <Text style={styles.label}>Servings *</Text>
            <TextInput value={servings} onChangeText={setServings} maxLength={6} editable={!saving}
              accessibilityLabel="Number of servings" keyboardType="number-pad"
              placeholder="4" placeholderTextColor="#95837B" style={styles.input} />
          </View>
        </View>

        <Text style={styles.label}>Ingredients and exact quantities *</Text>
        <Text style={styles.hint}>One per line, including measurements.</Text>
        <TextInput value={ingredients} onChangeText={setIngredients} maxLength={50000} editable={!saving}
          accessibilityLabel="Ingredients with quantities" multiline
          placeholder={'2 cups cake flour\n1 cup milk\n½ tsp salt'}
          placeholderTextColor="#95837B" style={[styles.input, styles.large]} />

        <Text style={styles.label}>Step-by-step method *</Text>
        <Text style={styles.hint}>One instruction per line, in cooking order.</Text>
        <TextInput value={steps} onChangeText={setSteps} maxLength={150000} editable={!saving}
          accessibilityLabel="Recipe method" multiline
          placeholder={'Preheat the oven to 180°C.\nMix the dry ingredients.\nAdd milk and stir until smooth.'}
          placeholderTextColor="#95837B" style={[styles.input, styles.large]} />

        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {!!notice && <Text accessibilityLiveRegion="polite" style={styles.success}>{notice}</Text>}
        {!!progress && <View accessibilityLiveRegion="polite" style={styles.progress}>
          <ActivityIndicator color="#875244" /><Text style={styles.progressText}>{progress}</Text>
        </View>}
        {unconfirmed && <View style={styles.warning}>
          <Text style={styles.progressText}>A previous share attempt may have succeeded. Check My Recipes before sharing again to avoid a duplicate.</Text>
          {onReviewRecipes && <Pressable accessibilityRole="button" disabled={saving} onPress={onReviewRecipes} style={styles.draftButton}>
            <Text style={styles.draftText}>Check My Recipes</Text>
          </Pressable>}
          <Pressable accessibilityRole="button" disabled={saving} onPress={() => void allowAnotherAttempt()} style={styles.draftButton}>
            <Text style={styles.draftText}>I checked — allow another attempt</Text>
          </Pressable>
        </View>}
        <Pressable accessibilityRole="button" onPress={publish} disabled={saving || unconfirmed} style={[styles.publishButton, (saving || unconfirmed) && styles.buttonDisabled]}>
          <Text style={styles.publishText}>{saving ? 'Please wait…' : editing ? 'Save changes →' : !signedIn ? 'Sign in to share →' : retry ? 'Try again' : 'Publish to community →'}</Text>
        </Pressable>
        {!editing && <Pressable accessibilityRole="button" onPress={() => void saveDraft()} disabled={saving} style={[styles.draftButton, saving && styles.buttonDisabled]}>
          <Text style={styles.draftText}>Save draft</Text>
        </Pressable>}
        <Text style={styles.footer}>
          {editing ? 'Your changes update this recipe without creating a duplicate. Keep the current photo, replace it, or remove it.' : signedIn ? 'Drafts stay on this device. Publishing shares the recipe under your signed-in account.' : 'You can save a draft without signing in. Sign in when you’re ready to share.'}
        </Text>
      </ScrollView>
      <FullPhotoViewer uri={photoPreviewOpen ? photoUri ?? null : null} onClose={() => setPhotoPreviewOpen(false)} />
    </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFF9F5' },
  page: { padding: 20, paddingBottom: 60 },
  back: { paddingBottom: 24 },
  backText: { color: '#875244', fontSize: 15, fontWeight: '700' },
  eyebrow: { color: '#875244', fontSize: 11, fontWeight: '800', letterSpacing: 1.1, marginBottom: 8 },
  title: { fontSize: 30, fontWeight: '800', color: '#372A25', marginBottom: 8 },
  subtitle: { fontSize: 14, color: '#8C7870', lineHeight: 21, marginBottom: 25 },
  label: { fontWeight: '700', color: '#372A25', fontSize: 14, marginBottom: 8 },
  hint: { fontSize: 12, lineHeight: 18, color: '#8C7870', marginTop: -4, marginBottom: 9 },
  input: { backgroundColor: '#FFFFFF', borderColor: '#EDE1DA', borderWidth: 1, borderRadius: 13, padding: 14, fontSize: 14, color: '#372A25', marginBottom: 20 },
  medium: { height: 90, textAlignVertical: 'top' },
  large: { minHeight: 142, textAlignVertical: 'top' },
  numberRow: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 23 },
  chip: { borderRadius: 24, backgroundColor: '#F1E7E0', paddingVertical: 10, paddingHorizontal: 14 },
  chipActive: { backgroundColor: '#875244' },
  chipText: { color: '#765D51', fontSize: 12, fontWeight: '700' },
  chipTextActive: { color: '#FFFFFF' },
  photoChooser: { height: 170, backgroundColor: '#F4E5DC', borderRadius: 15, overflow: 'hidden', marginBottom: 8, alignItems: 'center', justifyContent: 'center' },
  photo: { width: '100%', height: '100%' },
  photoHint: { fontSize: 12, color: '#875244', marginBottom: 6 },
  replacePhoto: { alignSelf: 'flex-start', paddingVertical: 6 },
  photoPrompt: { alignItems: 'center', gap: 10 },
  photoEmoji: { fontSize: 40 },
  photoText: { color: '#875244', fontWeight: '700', fontSize: 13 },
  removePhoto: { alignSelf: 'flex-end', paddingVertical: 6, marginBottom: 12 },
  removePhotoText: { color: '#875244', fontSize: 12, fontWeight: '700' },
  error: { color: '#AA3434', marginBottom: 15, lineHeight: 20, fontSize: 13 },
  success: { color: '#345C37', backgroundColor: '#E0EEDB', padding: 12, borderRadius: 12, marginBottom: 15, lineHeight: 20 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  progressText: { flexShrink: 1, color: '#765D51', fontSize: 13, lineHeight: 20 },
  warning: { backgroundColor: '#FFF0E0', padding: 14, borderRadius: 12, marginBottom: 16 },
  draftButton: { borderWidth: 1, borderColor: '#DCC7BA', borderRadius: 15, padding: 16, alignItems: 'center', marginTop: 12, minHeight: 50 },
  draftText: { color: '#875244', fontSize: 14, fontWeight: '800', textAlign: 'center' },
  publishButton: { backgroundColor: '#875244', borderRadius: 15, padding: 17, alignItems: 'center' },
  publishText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  buttonDisabled: { opacity: 0.6 },
  footer: { fontSize: 11, color: '#8C7870', lineHeight: 17, marginTop: 15 },
});
