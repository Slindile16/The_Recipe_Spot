import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as ExpoLinking from 'expo-linking';
import * as ImagePicker from 'expo-image-picker';
import { decode } from 'base64-arraybuffer';
import type { User } from '@supabase/supabase-js';
import { CookProfile, isAuthConfigured, readProfile, supabase } from '../lib/supabase';
import { deleteCommunityRecipe, loadMyCommunityRecipes, trackUploadedPhoto, updateCommunityRecipe, transferLocalRecipeToCommunity, transferredLocalRecipeIds, type CommunityRecipe } from '../lib/communityRecipes';
import { loadPublishedRecipes, savePublishedRecipes } from '../lib/recipeStorage';
import { keepRecipePhoto, removeKeptRecipePhoto } from '../lib/recipePhotoStorage';
import PublishRecipeForm, { type PublishedRecipe } from './PublishRecipeForm';
import RecipePhoto from './RecipePhoto';
import FullPhotoViewer from './FullPhotoViewer';
import DeleteConfirmation from './DeleteConfirmation';
import BlockedCooks from './BlockedCooks';
import { loadSavedRecipeIds, saveSavedRecipeIds } from '../lib/cookbookStorage';

type Props = { onClose: () => void; onAvatarChanged?: (url: string | null) => void };
type Mode = 'login' | 'register';
type RecoveryStep = 'none' | 'email' | 'waiting' | 'password';

