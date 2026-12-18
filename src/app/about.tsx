import React from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

const supportEmail = process.env.EXPO_PUBLIC_SUPPORT_EMAIL || 'slindilemthimunye64@gmail.com';
const sections = [
  ['Privacy', 'Your email and authentication details are processed by Supabase for your account. Your display name, bio, profile photo and published recipes are public. Recipe photos and avatars use public URLs; blocking does not make public content private.'],
  ['Messages and reports', 'Direct messages are available to the conversation participants through the app. Authorized project operators can access backend data for support and moderation. Reports and blocked-cook lists are not public. Reports can be retained for moderation after content or accounts are removed.'],
  ['AI cooking help', 'AI questions and selected conversation context are sent through Supabase to Google Gemini. Kitchen assistant chat stays in screen memory and is not saved as account chat history. Daily request counts are stored to enforce usage limits. Avoid sharing personal information, and independently check allergy and food-safety advice.'],
  ['Device storage', 'The app stores your sign-in session, device recipes/bookmarks and unfinished recipe drafts locally. Drafts and their photos stay on that device, are available to anyone using this app installation and are not account-synced. They never upload automatically. Signed-in account bookmarks sync through Supabase. Device-only recipes stay on that device until you choose to upload them. Clearing app or browser storage can remove local drafts.'],
  ['Deletion', 'You can delete published recipes or your account from My Profile. Account deletion requires your current password and removes your online profile, recipes, messages, follows, account bookmarks and uploaded photos. Failed photo cleanup is retried by the service. Device-only recipes and drafts remain until deleted on the device. Copies other people downloaded and provider backups may persist under their retention settings.'],
  ['Community terms', 'Share recipes and photos you have permission to publish. Do not post harassment, spam, private information or harmful content. Use reports for content that needs review and blocking to stop contact. Project operators may remove content or accounts for abuse.'],
  ['Cooking responsibly', 'Recipes are shared by community members. AI answers can be wrong. Check ingredient labels, allergens, cooking temperatures and storage guidance before preparing food.'],
] as const;

export default function AboutPage() {
  const router = useRouter();
  return <SafeAreaView style={styles.root}><ScrollView contentContainerStyle={styles.page}>
    <Pressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace('/')} style={styles.button}>
      <Text style={styles.link}>‹ Back</Text>
    </Pressable>
    <Text accessibilityRole="header" style={styles.title}>Privacy, terms & support</Text>
    {sections.map(([heading, body]) => <React.Fragment key={heading}>
      <Text accessibilityRole="header" style={styles.heading}>{heading}</Text><Text style={styles.body}>{body}</Text>
    </React.Fragment>)}
    <Text accessibilityRole="header" style={styles.heading}>Support</Text>
    <Text style={styles.body}>For content concerns, use Report on a recipe, cook profile or received message. Manage blocked cooks and delete your account from My Profile.</Text>
    {supportEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail) &&
      <Pressable accessibilityRole="link" style={styles.button} onPress={() => { void Linking.openURL(`mailto:${supportEmail}`); }}>
        <Text style={styles.link}>Email support · {supportEmail}</Text>
      </Pressable>}
  </ScrollView></SafeAreaView>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFF9F5' },
  page: { padding: 22, paddingBottom: 80, maxWidth: 720, width: '100%', alignSelf: 'center' },
  title: { color: '#372A25', fontSize: 27, fontWeight: '800', marginVertical: 20 },
  heading: { color: '#372A25', fontSize: 19, fontWeight: '800', marginTop: 24, marginBottom: 10 },
  body: { color: '#59453C', fontSize: 15, lineHeight: 23 },
  button: { paddingVertical: 14, minHeight: 44 }, link: { color: '#875244', fontSize: 14, fontWeight: '700' },
});
