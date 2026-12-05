import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';
import { Card, Chips, Empty, ErrorCard, ListRow, Loading, Pill, Screen, TopBar } from '@/components/ui';
import { useOwner } from '@/lib/useOwner';
import { ago, num } from '@/lib/format';
import type { ChatsResponse } from '@/lib/types';
import { colors, type } from '@/theme';

type Filter = 'all' | 'reply' | 'phone';

export default function Chats() {
  const { data, error, loading, refreshing, refresh, reload } = useOwner<ChatsResponse>('/api/owner/chats');
  const [filter, setFilter] = useState<Filter>('all');
  const list = (data?.conversations || []).filter((c) => (filter === 'reply' ? c.needsReply : filter === 'phone' ? Boolean(c.whatsapp) : true));

  return (
    <View style={{ flex: 1 }}>
      <TopBar title="Chatbot chats" subtitle="Questions visitors asked on your website" onBack={() => router.back()} />
      <Screen refreshing={refreshing} onRefresh={refresh}>
        {loading && !data ? <Loading /> : error && !data ? <ErrorCard message={error} onRetry={reload} /> : data ? (
          <>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Stat label="Chats this week" value={num(data.stats.lastWeek)} />
              <Stat label="Need your reply" value={num(data.stats.needReply)} tone={data.stats.needReply ? colors.red : undefined} />
              <Stat label="Left WhatsApp" value={num(data.stats.withWhatsApp)} tone={colors.green} />
            </View>
            <Chips<Filter>
              items={[
                { key: 'all', label: 'All' },
                { key: 'reply', label: 'Need reply', count: data.stats.needReply },
                { key: 'phone', label: 'Left a number' },
              ]}
              value={filter}
              onChange={setFilter}
            />
            {list.length === 0 ? (
              <Empty title="No chats here" body="When visitors ask the website assistant something, the chat shows up here." />
            ) : (
              <Card style={{ paddingVertical: 2 }}>
                {list.map((c, i) => (
                  <ListRow
                    key={c.id}
                    last={i === list.length - 1}
                    left={
                      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: c.needsReply ? colors.redSoft : colors.greenSoft, alignItems: 'center', justifyContent: 'center' }}>
                        <MessageCircle color={c.needsReply ? colors.red : colors.green} size={18} />
                      </View>
                    }
                    title={c.firstQuestion || 'Chat'}
                    subtitle={[`${c.messages} messages`, c.whatsappDisplay || null, ago(c.lastMessageAt)].filter(Boolean).join(' · ')}
                    right={c.needsReply ? <Pill label="Reply" tone="red" /> : undefined}
                    onPress={() => router.push({ pathname: '/chat/[id]', params: { id: c.id } })}
                  />
                ))}
              </Card>
            )}
            <Text style={type.tiny}>The assistant answers from your Pixora facts first. Chats it could not answer, or where the visitor left a number, are marked for your reply.</Text>
          </>
        ) : null}
      </Screen>
    </View>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <Card style={{ flex: 1, padding: 12 }}>
      <Text style={{ fontSize: 11, color: colors.subdued }} numberOfLines={1}>{label}</Text>
      <Text style={{ fontSize: 22, fontWeight: '700', color: tone || colors.text, marginTop: 2 }}>{value}</Text>
    </Card>
  );
}