export default function AccountScreen({ onClose, onAvatarChanged }: Props) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!isAuthConfigured);
  const currentUserId = useRef<string | null>(null);
  const userId = user?.id;
  const [mode, setMode] = useState<Mode>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryStep, setRecoveryStep] = useState<RecoveryStep>('none');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoveryConfirm, setRecoveryConfirm] = useState('');
  const [bio, setBio] = useState('');
  const [profile, setProfile] = useState<CookProfile | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [myRecipes, setMyRecipes] = useState<CommunityRecipe[]>([]);
  const [localRecipes, setLocalRecipes] = useState<PublishedRecipe[]>([]);
  const [recipesError, setRecipesError] = useState('');
  const [expandedRecipe, setExpandedRecipe] = useState<number | null>(null);
  const [viewingRecipePhoto, setViewingRecipePhoto] = useState<string | null>(null);
  const [editingRecipe, setEditingRecipe] = useState<CommunityRecipe | null>(null);
  const [editingLocalRecipe, setEditingLocalRecipe] = useState<PublishedRecipe | null>(null);
  const [transferredLocalIds, setTransferredLocalIds] = useState<number[]>([]);
  const [transferringId, setTransferringId] = useState<number | null>(null);

  // Supabase's default recovery email sends a LINK (not a six-digit code).
  // When the user follows it, Supabase returns a short-lived recovery session
  // in the redirect URL. The session is required before changing a password.
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let active = true;
    const handleRecoveryLink = async (url: string | null | undefined) => {
      if (!active || !url) return;
      const query = url.split('?')[1]?.split('#')[0] ?? '';
      const hash = url.split('#')[1] ?? '';
      const values = new URLSearchParams(query);
      const tokens = new URLSearchParams(hash);
      const type = tokens.get('type') ?? values.get('type');
      if (type !== 'recovery') return;
      const access_token = tokens.get('access_token') ?? values.get('access_token');
      const refresh_token = tokens.get('refresh_token') ?? values.get('refresh_token');
      if (!access_token || !refresh_token) {
        setError('Recovery link is incomplete. Please request a new email.');
        return;
      }
      try {
        const { error: sessionError } = await client.auth.setSession({ access_token, refresh_token });
        if (sessionError) throw sessionError;
        if (!active) return;
        setRecoveryStep('password');
        setError('');
        setMessage('Your email is verified. Choose a new password.');
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          // Keep sensitive tokens out of the browser address bar/history.
          window.history.replaceState(null, '', window.location.pathname);
        }
      } catch {
        if (active) setError('This recovery link is invalid or expired. Please request a new one.');
      }
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      void handleRecoveryLink(window.location.href);
    } else {
      void Linking.getInitialURL().then(handleRecoveryLink);
    }
    const subscription = Linking.addEventListener('url', event => { void handleRecoveryLink(event.url); });
    return () => { active = false; subscription.remove(); };
  }, []);

  const applyProfile = useCallback((item: CookProfile | null) => {
    setProfile(item);
    setBio(item?.bio ?? '');
    const nextAvatar = item?.avatar_path && supabase
      ? supabase.storage.from('avatars').getPublicUrl(item.avatar_path).data.publicUrl
        + '?v=' + encodeURIComponent(item.avatar_path)
      : null;
    setAvatarUrl(nextAvatar);
    onAvatarChanged?.(nextAvatar);
  }, [onAvatarChanged]);

  const loadProfile = useCallback(async (id: string) => {
    try {
      const item = await readProfile(id);
      if (currentUserId.current === id) applyProfile(item);
    } catch (cause) {
      if (currentUserId.current === id) setError(cause instanceof Error ? cause.message : 'Could not load profile.');
    }
  }, [applyProfile]);

  useEffect(() => {
    if (!supabase) return;
    let live = true;
    const applyUser = (next: User | null) => {
      if (!live) return;
      if (currentUserId.current !== (next?.id ?? null)) {
        currentUserId.current = next?.id ?? null;
        setProfile(null);
        setAvatarUrl(null);
        setBio('');
        setMyRecipes([]);
        setTransferredLocalIds([]);
        onAvatarChanged?.(null);
      }
      setUser(next);
      setReady(true);
    };
    supabase.auth.getSession().then(({ data, error }) => {
      if (!live) return;
      if (error) setError(error.message);
      applyUser(data.session?.user ?? null);
    }).catch(() => {
      if (live) { setError('Could not check your account. Please try again.'); setReady(true); }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      applyUser(session?.user ?? null);
    });
    return () => { live = false; subscription.unsubscribe(); };
  }, [onAvatarChanged]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void readProfile(userId).then(item => {
      if (active) applyProfile(item);
    }).catch(cause => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not load profile.');
    });
    return () => { active = false; };
  }, [userId, applyProfile]);

  useEffect(() => {
    let active = true;
    loadPublishedRecipes().then(items => {
      if (active) setLocalRecipes(items);
    }).catch(() => {
      if (active) setRecipesError('Your earlier locally saved recipes could not be loaded on this device.');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    loadMyCommunityRecipes(userId).then(items => {
      if (active) { setMyRecipes(items); setRecipesError(''); }
    }).catch(() => {
      if (active) setRecipesError('Your online recipes could not be loaded right now.');
    });
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    transferredLocalRecipeIds(userId).then(ids => {
      if (active) setTransferredLocalIds(ids);
    }).catch(() => {});
    return () => { active = false; };
  }, [userId]);

  const transferLocalRecipe = async (recipe: PublishedRecipe) => {
    if (!user || transferringId !== null || transferredLocalIds.includes(recipe.id)) return;
    setError('');
    setMessage('');
    setTransferringId(recipe.id);
    try {
      const published = await transferLocalRecipeToCommunity(recipe);
      setMyRecipes(current => [published, ...current]);
      // Read storage marker back instead of relying only on the local state.
      const marker = await transferredLocalRecipeIds(user.id);
      setTransferredLocalIds(marker.includes(recipe.id) ? marker : [...marker, recipe.id]);
      setMessage('Recipe uploaded to your account! You can now open it on Windows and Linux. The original is still saved on this device.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not transfer this recipe. The original is still safely saved here.');
    } finally {
      setTransferringId(null);
    }
  };

  const submit = async () => {
    if (!supabase || busy) return;
    setError('');
    setMessage('');
    if (!email.trim() || password.length < 8) {
      setError('Enter your email and a password of at least 8 characters.');
      return;
    }
    if (mode === 'register' && name.trim().length < 2) {
      setError('Enter your full name.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'register') {
        const { error: signUpError, data } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: { data: { full_name: name.trim() } },
        });
        if (signUpError) throw signUpError;
        if (!data.session) setMessage('Account request received. Check your email for a confirmation link, then log in.');
        else setMessage('Welcome to The Recipe Spot!');
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(), password,
        });
        if (signInError) throw signInError;
        setPassword('');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };


  const requestPasswordReset = async () => {
    if (!supabase || busy) return;
    setError('');
    setMessage('');
    const normalized = recoveryEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    try {
      const redirectTo = Platform.OS === 'web' && typeof window !== 'undefined'
        ? window.location.origin + '/profile'
        : ExpoLinking.createURL('profile');
      const { error: requestError } = await supabase.auth.resetPasswordForEmail(normalized, { redirectTo });
      if (requestError) throw requestError;
      setRecoveryEmail(normalized);
      setRecoveryStep('waiting');
      setMessage('If this email has an account, a password reset link will arrive. Open that link on this device and return to The Recipe Spot.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not request a reset. Please try again later.');
    } finally {
      setBusy(false);
    }
  };

  const finishPasswordReset = async () => {
    if (!supabase || busy) return;
    setError('');
    setMessage('');
    if (recoveryPassword.length < 8) {
      setError('Your new password must have at least 8 characters.');
      return;
    }
    if (recoveryPassword !== recoveryConfirm) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password: recoveryPassword });
      if (updateError) throw updateError;
      // A reset code creates a temporary authenticated session. End it after
      // changing the password so the user can log in with the new password.
      const { error: signOutError } = await supabase.auth.signOut();
      setRecoveryPassword('');
      setRecoveryConfirm('');
      setPassword('');
      setEmail(recoveryEmail);
      setMode('login');
      setRecoveryStep('none');
      setMessage(signOutError
        ? 'Password updated. You may still be signed in; log out before signing in again.'
        : 'Password updated! Log in using your new password.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not change your password. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const saveProfile = async () => {
    if (!supabase || !user || busy) return;
    if ((profile?.full_name ?? name).trim().length < 2) {
      setError('Please provide your name.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { error: updateError } = await supabase.from('profiles').update({
        full_name: (profile?.full_name ?? name).trim(),
        bio: bio.trim(),
      }).eq('id', user.id);
      if (updateError) throw updateError;
      await loadProfile(user.id);
      setMessage('Your profile is saved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save profile.');
    } finally {
      setBusy(false);
    }
  };

  const pickAvatar = async () => {
    if (!supabase || !user || busy) return;
    setError('');
    setMessage('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1],
        quality: 0.7, base64: true,
      });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      if (!asset.base64) throw new Error('Could not read this photo. Please try another.');
      setBusy(true);
      const path = user.id + '/profile-' + Date.now() + '.jpg';
      const { error: uploadError } = await supabase.storage.from('avatars').upload(
        path, decode(asset.base64), { contentType: asset.mimeType ?? 'image/jpeg', upsert: false }
      );
      if (uploadError) throw uploadError;
      await trackUploadedPhoto('avatars', path);
      const { error: updateError } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', user.id);
      if (updateError) throw updateError; // Queued cleanup checks whether the save committed.
      await loadProfile(user.id);
      setMessage('Your profile photo is updated!');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not upload profile photo.');
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    if (!supabase || busy) return;
    setBusy(true);
    setError('');
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError(signOutError.message);
    else { setProfile(null); setAvatarUrl(null); onAvatarChanged?.(null); setMessage('Signed out.'); }
    setBusy(false);
  };

  // Edit as a page rather than nested Modal; reliable on web and Expo Go.
  if (editingRecipe || editingLocalRecipe) {
    const original = editingRecipe ?? editingLocalRecipe!;
    return (
      <PublishRecipeForm
        key={(editingRecipe ? 'online-' : 'local-') + original.id}
        existingRecipe={original}
        onClose={() => { setEditingRecipe(null); setEditingLocalRecipe(null); }}
        onUpdate={async (changes, photo, removePhoto) => {
          if (editingRecipe) {
            const updated = await updateCommunityRecipe(editingRecipe, changes, photo, removePhoto);
            setMyRecipes(current => current.map(item => item.id === updated.id ? updated : item));
            setEditingRecipe(null);
            setExpandedRecipe(updated.id);
            setMessage('Your recipe has been updated for everyone!');
          } else {
            // Keep original device-only photos unless replaced or explicitly removed.
            const newPhotoUri = photo
              ? await keepRecipePhoto(photo)
              : removePhoto ? undefined : editingLocalRecipe?.photoUri;
            const updated: PublishedRecipe = {
              ...changes,
              ...(newPhotoUri ? { photoUri: newPhotoUri } : {}),
            };
            // Read current storage before saving, so we don't overwrite another
            // locally published recipe with a stale list.
            const current = await loadPublishedRecipes();
            if (!current.some(item => item.id === original.id)) {
              throw new Error('This local recipe is no longer stored on this device.');
            }
            const next = current.map(item => item.id === original.id ? updated : item);
            await savePublishedRecipes(next);
            if (original.photoUri && original.photoUri !== newPhotoUri && !next.some(item => item.photoUri === original.photoUri)) {
              await removeKeptRecipePhoto(original.photoUri);
            }
            setLocalRecipes(next);
            setEditingLocalRecipe(null);
            setMessage('Your locally saved recipe was updated! It is still private to this device.');
          }
        }}
      />
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.back}><Text style={styles.backText}>‹ Back to recipes</Text></Pressable>
          <Text style={styles.eyebrow}>THE RECIPE SPOT</Text>
          <Text style={styles.title}>{user ? 'My Profile 👩🏽‍🍳' : 'Welcome, home cook!'}</Text>
          <Text style={styles.subtitle}>{user ? 'Add a photo and tell our community a little about your kitchen.' : 'Create an account to start your cooking journey.'}</Text>

          {!isAuthConfigured && (
            <View style={styles.notice}>
              <Text style={styles.noticeTitle}>Account setup is not connected yet</Text>
              <Text style={styles.noticeText}>Online accounts are temporarily unavailable. Please try again later.</Text>
            </View>
          )}
          {!ready && <ActivityIndicator color="#875244" />}
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          {!!message && <Text style={styles.success}>{message}</Text>}

          {ready && isAuthConfigured && !user && recoveryStep === 'none' && (
            <>
              <View style={styles.tabs}>
                <Pressable onPress={() => { setMode('register'); setError(''); setMessage(''); }} style={[styles.tab, mode === 'register' && styles.tabActive]}><Text style={[styles.tabText, mode === 'register' && styles.tabTextActive]}>Register</Text></Pressable>
                <Pressable onPress={() => { setMode('login'); setError(''); setMessage(''); }} style={[styles.tab, mode === 'login' && styles.tabActive]}><Text style={[styles.tabText, mode === 'login' && styles.tabTextActive]}>Log in</Text></Pressable>
              </View>
              {mode === 'register' && <>
                <Text style={styles.label}>Full name</Text>
                <TextInput accessibilityLabel="Full name" style={styles.input} value={name} onChangeText={setName} autoCapitalize="words" placeholder="Your name" placeholderTextColor="#95837B" />
              </>}
              <Text style={styles.label}>Email</Text>
              <TextInput accessibilityLabel="Email" style={styles.input} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="you@example.com" placeholderTextColor="#95837B" />
              <Text style={styles.label}>Password</Text>
              <TextInput accessibilityLabel="Password" style={styles.input} value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="At least 8 characters" placeholderTextColor="#95837B" />
              <Pressable onPress={submit} disabled={busy} style={[styles.primary, busy && styles.disabled]}><Text style={styles.primaryText}>{busy ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Log in'}</Text></Pressable>
              {mode === 'register' && <Text style={styles.help}>You may need to confirm your email before logging in.</Text>}
              {mode === 'login' && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Forgot password"
                  onPress={() => {
                    setRecoveryEmail(email);
                    setRecoveryStep('email');
                    setError('');
                    setMessage('');
                  }}
                  style={styles.forgotButton}
                >
                  <Text style={styles.forgotText}>Forgot password?</Text>
                </Pressable>
              )}
            </>
          )}

          {ready && isAuthConfigured && recoveryStep !== 'none' && (
            <View>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setError('');
                  setMessage('');
                  setRecoveryStep('none');
                  setRecoveryPassword('');
                  setRecoveryConfirm('');
                  setMode('login');
                }}
                style={styles.backRecovery}
              >
                <Text style={styles.backText}>‹ Back to login</Text>
              </Pressable>
              <Text style={styles.recoveryHeading}>
                {recoveryStep === 'email' ? 'Reset your password' : recoveryStep === 'waiting' ? 'Check your email' : 'Choose a new password'}
              </Text>
              {recoveryStep === 'email' && (
                <>
                  <Text style={styles.recoveryNote}>Enter your account email. We will send you a secure password reset link.</Text>
                  <Text style={styles.label}>Email address</Text>
                  <TextInput
                    accessibilityLabel="Recovery email address"
                    style={styles.input}
                    value={recoveryEmail}
                    onChangeText={setRecoveryEmail}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    autoComplete="email"
                    placeholder="you@example.com"
                    placeholderTextColor="#95837B"
                  />
                  <Pressable accessibilityRole="button" onPress={requestPasswordReset} disabled={busy} style={[styles.primary, busy && styles.disabled]}>
                    <Text style={styles.primaryText}>{busy ? 'Sending…' : 'Send reset link'}</Text>
                  </Pressable>
                </>
              )}
              {recoveryStep === 'waiting' && (
                <>
                  <Text style={styles.recoveryNote}>
                    Check the inbox and spam folder for {recoveryEmail}. Tap the password reset link in that email.
                    When The Recipe Spot opens again, you can set your new password here.
                  </Text>
                  <Pressable accessibilityRole="button" onPress={requestPasswordReset} disabled={busy} style={[styles.primary, busy && styles.disabled]}>
                    <Text style={styles.primaryText}>{busy ? 'Sending…' : 'Resend reset link'}</Text>
                  </Pressable>
                  <Text style={styles.help}>The link may expire. If it opens the wrong page, check that your Supabase redirect URL settings are configured.</Text>
                </>
              )}
              {recoveryStep === 'password' && (
                <>
                  <Text style={styles.recoveryNote}>Choose a new password for your Recipe Spot account.</Text>
                  <Text style={styles.label}>New password</Text>
                  <TextInput
                    accessibilityLabel="New password"
                    style={styles.input}
                    secureTextEntry
                    autoComplete="new-password"
                    value={recoveryPassword}
                    onChangeText={setRecoveryPassword}
                    placeholder="At least 8 characters"
                    placeholderTextColor="#95837B"
                  />
                  <Text style={styles.label}>Confirm new password</Text>
                  <TextInput
                    accessibilityLabel="Confirm new password"
                    style={styles.input}
                    secureTextEntry
                    autoComplete="new-password"
                    value={recoveryConfirm}
                    onChangeText={setRecoveryConfirm}
                    placeholder="Repeat your new password"
                    placeholderTextColor="#95837B"
                  />
                  <Pressable accessibilityRole="button" onPress={finishPasswordReset} disabled={busy} style={[styles.primary, busy && styles.disabled]}>
                    <Text style={styles.primaryText}>{busy ? 'Updating…' : 'Save new password'}</Text>
                  </Pressable>
                </>
              )}
            </View>
          )}
          {ready && user && recoveryStep === 'none' && (
            <>
              <Pressable accessibilityRole="button" style={styles.primary}
                onPress={() => router.push({ pathname: '/social', params: { view: 'followers' } })}>
                <Text style={styles.primaryText}>Followers</Text>
              </Pressable>
              <Pressable onPress={pickAvatar} disabled={busy} accessibilityRole="button" accessibilityLabel="Change profile photo" style={styles.avatarBox}>
                {avatarUrl ? <Image source={{ uri: avatarUrl }} style={styles.avatar} /> : <Text style={styles.placeholderAvatar}>📷</Text>}
              </Pressable>
              <Text style={styles.avatarHelp}>Tap to {avatarUrl ? 'change' : 'add'} your profile photo</Text>
              <Text style={styles.label}>Your display name</Text>
              <TextInput accessibilityLabel="Profile name" value={profile?.full_name ?? name} onChangeText={value => setProfile(current => ({
                id: user.id, full_name: value, bio: current?.bio ?? '', avatar_path: current?.avatar_path ?? null,
                updated_at: current?.updated_at ?? new Date().toISOString(),
              }))} style={styles.input} placeholder="Your name" placeholderTextColor="#95837B" />
              <Text style={styles.label}>About me</Text>
              <TextInput accessibilityLabel="Profile bio" value={bio} onChangeText={setBio} style={[styles.input, styles.bio]} multiline placeholder="What do you love cooking or baking?" placeholderTextColor="#95837B" />
              <Text style={styles.email}>Email: {user.email}</Text>
              <Pressable onPress={saveProfile} disabled={busy} style={[styles.primary, busy && styles.disabled]}><Text style={styles.primaryText}>{busy ? 'Saving…' : 'Save profile'}</Text></Pressable>
              <Text style={styles.recipesTitle}>My Recipes · {myRecipes.length + localRecipes.length}</Text>
              <Text style={styles.recipesDescription}>Manage your online recipes and the earlier recipes saved on this device.</Text>
              {!!recipesError && <Text style={styles.error}>{recipesError}</Text>}
              {myRecipes.length === 0 && localRecipes.length === 0 && <Text style={styles.emptyRecipes}>No community recipes yet. Share your first one from the home screen! 🍲</Text>}
              {myRecipes.map(recipe => (
                <View key={recipe.id} style={styles.recipeCard}>
                  <Pressable accessibilityRole="button" onPress={() => recipe.photoUri && setViewingRecipePhoto(recipe.photoUri)} style={styles.recipePhotoBox}>
                    {recipe.photoUri
                      ? <RecipePhoto uri={recipe.photoUri} style={styles.recipePhoto} />
                      : <Text style={styles.recipeEmoji}>{recipe.emoji}</Text>}
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => setExpandedRecipe(old => old === recipe.id ? null : recipe.id)} style={styles.recipeBody}>
                    <Text style={styles.recipeTitle}>{recipe.name}</Text>
                    <Text style={styles.recipeMeta}>{recipe.category} · {recipe.minutes} min · {recipe.servings} servings</Text>
                    <Text style={styles.recipeAction}>{expandedRecipe === recipe.id ? 'Hide details ▴' : 'View recipe ▾'}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => { setMessage(''); setEditingRecipe(recipe); }}
                    accessibilityRole="button"
                    accessibilityLabel={'Edit recipe ' + recipe.name}
                    style={styles.editRecipeButton}
                  >
                    <Text style={styles.editRecipeText}>✎ Edit recipe</Text>
                  </Pressable>
                  {expandedRecipe === recipe.id && (
                    <View style={styles.recipeExpanded}>
                      <Text style={styles.recipeDescription}>{recipe.description}</Text>
                      <Text style={styles.recipeHeading}>Ingredients</Text>
                      {recipe.ingredients.map((ingredient, index) => <Text key={index} style={styles.recipeLine}>• {ingredient}</Text>)}
                      <Text style={styles.recipeHeading}>Method</Text>
                      {recipe.steps.map((instruction, index) => <Text key={index} style={styles.recipeLine}>{index + 1}. {instruction}</Text>)}
                    </View>
                  )}
                  <DeleteConfirmation label={`Delete recipe ${recipe.name}`}
                    description="This removes your published recipe and its saved bookmarks. Its photo will also be removed."
                    onDelete={async () => {
                      await deleteCommunityRecipe(recipe);
                      setMyRecipes(current => current.filter(item => item.id !== recipe.id));
                      setMessage('Recipe deleted.');
                    }} />
                </View>
              ))}
              {localRecipes.length > 0 && (
                <View style={styles.localSection}>
                  <Text style={styles.localSectionTitle}>Saved on this device · {localRecipes.length}</Text>
                  <Text style={styles.recipesDescription}>These are older recipes saved in this device or browser. Tap Upload to my account to share them online. Your original stays here.</Text>
                  {localRecipes.map(recipe => (
                    <View key={recipe.id} style={styles.localRecipeCard}>
                      <Text style={styles.localRecipe}>• {recipe.name}</Text>
                      {transferredLocalIds.includes(recipe.id) ? (
                        <Text style={styles.transferredStatus}>✓ Uploaded to your account</Text>
                      ) : (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={'Upload ' + recipe.name + ' to my account'}
                          disabled={transferringId !== null}
                          onPress={() => { void transferLocalRecipe(recipe); }}
                          style={[styles.transferRecipeButton, transferringId !== null && styles.disabled]}
                        >
                          <Text style={styles.transferRecipeText}>{transferringId === recipe.id ? 'Uploading recipe and photo…' : '☁ Upload to my account'}</Text>
                        </Pressable>
                      )}
                      <Pressable
                        onPress={() => { setMessage(''); setEditingLocalRecipe(recipe); }}
                        accessibilityRole="button"
                        accessibilityLabel={'Edit local recipe ' + recipe.name}
                        style={styles.editRecipeButton}
                      >
                        <Text style={styles.editRecipeText}>✎ Edit recipe</Text>
                      </Pressable>
                      <DeleteConfirmation label={`Delete local recipe ${recipe.name}`}
                        description="This removes the recipe from this device. An uploaded community copy is managed separately."
                        onDelete={async () => {
                          const current = await loadPublishedRecipes();
                          await savePublishedRecipes(current.filter(item => item.id !== recipe.id));
                          const bookmarks = await loadSavedRecipeIds();
                          await saveSavedRecipeIds(bookmarks.filter(id => id !== recipe.id));
                          if (recipe.photoUri && !current.some(item => item.id !== recipe.id && item.photoUri === recipe.photoUri)) {
                            await removeKeptRecipePhoto(recipe.photoUri);
                          }
                          setLocalRecipes(current.filter(item => item.id !== recipe.id));
                          setMessage('Device recipe deleted.');
                        }} />
                    </View>
                  ))}
                </View>
              )}
              <Pressable onPress={signOut} disabled={busy} style={styles.secondary}><Text style={styles.secondaryText}>Log out</Text></Pressable>
              <BlockedCooks key={user.id} accountId={user.id} />
              <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => router.push('/drafts')}>
                <Text style={styles.secondaryText}>Recipe drafts on this device</Text>
              </Pressable>
              <DeleteConfirmation key={'delete-' + user.id} label="Delete account" passwordRequired
                description="This removes your account, profile, community recipes, messages, follows, account bookmarks and uploaded photos. Device-only recipes stay on this device."
                onDelete={async currentPassword => {
                  if (!supabase) throw new Error('Sign in again to delete your account.');
                  const deletingId = user.id;
                  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
                  if (sessionError || sessionData.session?.user.id !== deletingId) {
                    throw new Error('Your account changed. Reopen your profile before deleting it.');
                  }
                  const { data, error } = await supabase.functions.invoke('delete-account', {
                    headers: { Authorization: 'Bearer ' + sessionData.session.access_token },
                    body: { password: currentPassword, confirmation: 'DELETE' },
                  });
                  if (error || !data?.deleted) throw new Error('Account deletion could not finish. Check your current password and connection, then retry. Some photos may already be removed.');
                  if (currentUserId.current !== deletingId) return;
                  await supabase.auth.signOut({ scope: 'local' });
                  setUser(null); setProfile(null); setAvatarUrl(null); onAvatarChanged?.(null);
                  setMessage('Your account has been deleted.');
                }} />
            </>
          )}
          <Text style={styles.help}>Online recipes, profile details and account bookmarks sync with your Recipe Spot account. Earlier device-only recipes stay on this device until you upload them.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/about')} style={styles.secondary}>
            <Text style={styles.secondaryText}>Privacy, terms & support</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
      <FullPhotoViewer uri={viewingRecipePhoto} onClose={() => setViewingRecipePhoto(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFF9F5' },
  flex: { flex: 1 },
  page: { padding: 20, paddingBottom: 65 },
  back: { marginBottom: 24 },
  backText: { fontSize: 15, color: '#875244', fontWeight: '700' },
  eyebrow: { fontSize: 11, color: '#875244', fontWeight: '800', letterSpacing: 1, marginBottom: 7 },
  title: { fontSize: 29, color: '#372A25', fontWeight: '800', marginBottom: 10 },
  subtitle: { fontSize: 14, lineHeight: 21, color: '#8C7870', marginBottom: 25 },
  tabs: { flexDirection: 'row', gap: 10, marginBottom: 24 },
  tab: { flex: 1, padding: 13, backgroundColor: '#F1E7E0', borderRadius: 14, alignItems: 'center' },
  tabActive: { backgroundColor: '#875244' },
  tabText: { color: '#875244', fontSize: 14, fontWeight: '800' },
  tabTextActive: { color: '#FFFFFF' },
  label: { color: '#372A25', fontSize: 14, fontWeight: '700', marginBottom: 7 },
  input: { backgroundColor: '#FFFFFF', color: '#372A25', padding: 14, fontSize: 14, borderWidth: 1, borderColor: '#EDE1DA', borderRadius: 13, marginBottom: 20 },
  bio: { minHeight: 100, textAlignVertical: 'top' },
  primary: { backgroundColor: '#875244', padding: 16, alignItems: 'center', borderRadius: 14, marginTop: 6, marginBottom: 12 },
  primaryText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  disabled: { opacity: 0.6 },
  secondary: { padding: 15, alignItems: 'center', borderRadius: 14, backgroundColor: '#F1E7E0', marginTop: 7 },
  secondaryText: { color: '#875244', fontWeight: '800' },
  help: { fontSize: 11, color: '#8C7870', lineHeight: 17, marginTop: 14 },
  email: { fontSize: 12, color: '#8C7870', marginBottom: 10 },
  notice: { backgroundColor: '#F5E6DE', borderRadius: 16, padding: 20, marginBottom: 22 },
  noticeTitle: { color: '#875244', fontSize: 16, fontWeight: '800', marginBottom: 7 },
  noticeText: { color: '#6E594F', lineHeight: 20, fontSize: 13 },
  success: { backgroundColor: '#E0EEDB', color: '#345C37', padding: 12, borderRadius: 10, marginBottom: 15, lineHeight: 20 },
  error: { backgroundColor: '#FCE8E8', color: '#9E2E2E', padding: 12, borderRadius: 10, marginBottom: 15, lineHeight: 20 },
  avatarBox: { width: 122, height: 122, borderRadius: 61, alignSelf: 'center', marginTop: 5, overflow: 'hidden', backgroundColor: '#F1E7E0', justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#875244' },
  avatar: { width: '100%', height: '100%' },
  placeholderAvatar: { fontSize: 49 },
  forgotButton: { alignItems: 'center', paddingVertical: 16, marginTop: 4 },
  forgotText: { fontSize: 14, fontWeight: '800', color: '#875244' },
  backRecovery: { alignSelf: 'flex-start', paddingVertical: 10, marginBottom: 15 },
  recoveryHeading: { fontSize: 20, fontWeight: '800', color: '#372A25', marginBottom: 10 },
  recoveryNote: { fontSize: 13, color: '#8C7870', lineHeight: 20, marginBottom: 22 },
  recipesTitle: { fontSize: 20, fontWeight: '800', color: '#372A25', marginTop: 28, marginBottom: 8 },
  recipesDescription: { fontSize: 12, color: '#8C7870', lineHeight: 19, marginBottom: 16 },
  emptyRecipes: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16, color: '#8C7870', fontSize: 13, lineHeight: 20 },
  recipeCard: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: '#FFFFFF', borderColor: '#EDE1DA', borderWidth: 1, borderRadius: 14, padding: 10, marginBottom: 12 },
  recipePhotoBox: { width: 86, height: 86, borderRadius: 10, backgroundColor: '#F1E7E0', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  recipePhoto: { width: '100%', height: '100%' },
  recipeEmoji: { fontSize: 38 },
  recipeBody: { flex: 1, padding: 12, justifyContent: 'center' },
  recipeTitle: { fontSize: 15, fontWeight: '800', color: '#372A25' },
  recipeMeta: { fontSize: 12, color: '#8C7870', marginTop: 5 },
  recipeAction: { fontSize: 12, color: '#875244', fontWeight: '800', marginTop: 8 },
  recipeExpanded: { width: '100%', padding: 12, borderTopWidth: 1, borderColor: '#EDE1DA', marginTop: 10 },
  recipeDescription: { color: '#372A25', fontSize: 13, lineHeight: 19 },
  recipeHeading: { color: '#875244', fontSize: 14, fontWeight: '800', marginTop: 12, marginBottom: 7 },
  recipeLine: { color: '#372A25', fontSize: 13, lineHeight: 21, marginBottom: 5 },
  localSection: { marginTop: 15, borderTopWidth: 1, borderColor: '#EDE1DA', paddingTop: 8 },
  localRecipe: { fontSize: 13, color: '#765D51', marginBottom: 7 },
  localSectionTitle: { color: '#875244', fontSize: 15, fontWeight: '800', marginTop: 8, marginBottom: 8 },
  transferRecipeButton: { backgroundColor: '#875244', padding: 12, borderRadius: 10, alignItems: 'center', marginTop: 8 },
  transferRecipeText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  transferredStatus: { color: '#376A42', fontWeight: '800', fontSize: 12, paddingVertical: 8 },
  localRecipeCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#EDE1DA', padding: 12, borderRadius: 14, marginBottom: 10 },
  editRecipeButton: { width: '100%', alignItems: 'center', paddingVertical: 11, marginTop: 8, borderRadius: 10, backgroundColor: '#F1E7E0' },
  editRecipeText: { color: '#875244', fontSize: 13, fontWeight: '800' },

  avatarHelp: { color: '#875244', textAlign: 'center', fontSize: 12, marginTop: 9, marginBottom: 26 },
});
