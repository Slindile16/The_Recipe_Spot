import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

const sampleVersions = [
  {
    id: 'classic',
    title: 'Classic family style',
    cook: 'Gogo Mary',
    time: '60 min',
    notes: 'Traditional, soft, saucy pudding.',
    change: 'Uses apricot jam and a warm sauce.',
  },
  {
    id: 'citrus',
    title: 'Citrus twist',
    cook: 'Auntie Nandi',
    time: '55 min',
    notes: 'A brighter take with orange zest.',
    change: 'Adds orange zest to the batter; sauce recipe differs.',
  },
  {
    id: 'eggfree',
    title: 'Egg-free variation',
    cook: 'Chef Busi',
    time: '65 min',
    notes: 'An alternative approach for people avoiding eggs.',
    change: 'Uses an egg-free batter formulation; measurements require testing.',
  },
];

export default function RecipeVersions({ recipeName }: { recipeName: string }) {
  const [active, setActive] = useState('classic');
  const [compare, setCompare] = useState(false);
  const [draftOpen, setDraftOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCook, setDraftCook] = useState('');
  const [draftChange, setDraftChange] = useState('');
  const [drafts, setDrafts] = useState<typeof sampleVersions>([]);
  const [draftError, setDraftError] = useState('');

  const showExamples = recipeName.toLowerCase().includes('malva pudding');
  const versions = showExamples ? [...sampleVersions, ...drafts] : drafts;
  const createDraft = () => {
    if (!draftTitle.trim() || !draftCook.trim() || !draftChange.trim()) {
      setDraftError('Please complete all three fields.');
      return;
    }
    const id = 'draft-' + (drafts.length + 1);
    setDrafts(current => [...current, {
      id,
      title: draftTitle.trim(),
      cook: draftCook.trim(),
      time: 'Time not set',
      notes: 'Your local draft · not published',
      change: draftChange.trim(),
    }]);
    setActive(id);
    setCompare(false);
    setDraftOpen(false);
    setDraftTitle('');
    setDraftCook('');
    setDraftChange('');
    setDraftError('');
  };

  const selected = versions.find(item => item.id === active) ?? sampleVersions[0];
  const original = sampleVersions[0];

  return (
    <View style={styles.wrapper}>
      {showExamples && <>
        <View style={styles.headingRow}>
          <Text style={styles.heading}>One dish, different versions</Text>
          <Text style={styles.count}>{versions.length} versions</Text>
        </View>
        <Text style={styles.intro}>
          Explore how home cooks might make the same dish their own. These are example profiles, not published or tested recipes.
        </Text>
        {versions.map(version => (
          <Pressable
            key={version.id}
            accessibilityRole="button"
            accessibilityLabel={'Explore ' + version.title}
            onPress={() => { setActive(version.id); setCompare(false); }}
            style={[styles.option, active === version.id && styles.optionSelected]}
          >
            <View style={styles.optionHeader}>
              <Text style={styles.optionTitle}>{version.title}</Text>
              <Text style={styles.radio}>{active === version.id ? '●' : '○'}</Text>
            </View>
            <Text style={styles.details}>by {version.cook} · {version.time}</Text>
            <Text style={styles.description}>{version.notes}</Text>
          </Pressable>
        ))}
  
        <View style={styles.focus}>
          <Text style={styles.focusLabel}>SELECTED VERSION</Text>
          <Text style={styles.focusTitle}>{selected.title}</Text>
          <Text style={styles.description}>{selected.change}</Text>
          <Pressable style={styles.compareButton} onPress={() => setCompare(value => !value)}>
            <Text style={styles.compareText}>{compare ? 'Hide comparison' : 'Compare with the classic'}</Text>
          </Pressable>
          {compare && (
            <View style={styles.compareArea}>
              <View style={styles.compareColumn}>
                <Text style={styles.columnTitle}>Original</Text>
                <Text style={styles.details}>{original.cook}</Text>
                <Text style={styles.description}>{original.change}</Text>
              </View>
              <View style={styles.compareColumn}>
                <Text style={styles.columnTitle}>Selected</Text>
                <Text style={styles.details}>{selected.cook}</Text>
                <Text style={styles.description}>{selected.change}</Text>
              </View>
            </View>
          )}
        </View>
      </>}
      <View style={styles.createSection}>
        <Text style={styles.heading}>Made it your way?</Text>
        <Pressable onPress={() => { setDraftOpen(value => !value); setDraftError(''); }} style={styles.createButton}>
          <Text style={styles.createButtonText}>{draftOpen ? 'Cancel' : `My version of ${recipeName}`}</Text>
        </Pressable>
        {draftOpen && (
          <View style={styles.form}>
            <Text style={styles.fieldLabel}>Name your version</Text>
            <TextInput
              accessibilityLabel="Version title"
              value={draftTitle} onChangeText={setDraftTitle}
              style={styles.input} placeholder={`My ${recipeName}`}
              placeholderTextColor="#95837B"
            />
            <Text style={styles.fieldLabel}>Your display name</Text>
            <TextInput
              accessibilityLabel="Your display name"
              value={draftCook} onChangeText={setDraftCook}
              style={styles.input} placeholder="e.g. Sli"
              placeholderTextColor="#95837B"
            />
            <Text style={styles.fieldLabel}>What did you change?</Text>
            <TextInput
              accessibilityLabel="Recipe changes"
              value={draftChange} onChangeText={setDraftChange}
              style={[styles.input, styles.multiline]}
              placeholder="Describe the changes, substitutions, or method you used..."
              placeholderTextColor="#95837B"
              multiline numberOfLines={4}
            />
            {!!draftError && <Text style={styles.error}>{draftError}</Text>}
            <Pressable onPress={createDraft} style={styles.createButton}>
              <Text style={styles.createButtonText}>Save local draft</Text>
            </Pressable>
            <Text style={styles.note}>Drafts are available while this recipe is open.</Text>
          </View>
        )}
      </View>
      {!showExamples && drafts.map(draft => (
        <View key={draft.id} style={styles.option}>
          <Text style={styles.optionTitle}>{draft.title}</Text>
          <Text style={styles.details}>by {draft.cook} · Inspired by {recipeName}</Text>
          <Text style={styles.description}>{draft.change}</Text>
        </View>
      ))}
      {showExamples && <Text style={styles.note}>
        Inspired by Gogo Mary's original Malva Pudding. Original ingredients and instructions below remain unchanged and are only for the classic demo.
      </Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginTop: 8, marginBottom: 26 },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heading: { flex: 1, fontSize: 19, fontWeight: '800', color: '#372A25' },
  count: { color: '#875244', fontSize: 11, fontWeight: '700' },
  intro: { fontSize: 13, color: '#8C7870', lineHeight: 20, marginTop: 9, marginBottom: 12 },
  option: { borderWidth: 1, borderColor: '#EDE1DA', padding: 14, borderRadius: 15, marginBottom: 9, backgroundColor: '#FFFFFF' },
  optionSelected: { borderColor: '#875244', backgroundColor: '#FAF0EA' },
  optionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  optionTitle: { flex: 1, color: '#372A25', fontSize: 14, fontWeight: '800' },
  radio: { color: '#875244', fontSize: 19 },
  details: { fontSize: 12, color: '#8C7870', marginTop: 4 },
  description: { fontSize: 13, lineHeight: 19, color: '#59453D', marginTop: 7 },
  focus: { marginTop: 9, padding: 16, borderRadius: 16, backgroundColor: '#F5E6DE' },
  focusLabel: { fontSize: 10, fontWeight: '800', color: '#875244', letterSpacing: 0.7 },
  focusTitle: { fontSize: 16, fontWeight: '800', color: '#372A25', marginTop: 5 },
  compareButton: { paddingVertical: 11, marginTop: 8, alignSelf: 'flex-start' },
  compareText: { color: '#875244', fontSize: 13, fontWeight: '800' },
  compareArea: { flexDirection: 'row', gap: 10, marginTop: 8 },
  compareColumn: { flex: 1, padding: 10, backgroundColor: '#FFF9F5', borderRadius: 10 },
  columnTitle: { color: '#372A25', fontSize: 12, fontWeight: '800' },
  note: { marginTop: 11, fontSize: 11, color: '#8C7870', lineHeight: 16 },
  createSection: { marginTop: 22, paddingTop: 18, borderTopWidth: 1, borderTopColor: '#EDE1DA' },
  createButton: { backgroundColor: '#875244', borderRadius: 13, padding: 14, alignItems: 'center', marginTop: 4 },
  createButtonText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  form: { marginTop: 18 },
  fieldLabel: { fontSize: 13, fontWeight: '700', color: '#372A25', marginBottom: 6 },
  input: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#EDE1DA', borderRadius: 12, padding: 12, marginBottom: 13, color: '#372A25', fontSize: 14 },
  multiline: { minHeight: 108, textAlignVertical: 'top' },
  error: { color: '#AA3434', marginBottom: 10, fontSize: 12 },
});
