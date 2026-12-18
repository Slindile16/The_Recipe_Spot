import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isAuthConfigured, supabase } from '../lib/supabase';

type Message = { role: 'user' | 'assistant'; content: string };
const starters = [
  'What can I make with rice, eggs and spinach?',
  'How can I make my sauce less salty?',
  'How do I change a recipe from 4 servings to 2?',
];

export default function KitchenAssistant() {
  const router = useRouter();
  const [account, setAccount] = useState<{ id: string | null; ready: boolean; error: string }>({
    id: null, ready: !isAuthConfigured, error: '',
  });
  const [authRetry, setAuthRetry] = useState(0);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let active = true;
    let authChanged = false;
    void client.auth.getSession().then(({ data, error }) => {
      if (!active || authChanged) return;
      setAccount({ id: data.session?.user.id ?? null, ready: true, error: error ? 'Could not check your account.' : '' });
    }).catch(() => {
      if (active && !authChanged) setAccount({ id: null, ready: true, error: 'Could not check your account.' });
    });
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      authChanged = true;
      if (active) setAccount({ id: session?.user.id ?? null, ready: true, error: '' });
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, [authRetry]);

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to recipes" hitSlop={10}
            onPress={() => router.canGoBack() ? router.back() : router.replace('/')}>
            <Text style={styles.link}>‹ Back</Text>
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>Kitchen assistant</Text>
          <Text style={styles.subtitle}>A little help for your next delicious dish.</Text>
        </View>
        {!account.ready ? <View style={styles.gate}><ActivityIndicator color="#875244" /><Text style={styles.body}>Checking your account…</Text></View>
          : !isAuthConfigured ? <View style={styles.gate}><Text style={styles.body}>Your kitchen assistant is unavailable right now. Please try again later.</Text></View>
          : account.error ? <View style={styles.gate}>
            <Text accessibilityRole="alert" style={styles.body}>{account.error}</Text>
            <Pressable accessibilityRole="button" style={styles.primary} onPress={() => {
              setAccount({ id: null, ready: false, error: '' }); setAuthRetry(value => value + 1);
            }}><Text style={styles.primaryText}>Try again</Text></Pressable>
          </View>
          : !account.id ? <View style={styles.gate}>
            <Text style={styles.welcome}>Your cooking questions, answered</Text>
            <Text style={styles.body}>Sign in to ask about ingredients, measurements, meal ideas and cooking techniques.</Text>
            <Pressable accessibilityRole="button" style={styles.primary} onPress={() => router.push('/profile')}>
              <Text style={styles.primaryText}>Sign in to chat</Text>
            </Pressable>
          </View>
          : <Conversation key={account.id} />}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Conversation() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const full = messages.length >= 60;

  useEffect(() => () => { pending.current?.abort(); }, []);

  const send = async () => {
    const question = draft.trim();
    const client = supabase;
    if (!client || !question || question.length > 1000 || pending.current || full) return;
    const controller = new AbortController();
    pending.current = controller;
    const previous = messages;
    const next: Message[] = [...previous, { role: 'user', content: question }];
    setMessages(next);
    setDraft('');
    setLoading(true);
    setError('');
    try {
      const { data, error: failure } = await client.functions.invoke<{ reply: string }>('kitchen-assistant', {
        body: { messages: next.slice(-11) }, signal: controller.signal, timeout: 30000,
      });
      if (controller.signal.aborted) return;
      if (failure) {
        const context = failure.context;
        const details = context instanceof Response ? await context.json().catch(() => null) : null;
        const fallback = context instanceof Response && context.status === 404
          ? 'Your kitchen assistant is not available yet. Please try again later.'
          : context instanceof Response && context.status === 401
            ? 'Please sign in again to continue chatting.'
            : 'Could not reach your kitchen assistant. Please try again.';
        throw new Error(typeof details?.error === 'string' ? details.error : fallback);
      }
      if (typeof data?.reply !== 'string' || !data.reply.trim() || data.reply.length > 2000) {
        throw new Error('No complete answer was available. Please try again.');
      }
      setMessages([...next, { role: 'assistant', content: data.reply.trim() }]);
    } catch (cause) {
      if (controller.signal.aborted) return;
      setMessages(previous);
      setDraft(question);
      setError(cause instanceof Error ? cause.message : 'Could not reach your kitchen assistant. Please try again.');
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setLoading(false); }
    }
  };

  return (
    <View style={styles.flex}>
      <View style={styles.chatToolbar}>
        <Text style={styles.small}>15 requests per day, shared with other AI tools</Text>
        <Pressable accessibilityRole="button" disabled={loading || !messages.length} hitSlop={8}
          accessibilityLabel="Start a new chat and clear this conversation"
          onPress={() => { setMessages([]); setDraft(''); setError(''); }}>
          <Text style={[styles.link, (loading || !messages.length) && styles.disabled]}>New chat</Text>
        </Pressable>
      </View>
      <ScrollView ref={list} style={styles.flex} contentContainerStyle={styles.thread} keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}>
        {!messages.length && <View style={styles.intro}>
          <Text style={styles.welcome}>What can I help you cook?</Text>
          <Text style={styles.body}>Ask a simple cooking question, then ask follow-ups. I use the recent messages in this chat for context. Try one of these to get started:</Text>
          {starters.map(question => <Pressable key={question} accessibilityRole="button" style={styles.starter}
            onPress={() => setDraft(question)}><Text style={styles.link}>{question}</Text></Pressable>)}
        </View>}
        {messages.map((message, index) => <View key={index} style={[styles.bubble, message.role === 'user' && styles.mine]}>
          <Text style={styles.speaker}>{message.role === 'user' ? 'You' : 'Kitchen assistant · AI'}</Text>
          <Text selectable style={styles.message}>{message.content}</Text>
        </View>)}
        {loading && <View accessibilityLiveRegion="polite" style={styles.thinking}>
          <ActivityIndicator color="#875244" size="small" /><Text style={styles.body}>Thinking about your question…</Text>
        </View>}
        {full && <Text style={styles.body}>Start a new chat to ask more questions.</Text>}
      </ScrollView>
      <View style={styles.composer}>
        {!!error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{error} Your question is ready to send again.</Text>}
        <Text style={styles.small}>Your question and recent chat are sent to Google. This conversation is kept for this session, not saved to your account. Avoid personal information. AI can make mistakes.</Text>
        <TextInput accessibilityLabel="Your cooking question" placeholder="Ask a cooking question…" placeholderTextColor="#8C7870"
          multiline maxLength={1000} editable={!loading && !full} value={draft} onChangeText={setDraft} style={styles.input} />
        <View style={styles.sendRow}>
          <Text style={styles.small}>{draft.length}/1000</Text>
          <Pressable accessibilityRole="button" disabled={loading || !draft.trim() || full}
            style={[styles.primary, styles.send, (loading || !draft.trim() || full) && styles.disabled]} onPress={() => void send()}>
            <Text style={styles.primaryText}>{loading ? 'Asking…' : 'Send question →'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFF9F5' },
  flex: { flex: 1 },
  header: { padding: 20, paddingBottom: 14, gap: 8, borderBottomWidth: 1, borderBottomColor: '#EDE1DA' },
  title: { color: '#372A25', fontSize: 26, fontWeight: '800' },
  subtitle: { color: '#765D51', fontSize: 14 },
  link: { color: '#875244', fontWeight: '700', fontSize: 14 },
  body: { color: '#59453C', fontSize: 14, lineHeight: 21 },
  small: { color: '#765D51', fontSize: 11, lineHeight: 16, flexShrink: 1 },
  gate: { padding: 24, gap: 16 },
  welcome: { color: '#372A25', fontSize: 21, fontWeight: '800' },
  chatToolbar: { paddingHorizontal: 20, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  thread: { padding: 20, paddingTop: 8, gap: 14 },
  intro: { gap: 14 },
  starter: { borderWidth: 1, borderColor: '#E1CFC4', backgroundColor: '#FFF', borderRadius: 14, padding: 15, minHeight: 48, justifyContent: 'center' },
  bubble: { backgroundColor: '#F1E7E0', padding: 15, borderRadius: 16, maxWidth: '94%', alignSelf: 'flex-start', gap: 6 },
  mine: { backgroundColor: '#E8D4C6', alignSelf: 'flex-end' },
  speaker: { color: '#704B3B', fontSize: 11, fontWeight: '800' },
  message: { color: '#372A25', fontSize: 15, lineHeight: 23 },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  composer: { padding: 16, gap: 10, borderTopWidth: 1, borderTopColor: '#EDE1DA', backgroundColor: '#FFF9F5' },
  input: { minHeight: 52, maxHeight: 120, borderWidth: 1, borderColor: '#DCC9BE', borderRadius: 14, padding: 13, color: '#372A25', backgroundColor: '#FFF', fontSize: 15, textAlignVertical: 'top' },
  sendRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  primary: { backgroundColor: '#875244', borderRadius: 13, paddingHorizontal: 20, paddingVertical: 14, alignItems: 'center', minHeight: 48 },
  primaryText: { color: '#FFF', fontWeight: '800', fontSize: 14 },
  send: { alignSelf: 'flex-end' },
  disabled: { opacity: 0.5 },
  error: { color: '#9B3434', fontSize: 13, lineHeight: 19 },
});
