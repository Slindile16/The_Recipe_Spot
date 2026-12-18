import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import PublicCookProfile from '../../components/PublicCookProfile';

export default function CookPage() {
  const { id, name } = useLocalSearchParams<{ id?: string; name?: string }>();
  const router = useRouter();
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return <SafeAreaView style={styles.root}><View style={styles.message}>
      <Text>This cook’s profile link is invalid.</Text>
      <Pressable accessibilityRole="button" onPress={() => router.replace('/')}><Text>Back to recipes</Text></Pressable>
    </View></SafeAreaView>;
  }
  return <PublicCookProfile key={id} cookId={id} fallbackName={typeof name === 'string' ? name : undefined} />;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFF9F5' },
  message: { padding: 24, gap: 20 },
});
