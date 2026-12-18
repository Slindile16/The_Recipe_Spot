import React, { useCallback, useRef, useState } from 'react';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { AppState, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import ReportContent from '../components/ReportContent';

type Contact = { cook_id: string; full_name: string; body?: string };
type Message = { id: number; sender_id: string; body: string; created_at: string };
const pageSize = 50;
const messageDay = new Intl.DateTimeFormat('en-ZA', {
  day: 'numeric', month: 'short', year: 'numeric',
});
const messageTime = new Intl.DateTimeFormat('en-ZA', {
  hour: '2-digit', minute: '2-digit', hour12: false,
});

export default function SocialPage() {
  const router = useRouter();
  const { view, cookId, name } = useLocalSearchParams<{ view?: string; cookId?: string; name?: string }>();
  const peer = typeof cookId === 'string' && /^[0-9a-f-]{36}$/i.test(cookId) ? cookId : null;
  const followers = view === 'followers';
  const [account, setAccount] = useState<string | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [older, setOlder] = useState<Message[]>([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [threadBlocked, setThreadBlocked] = useState(false);
  const sendingRef = useRef(false);
  const refresh = useRef<() => Promise<void>>(async () => {});
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const initialPageLoaded = useRef(false);

  const readMessages = useCallback((userId: string, before?: number) => {
    if (!supabase || !peer) throw new Error('Chat is unavailable.');
    const query = supabase.from('direct_messages').select('id, sender_id, body, created_at')
      .or(`and(sender_id.eq.${userId},recipient_id.eq.${peer}),and(sender_id.eq.${peer},recipient_id.eq.${userId})`)
      .order('id', { ascending: false }).limit(pageSize);
    return before === undefined ? query : query.lt('id', before);
  }, [peer]);

  useFocusEffect(useCallback(() => {
    const client = supabase;
    let active = true;
    let inFlight = false;
    let currentUser: string | null = null;
    setLoading(true);
    setAccount(null);
    setContacts([]);
    setMessages([]);
    setOlder([]);
    setHasOlder(false);
    initialPageLoaded.current = false;
    setLoadError('');
    setActionError('');
    setDraft('');
    setThreadBlocked(false);

    const load = async () => {
      if (!active || inFlight) return;
      inFlight = true;
      try {
        if (!client) throw new Error('Online features are unavailable.');
        const { data, error } = await client.auth.getSession();
        if (error) throw error;
        if (!active) return;
        const userId = data.session?.user.id ?? null;
        if (userId !== currentUser) {
          currentUser = userId;
          setContacts([]);
          setMessages([]);
          setOlder([]);
          setDraft('');
        }
        setAccount(userId);
        if (!userId) return;

        if (peer) {
          const { data: blocked, error: blockError } = await client.rpc('is_cook_blocked', { p_cook: peer });
          if (blockError) throw blockError;
          if (active) setThreadBlocked(!!blocked);
          if (blocked) {
            if (active) { setMessages([]); setOlder([]); setDraft(''); setHasOlder(false); setLoadError(''); }
            return;
          }
          const { data: rows, error: readError } = await readMessages(userId);
          if (readError) throw readError;
          if (active) setMessages(previous => {
            const merged = new Map(previous.map(message => [message.id, message]));
            for (const message of rows ?? []) merged.set(message.id, message);
            return [...merged.values()].sort((a, b) => a.id - b.id);
          });
          const newest = rows?.[0];
          if (active && newest && AppState.currentState !== 'background' &&
              (typeof document === 'undefined' || document.visibilityState !== 'hidden')) {
            await client.rpc('mark_dm_thread_read', { p_sender: peer, p_through: newest.id });
          }
          if (active && !initialPageLoaded.current) {
            initialPageLoaded.current = true;
            setHasOlder(rows?.length === pageSize);
          }
        } else {
          const { data: rows, error: readError } = await client.rpc(followers ? 'my_recipe_followers' : 'my_recipe_inbox');
          if (readError) throw readError;
          if (active) setContacts(rows ?? []);
        }
        if (active) setLoadError('');
      } catch {
        if (active) setLoadError('Could not load this screen.');
      } finally {
        inFlight = false;
        if (active) setLoading(false);
      }
    };

    refresh.current = load;
    void load();
    const timer = setInterval(() => void load(), 5000);
    return () => { active = false; clearInterval(timer); };
  }, [followers, peer, readMessages]));

  const send = async () => {
    const body = draft.trim();
    if (!supabase || !account || !peer || !body || sendingRef.current || threadBlocked) return;
    sendingRef.current = true;
    setSending(true);
    setActionError('');
    try {
      const { data, error } = await supabase.from('direct_messages')
        .insert({ recipient_id: peer, body }).select('id, sender_id, body, created_at').single();
      if (error) throw error;
      setDraft('');
      setMessages(previous => previous.some(message => message.id === data.id)
        ? previous : [...previous, data].sort((a, b) => a.id - b.id));
      list.current?.scrollToEnd({ animated: true });
    } catch {
      setActionError('Could not send your message. Please try again.');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const loadEarlier = async () => {
    const first = older[0] ?? messages[0];
    if (!account || !first || loadingOlder) return;
    setLoadingOlder(true);
    setActionError('');
    try {
      const { data, error } = await readMessages(account, first.id);
      if (error) throw error;
      setOlder(previous => [...(data ?? []).reverse(), ...previous]);
      setHasOlder(data?.length === pageSize);
    } catch {
      setActionError('Could not load earlier messages.');
    } finally {
      setLoadingOlder(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView ref={list} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <Pressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace('/')}>
          <Text style={styles.link}>‹ Back</Text>
        </Pressable>
        {peer ? <Pressable accessibilityRole="button" accessibilityLabel={`View profile for ${name || 'this cook'}`}
          onPress={() => router.push({ pathname: '/cooks/[id]', params: { id: peer, name: name || 'Community cook' } })}>
          <Text accessibilityRole="header" style={styles.title}>{name || 'Chat'}</Text>
          <Text style={styles.link}>View cook profile ›</Text>
        </Pressable> : <Text accessibilityRole="header" style={styles.title}>{followers ? 'Followers' : 'Inbox'}</Text>}
        {loading && <Text style={styles.muted}>Loading…</Text>}
        {threadBlocked && <Text style={styles.muted}>Messaging is unavailable between these accounts. Manage your blocked cooks from My Profile.</Text>}
        {!!loadError && (
          <Pressable accessibilityRole="button" onPress={() => void refresh.current()}>
            <Text style={styles.link}>{loadError} Tap to retry.</Text>
          </Pressable>
        )}
        {!loading && !account && !loadError && (
          <Pressable accessibilityRole="button" onPress={() => router.push('/profile')}>
            <Text style={styles.link}>Sign in to continue</Text>
          </Pressable>
        )}
        {!!account && peer && !threadBlocked && (
          <>
            {hasOlder && <Pressable accessibilityRole="button" disabled={loadingOlder} onPress={() => void loadEarlier()}>
              <Text style={styles.link}>{loadingOlder ? 'Loading…' : 'Load earlier messages'}</Text>
            </Pressable>}
            {!messages.length && !loading && !loadError && <Text style={styles.muted}>Start the conversation.</Text>}
            {[...new Map([...older, ...messages].map(message => [message.id, message])).values()].sort((a, b) => a.id - b.id).map((message, index, thread) => {
              const sentAt = new Date(message.created_at);
              const day = messageDay.format(sentAt);
              const previous = thread[index - 1];
              const startsDay = !previous || messageDay.format(new Date(previous.created_at)) !== day;
              return (
                <React.Fragment key={message.id}>
                  {startsDay && <Text accessibilityRole="header" style={styles.dayDivider}>{day}</Text>}
                  <View style={[styles.message, message.sender_id === account && styles.mine]}>
                    <Text style={styles.body}>{message.body}</Text>
                    <Text style={styles.timestamp}>{messageTime.format(sentAt)}</Text>
                    {message.sender_id !== account && <ReportContent messageId={message.id} />}
                  </View>
                </React.Fragment>
              );
            })}
          </>
        )}
        {!!account && !peer && (
          <>
            {!contacts.length && !loading && !loadError && (
              <Text style={styles.muted}>{followers ? 'No followers yet.' : 'No conversations yet. Open a cook’s profile to send a message.'}</Text>
            )}
            {contacts.map(contact => (
              <View key={contact.cook_id} style={styles.contact}>
                <Pressable accessibilityRole="button" accessibilityLabel={`View profile for ${contact.full_name}`}
                  style={styles.contactAction} onPress={() => router.push({ pathname: '/cooks/[id]', params: { id: contact.cook_id, name: contact.full_name } })}>
                  <Text style={styles.link}>{contact.full_name} ›</Text>
                </Pressable>
                {!followers && <Pressable accessibilityRole="button" style={styles.contactAction}
                  onPress={() => router.push({ pathname: '/social', params: { cookId: contact.cook_id, name: contact.full_name } })}>
                  {contact.body !== undefined && <Text style={styles.muted} numberOfLines={1}>{contact.body}</Text>}
                  <Text style={styles.link}>Open conversation ›</Text>
                </Pressable>}
              </View>
            ))}
          </>
        )}
      </ScrollView>
      {!!account && !!peer && !threadBlocked && (
        <View style={styles.composer}>
          {!!actionError && <Text accessibilityRole="alert" style={styles.link}>{actionError}</Text>}
          <TextInput accessibilityLabel="Message" placeholder="Write a message…" placeholderTextColor="#75635A"
            multiline maxLength={2000} editable={!sending} value={draft} onChangeText={setDraft} style={styles.input} />
          <Pressable accessibilityRole="button" disabled={!draft.trim() || sending}
            style={[styles.send, (!draft.trim() || sending) && styles.disabled]} onPress={() => void send()}>
            <Text style={styles.sendText}>{sending ? 'Sending…' : 'Send'}</Text>
          </Pressable>
        </View>
      )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FCF7F2' },
  page: { padding: 20, gap: 12 },
  title: { color: '#32231C', fontSize: 28, fontWeight: '800' },
  link: { color: '#704B3B', fontWeight: '700' },
  muted: { color: '#75635A' },
  contact: { backgroundColor: '#F1E7DF', borderRadius: 12, padding: 14, gap: 4 },
  contactAction: { minHeight: 44, justifyContent: 'center', gap: 4 },
  message: { alignSelf: 'flex-start', maxWidth: '85%', backgroundColor: '#F1E7DF', borderRadius: 12, padding: 12 },
  mine: { alignSelf: 'flex-end', backgroundColor: '#E8D4C6' },
  body: { color: '#32231C' },
  dayDivider: { alignSelf: 'center', color: '#655045', fontSize: 12, fontWeight: '700', marginVertical: 6 },
  timestamp: { color: '#655045', fontSize: 11, marginTop: 4, alignSelf: 'flex-end' },
  composer: { paddingHorizontal: 20, paddingBottom: 12, gap: 8 },
  input: { borderWidth: 1, borderColor: '#BFA99D', color: '#32231C', borderRadius: 12, padding: 12, maxHeight: 120 },
  send: { backgroundColor: '#704B3B', borderRadius: 12, padding: 12, alignItems: 'center' },
  sendText: { color: '#FFFFFF', fontWeight: '700' },
  disabled: { opacity: 0.55 },
});
