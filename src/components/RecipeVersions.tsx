import { Pressable, StyleSheet, Text } from 'react-native';

export default function RecipeVersions({ recipeName, onCreate }: { recipeName: string; onCreate: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onCreate} style={styles.createButton}>
      <Text style={styles.createButtonText}>{`My version of ${recipeName}`}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  createButton: { backgroundColor: '#875244', borderRadius: 13, padding: 14, alignItems: 'center', marginTop: 12 },
  createButtonText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
});
