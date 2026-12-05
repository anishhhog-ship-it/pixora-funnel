import { Linking, Text, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { BarChart3, Globe, LogOut, Megaphone, MessageSquareText, MessagesSquare, Wallet } from 'lucide-react-native';
import { Avatar, Button, Card, ListRow, Screen, TopBar } from '@/components/ui';
import { useSession } from '@/ctx';
import { useOwner } from '@/lib/useOwner';
import { initials } from '@/lib/format';
import { DEMO, WEB_ADMIN_URL } from '@/lib/config';
import type { ChatsResponse } from '@/lib/types';
import { colors, type } from '@/theme';

const icon = (I: typeof Globe) => (
  <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
    <I color={colors.text} size={19} />
  </View>
);

export default function More() {
  const { email, signOut } = useSession();
  const chats = useOwner<ChatsResponse>('/api/owner/chats');
  const needReply = chats.data?.stats.needReply || 0;

  return (
    <View style={{ flex: 1 }}>
      <TopBar title="More" />
      <Screen>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar label={initials(email?.split('@')[0] || 'A')} tone="dark" size={46} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[type.body, { fontWeight: '700' }]} numberOfLines={1}>{email || 'Owner'}</Text>
            <Text style={type.small}>Super admin{DEMO ? ' · sample data' : ''}</Text>
          </View>
        </Card>

        <Text style={[type.small, { fontWeight: '700', marginTop: 6, marginLeft: 4 }]}>GROWTH</Text>
        <Card style={{ paddingVertical: 2 }}>
          <ListRow left={icon(BarChart3)} title="Traffic and Meta ads" subtitle="Visitors, campaigns and ad spend" onPress={() => router.push('/traffic')} />
          <ListRow
            left={icon(MessagesSquare)}
            title="Chatbot chats"
            subtitle="Questions from website visitors"
            right={needReply > 0 ? <View style={{ backgroundColor: colors.red, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 }}><Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{needReply}</Text></View> : undefined}
            onPress={() => router.push('/chats')}
          />
          <ListRow left={icon(MessageSquareText)} title="WhatsApp messages" subtitle="Edit your win-back offers" onPress={() => router.push('/templates')} last />
        </Card>

        <Text style={[type.small, { fontWeight: '700', marginTop: 6, marginLeft: 4 }]}>MONEY</Text>
        <Card style={{ paddingVertical: 2 }}>
          <ListRow left={icon(Wallet)} title="Costs and expenses" subtitle="Fees, NFC cards, ads and more" onPress={() => router.push('/costs')} last />
        </Card>

        <Text style={[type.small, { fontWeight: '700', marginTop: 6, marginLeft: 4 }]}>SETUP</Text>
        <Card style={{ paddingVertical: 2 }}>
          <ListRow left={icon(Megaphone)} title="Connect Meta Pixel and ads" subtitle="Step-by-step, free" onPress={() => router.push('/meta-setup')} />
          <ListRow left={icon(Globe)} title="Open web admin" subtitle="Payments, support and plans" onPress={() => Linking.openURL(WEB_ADMIN_URL)} last />
        </Card>

        {!DEMO && <Button label="Sign out" tone="danger" icon={<LogOut color={colors.red} size={18} />} onPress={() => void signOut()} style={{ marginTop: 8 }} />}
        <Text style={[type.tiny, { textAlign: 'center', marginTop: 6 }]}>Pixora Admin {Constants.expoConfig?.version || '1.0.0'} · for your use only</Text>
      </Screen>
    </View>
  );
}
