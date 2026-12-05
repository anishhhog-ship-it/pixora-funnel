import { Linking, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Send } from 'lucide-react-native';
import { Button, ErrorCard, Loading, Pill, Screen, TopBar } from '@/components/ui';
import { useOwner } from '@/lib/useOwner';
import { ago, shortDate } from '@/lib/format';
import type { ChatDetail } from '@/lib/types';
import { colors, type } from '@/theme';

const SOURCE_LABEL: Record<string, string> = { kb: 'Pixora facts', ai: 'AI answer', fallback: 'Could not answer' };

export default function ChatThread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading, refreshing, refresh, reload } = useOwner<ChatDetail>(id ? `/api/owner/chats?id=${encodeURIComponent(id)}&seen=1` : null);
  const c = data?.conversation;

  return (
    <View style={{ flex: 1 }}>
      <TopBar title="Chat" subtitle={c ? `${shortDate(c.started_at)} · ${c.page || 'website'}` : undefined} onBack={() => router.back()} />
      <Screen refreshing={refreshing} onRefresh={refresh}>
        {loading && !data ? <Loading /> : error && !data ? <ErrorCard message={error} onRetry={reload} /> : data && c ? (
          <>
            {c.whatsapp ? (
              <Button
                label={`Reply on WhatsApp · ${c.whatsappDisplay}`}
                tone="whatsapp"
                icon={<Send color="#fff" size={16} />}
                onPress={() => Linking.openURL(`https://wa.me/${c.whatsapp}?text=${encodeURIComponent('Hi, this is Anish from Pixora. You asked on our website: ')}`)}
              />
            ) : (
              <Text style={type.small}>This visitor did not leave a WhatsApp number.</Text>
            )}
            {data.messages.map((m, i) => {
              const mine = m.role === 'user';
              return (
                <View key={i} style={{ alignItems: mine ? 'flex-start' : 'flex-end' }}>
                  <View style={{ maxWidth: '86%', backgroundColor: mine ? colors.card : colors.black, borderRadius: 16, borderTopLeftRadius: mine ? 4 : 16, borderTopRightRadius: mine ? 16 : 4, padding: 12, borderWidth: mine ? 1 : 0, borderColor: colors.border }}>
                    <Text style={{ fontSize: 15, lineHeight: 21, color: mine ? colors.text : '#fff' }}>{m.content}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                    <Text style={type.tiny}>{mine ? 'Visitor' : 'Assistant'} · {ago(m.created_at)}</Text>
                    {!mine && m.answer_source ? <Pill label={SOURCE_LABEL[m.answer_source] || m.answer_source} tone={m.answer_source === 'fallback' ? 'red' : m.answer_source === 'ai' ? 'meta' : 'neutral'} /> : null}
                  </View>
                </View>
              );
            })}
          </>
        ) : null}
      </Screen>
    </View>
  );
}
