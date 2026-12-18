import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import RecipePhoto from './RecipePhoto';

type Props = {
  uri: string | null;
  onClose: () => void;
};

export default function FullPhotoViewer({ uri, onClose }: Props) {
  return (
    <Modal visible={!!uri} animationType="fade" onRequestClose={onClose} transparent={false}>
      <SafeAreaView style={styles.root}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close full photo" onPress={onClose} style={styles.close}>
            <Text style={styles.closeText}>✕ Close</Text>
          </Pressable>
        </View>
        <View style={styles.photoArea}>
          {uri && <RecipePhoto uri={uri} style={styles.fullImage} resizeMode="contain" />}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#16110F' },
  header: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 10, alignItems: 'flex-end' },
  close: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 24, backgroundColor: '#433832' },
  closeText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  photoArea: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4, paddingBottom: 30 },
  fullImage: { width: '100%', height: '100%' },
});
