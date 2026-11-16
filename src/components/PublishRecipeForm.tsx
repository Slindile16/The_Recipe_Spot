import React, { useState } from 'react';
import {
  Image, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';

import FullPhotoViewer from './FullPhotoViewer';
import type { CommunityRecipe } from '../lib/communityRecipes';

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
  onPublish?: (recipe: PublishedRecipe, asset: ImagePicker.ImagePickerAsset | null) => Promise<void>;
  existingRecipe?: CommunityRecipe;
  onUpdate?: (recipe: PublishedRecipe, asset: ImagePicker.ImagePickerAsset | null, removePhoto: boolean) => Promise<void>;
};

const CATEGORIES: RecipeCategory[] = ['Baking', 'Meals', 'Traditional', 'Desserts'];

const parseLines = (value: string) =>
  value.split('\n').map(item => item.trim()).filter(Boolean);

export default function PublishRecipeForm({ onClose, onPublish, existingRecipe, onUpdate }: Props) {
  const editing = !!existingRecipe;
  const [name, setName] = useState(existingRecipe?.name ?? '');
  const [author, setAuthor] = useState(existingRecipe?.author ?? '');
  const [category, setCategory] = useState<RecipeCategory>(existingRecipe?.category ?? 'Meals');
  const [description, setDescription] = useState(existingRecipe?.description ?? '');
  const [minutes, setMinutes] = useState(existingRecipe ? String(existingRecipe.minutes) : '');
  const [servings, setServings] = useState(existingRecipe ? String(existingRecipe.servings) : '');
  const [ingredients, setIngredients] = useState(existingRecipe?.ingredients.join('\n') ?? '');
  const [steps, setSteps] = useState(existingRecipe?.steps.join('\n') ?? '');
  const [photoUri, setPhotoUri] = useState<string | undefined>(existingRecipe?.photoUri);
  const [removeExistingPhoto, setRemoveExistingPhoto] = useState(false);
  const [photoPreviewOpen, setPhotoPreviewOpen] = useState(false);
  const [pickedAsset, setPickedAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const choosePhoto = async () => {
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
    if (saving) return;
    const ingredientLines = parseLines(ingredients);
    const stepLines = parseLines(steps);
    const time = Number(minutes);
    const count = Number(servings);
    if (!name.trim() || !author.trim() || !description.trim()) {
      setError('Add a recipe name, your display name and a short description.');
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
    if (ingredientLines.some(line => !/\d|¼|½|¾|⅓|⅔/.test(line))) {
      setError('Include quantities for each ingredient, e.g. "2 cups flour" or "½ tsp salt".');
      return;
    }

    setError('');
    setSaving(true);
    try {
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
        await onPublish(payload, pickedAsset);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save your recipe. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
        <Pressable onPress={onClose} accessibilityRole="button" style={styles.back}>
          <Text style={styles.backText}>{editing ? '‹ Back to my profile' : '‹ Back to recipes'}</Text>
        </Pressable>
        <Text style={styles.eyebrow}>SHARE YOUR KITCHEN STORY</Text>
        <Text style={styles.title}>{editing ? 'Edit your recipe' : 'Publish a recipe'}</Text>
        <Text style={styles.subtitle}>
          {editing ? 'Update your recipe without creating another copy.' : 'Every delicious dish has a story. Add your method and measurements so others can try it too.'}
        </Text>

        <Text style={styles.label}>Recipe photo (optional)</Text>
        {photoUri ? (
          <View>
            <Pressable accessibilityRole="button" accessibilityLabel="View selected photo full screen" onPress={() => setPhotoPreviewOpen(true)} style={styles.photoChooser}>
              <Image source={{ uri: photoUri }} style={styles.photo} resizeMode="cover" />
            </Pressable>
            <Text style={styles.photoHint}>Tap the picture to see it full size.</Text>
            <Pressable accessibilityRole="button" onPress={choosePhoto} style={styles.replacePhoto}>
              <Text style={styles.removePhotoText}>Choose a different photo</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={choosePhoto} accessibilityRole="button" style={styles.photoChooser}>
            <View style={styles.photoPrompt}>
              <Text style={styles.photoEmoji}>📷</Text>
              <Text style={styles.photoText}>Choose a photo from your device</Text>
            </View>
          </Pressable>
        )}
        {photoUri && (
          <Pressable onPress={() => { setPhotoUri(undefined); setPickedAsset(null); setRemoveExistingPhoto(true); }} style={styles.removePhoto}>
            <Text style={styles.removePhotoText}>Remove photo</Text>
          </Pressable>
        )}

        <Text style={styles.label}>Recipe name *</Text>
        <TextInput value={name} onChangeText={setName} style={styles.input}
          accessibilityLabel="Recipe name" placeholder="e.g. My Sunday Chicken Stew" placeholderTextColor="#95837B" />

        <Text style={styles.label}>Your display name *</Text>
        <TextInput value={author} onChangeText={setAuthor} style={styles.input}
          accessibilityLabel="Your display name" placeholder="e.g. Sli" placeholderTextColor="#95837B" />

        <Text style={styles.label}>Category *</Text>
        <View style={styles.categories}>
          {CATEGORIES.map(item => (
            <Pressable key={item} onPress={() => setCategory(item)}
              style={[styles.chip, item === category && styles.chipActive]}>
              <Text style={[styles.chipText, item === category && styles.chipTextActive]}>{item}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Description *</Text>
        <TextInput value={description} onChangeText={setDescription}
          accessibilityLabel="Recipe description" multiline
          placeholder="Tell people what makes this recipe special..."
          placeholderTextColor="#95837B" style={[styles.input, styles.medium]} />

        <View style={styles.numberRow}>
          <View style={styles.half}>
            <Text style={styles.label}>Time (minutes) *</Text>
            <TextInput value={minutes} onChangeText={setMinutes}
              accessibilityLabel="Cooking time in minutes" keyboardType="number-pad"
              placeholder="45" placeholderTextColor="#95837B" style={styles.input} />
          </View>
          <View style={styles.half}>
            <Text style={styles.label}>Servings *</Text>
            <TextInput value={servings} onChangeText={setServings}
              accessibilityLabel="Number of servings" keyboardType="number-pad"
              placeholder="4" placeholderTextColor="#95837B" style={styles.input} />
          </View>
        </View>

        <Text style={styles.label}>Ingredients and exact quantities *</Text>
        <Text style={styles.hint}>One per line, including measurements.</Text>
        <TextInput value={ingredients} onChangeText={setIngredients}
          accessibilityLabel="Ingredients with quantities" multiline
          placeholder={'2 cups cake flour\n1 cup milk\n½ tsp salt'}
          placeholderTextColor="#95837B" style={[styles.input, styles.large]} />

        <Text style={styles.label}>Step-by-step method *</Text>
        <Text style={styles.hint}>One instruction per line, in cooking order.</Text>
        <TextInput value={steps} onChangeText={setSteps}
          accessibilityLabel="Recipe method" multiline
          placeholder={'Preheat the oven to 180°C.\nMix the dry ingredients.\nAdd milk and stir until smooth.'}
          placeholderTextColor="#95837B" style={[styles.input, styles.large]} />

        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <Pressable accessibilityRole="button" onPress={publish} disabled={saving} style={[styles.publishButton, saving && styles.buttonDisabled]}>
          <Text style={styles.publishText}>{saving ? (editing ? 'Saving changes…' : 'Publishing recipe…') : (editing ? 'Save changes →' : 'Publish to community →')}</Text>
        </Pressable>
        <Text style={styles.footer}>
          {editing ? 'Your changes update this same community recipe. Keep the current photo, replace it, or remove it.' : 'New recipes are published to the community under your signed-in account.'} Online photos have a 25 MB storage limit.
        </Text>
      </ScrollView>
      <FullPhotoViewer uri={photoPreviewOpen ? photoUri ?? null : null} onClose={() => setPhotoPreviewOpen(false)} />
    </KeyboardAvoidingView>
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
  publishButton: { backgroundColor: '#875244', borderRadius: 15, padding: 17, alignItems: 'center' },
  publishText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  buttonDisabled: { opacity: 0.6 },
  footer: { fontSize: 11, color: '#8C7870', lineHeight: 17, marginTop: 15 },
});
