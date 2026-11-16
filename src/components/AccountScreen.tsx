import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { decode } from 'base64-arraybuffer';
import type { User } from '@supabase/supabase-js';
import { CookProfile, isAuthConfigured, readProfile, supabase } from '../lib/supabase';

type Props = { onClose: () => void; onAvatarChanged?: (url: string | null) => void };
type Mode = 'login' | 'register';

export default function AccountScreen({ onClose, onAvatarChanged }: Props) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<Mode>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [bio, setBio] = useState('');
  const [profile, setProfile] = useState<CookProfile | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadProfile = useCallback(async (id: string) => {
    if (!supabase) return;
    try {
      const item = await readProfile(id);
      setProfile(item);
      setBio(item?.bio ?? '');
      if (item?.avatar_path) {
        const { data } = supabase.storage.from('avatars').getPublicUrl(item.avatar_path);
        const nextAvatar = data.publicUrl + '?v=' + encodeURIComponent(item.avatar_path);
        setAvatarUrl(nextAvatar);
        onAvatarChanged?.(nextAvatar);
      } else {
        setAvatarUrl(null);
        onAvatarChanged?.(null);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load profile.');
    }
  }, [onAvatarChanged]);

  useEffect(() => {
    if (!supabase) { setReady(true); return; }
    let live = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!live) return;
      if (error) setError(error.message);
      setUser(data.session?.user ?? null);
      setReady(true);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (live) setUser(session?.user ?? null);
    });
    return () => { live = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (user) void loadProfile(user.id);
    else { setProfile(null); setAvatarUrl(null); onAvatarChanged?.(null); }
  }, [user?.id, loadProfile]);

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
      const { error: updateError } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', user.id);
      if (updateError) throw updateError;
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
              <Text style={styles.noticeText}>Create a separate Supabase project for The Recipe Spot, apply the included migration, and add its URL and publishable key to your local .env.local file. We have not connected this app to another project's users.</Text>
            </View>
          )}
          {!ready && <ActivityIndicator color="#875244" />}
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          {!!message && <Text style={styles.success}>{message}</Text>}

          {ready && isAuthConfigured && !user && (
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
            </>
          )}
          {ready && user && (
            <>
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
              <Pressable onPress={signOut} disabled={busy} style={styles.secondary}><Text style={styles.secondaryText}>Log out</Text></Pressable>
            </>
          )}
          <Text style={styles.help}>Profile photos and account details will be hosted by your Recipe Spot Supabase project after setup. Recipes and My Cookbook remain local for now.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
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
  avatarHelp: { color: '#875244', textAlign: 'center', fontSize: 12, marginTop: 9, marginBottom: 26 },
});
