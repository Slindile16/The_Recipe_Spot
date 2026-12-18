import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

type Props = { label: string; description: string; passwordRequired?: boolean; onDelete: (password: string) => Promise<void> };
export default function DeleteConfirmation({ label, description, passwordRequired, onDelete }: Props) {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const remove = async () => {
    if (pending.current || confirmation !== 'DELETE' || (passwordRequired && !password)) return;
    pending.current = true; setBusy(true); setError('');
    try { await onDelete(password); setPassword(''); setConfirmation(''); setOpen(false); }
    catch (cause) { setPassword(''); setError(cause instanceof Error ? cause.message : 'Deletion failed. Please retry.'); }
    finally { pending.current = false; setBusy(false); }
  };
  return <View style={styles.box}>
    {!open ? <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen(true)} style={styles.button}>
      <Text style={styles.danger}>{label}</Text>
    </Pressable> : <>
      <Text style={styles.text}>{description} This cannot be undone. Type DELETE to confirm.</Text>
      {passwordRequired && <TextInput accessibilityLabel="Current password for account deletion" secureTextEntry
        autoComplete="current-password" value={password} onChangeText={setPassword} editable={!busy}
        placeholder="Current password" placeholderTextColor="#765D51" style={styles.input} />}
      <TextInput accessibilityLabel={`Type DELETE to confirm ${label.toLowerCase()}`} autoCapitalize="characters" autoCorrect={false}
        value={confirmation} onChangeText={setConfirmation} editable={!busy} placeholder="DELETE" placeholderTextColor="#765D51" style={styles.input} />
      {!!error && <Text accessibilityRole="alert" style={styles.danger}>{error}</Text>}
      <Pressable accessibilityRole="button" disabled={busy || confirmation !== 'DELETE' || (!!passwordRequired && !password)}
        onPress={() => void remove()} style={styles.button}>
        <Text style={styles.danger}>{busy ? 'Deleting…' : `Permanently ${label.toLowerCase()}`}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setOpen(false); setPassword(''); setConfirmation(''); setError(''); }} style={styles.button}>
        <Text style={styles.text}>Cancel</Text>
      </Pressable>
    </>}
  </View>;
}
const styles = StyleSheet.create({
  box: { width: '100%', marginVertical: 8 }, button: { padding: 12, minHeight: 44 },
  danger: { color: '#9E2E2E', fontWeight: '700', fontSize: 13 }, text: { color: '#59453C', fontSize: 13, lineHeight: 20 },
  input: { padding: 12, color: '#372A25', backgroundColor: '#FFF', borderWidth: 1, borderColor: '#CDB9AC', borderRadius: 12, marginTop: 10 },
});
