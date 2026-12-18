import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { reportContent } from '../lib/communitySafety';

type Props = { recipeId?: number; cookId?: string; messageId?: number };
export default function ReportContent(target: Props) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const submit = async () => {
    if (pending.current || reason.trim().length < 5) return;
    pending.current = true; setBusy(true); setStatus('');
    try {
      await reportContent(reason, target);
      setOpen(false); setReason(''); setStatus('Report sent for review.');
    } catch (cause) { setStatus(cause instanceof Error ? cause.message : 'Could not send report.'); }
    finally { pending.current = false; setBusy(false); }
  };
  return <View style={styles.box}>
    {!open ? <Pressable accessibilityRole="button" onPress={() => { setOpen(true); setStatus(''); }} style={styles.button}>
      <Text style={styles.link}>Report {target.messageId ? 'message' : target.recipeId ? 'recipe' : 'cook'}</Text>
    </Pressable> : <>
      <Text style={styles.text}>Tell us what needs review: harassment, spam, unsafe advice or inappropriate content. Avoid including personal information.</Text>
      <TextInput accessibilityLabel="Reason for report" value={reason} onChangeText={setReason} maxLength={1000}
        multiline editable={!busy} placeholder="Describe the issue (5–1000 characters)" placeholderTextColor="#765D51" style={styles.input} />
      <Pressable accessibilityRole="button" disabled={busy || reason.trim().length < 5} onPress={() => void submit()} style={styles.button}>
        <Text style={styles.link}>{busy ? 'Sending…' : 'Send report'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => setOpen(false)} style={styles.button}><Text style={styles.link}>Cancel</Text></Pressable>
    </>}
    {!!status && <Text accessibilityLiveRegion="polite" style={styles.text}>{status}</Text>}
  </View>;
}
const styles = StyleSheet.create({
  box: { marginVertical: 8 }, button: { paddingVertical: 12, minHeight: 44 },
  link: { color: '#875244', fontWeight: '700', fontSize: 13 }, text: { color: '#59453C', lineHeight: 20, fontSize: 13 },
  input: { backgroundColor: '#FFF', color: '#372A25', borderWidth: 1, borderColor: '#CDB9AC', borderRadius: 12,
    padding: 12, minHeight: 90, textAlignVertical: 'top', marginTop: 10 },
});
