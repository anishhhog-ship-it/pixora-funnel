import { useEffect, useState } from 'react';
import { Linking, Text, TextInput, View } from 'react-native';
import { ExternalLink, Phone, Search, Send } from 'lucide-react-native';
import { Avatar, Button, Card, Chips, Empty, ErrorCard, KV, ListRow, Loading, Pill, Screen, Sheet, TopBar } from '@/components/ui';
import { useOwner } from '@/lib/useOwner';
import { ago, inr, initials, shortDate } from '@/lib/format';
import type { CustomerItem, CustomersResponse } from '@/lib/types';
import { colors, radii } from '@/theme';

type Filter = 'all' | 'live' | 'preview';

export default function Customers() {
  const [filter, setFilter] = useState<Filter>('all');
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<CustomerItem | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setSearch(text.trim()), 350);
    return () => clearTimeout(t);
  }, [text]);

  const { data, error, loading, refreshing, refresh, reload } = useOwner<CustomersResponse>(`/api/owner/customers?filter=${filter}${search ? `&search=${encodeURIComponent(search)}` : ''}`);

  return (
    <View style={{ flex: 1 }}>
      <TopBar title="Customers" subtitle={data ? `${data.counts.live} live · ${data.counts.preview} in preview` : undefined} />
      <Screen refreshing={refreshing} onRefresh={refresh}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: radii.control, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, height: 46 }}>
          <Search color={colors.faint} size={18} />
          <TextInput value={text} onChangeText={setText} placeholder="Search name, city, type or phone" placeholderTextColor={colors.faint} style={{ flex: 1, minWidth: 0, fontSize: 16, color: colors.text }} returnKeyType="search" />
        </View>
        <Chips<Filter>
          items={[
            { key: 'all', label: 'All', count: data?.counts.all },
            { key: 'live', label: 'Live', count: data?.counts.live },
            { key: 'preview', label: 'Preview', count: data?.counts.preview },
          ]}
          value={filter}
          onChange={setFilter}
        />
        {loading && !data ? <Loading /> : error && !data ? <ErrorCard message={error} onRetry={reload} /> : data && data.customers.length === 0 ? (
          <Empty title="No customers found" body={search ? 'Try another search.' : undefined} />
        ) : data ? (
          <Card style={{ paddingVertical: 2 }}>
            {data.customers.map((c, i) => (
              <ListRow
                key={c.id}
                last={i === data.customers.length - 1}
                left={<Avatar label={initials(c.name)} tone={c.plan === 'Live' ? 'green' : 'amber'} />}
                title={c.name}
                subtitle={[c.city, c.category].filter(Boolean).join(' · ') || ago(c.createdAt)}
                right={
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Pill label={c.plan} tone={c.plan === 'Live' ? 'green' : c.plan === 'Preview' ? 'amber' : 'neutral'} />
                    {c.paid > 0 && <Text style={{ fontSize: 12, color: colors.subdued }}>{inr(c.paid)}</Text>}
                  </View>
                }
                onPress={() => setOpen(c)}
              />
            ))}
          </Card>
        ) : null}
      </Screen>

      <Sheet visible={Boolean(open)} onClose={() => setOpen(null)} title={open?.name || 'Customer'}>
        {open && (
          <View>
            <KV label="Status" value={open.plan} />
            {open.owner && <KV label="Owner" value={open.owner} />}
            <KV label="Business type" value={open.category || '—'} />
            <KV label="City" value={open.city || '—'} />
            <KV label="Came from" value={open.sourceLabel} />
            <KV label="Joined" value={`${shortDate(open.createdAt)} (${ago(open.createdAt)})`} />
            <KV label="Paid" value={open.paid ? `${inr(open.paid)} · ${shortDate(open.paidAt)}` : 'Not yet'} />
            {open.email && <KV label="Email" value={open.email} />}
            <KV label="WhatsApp" value={open.whatsappDisplay || '—'} last />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
              {open.whatsapp && <Button label="WhatsApp" tone="whatsapp" small icon={<Send color="#fff" size={16} />} onPress={() => Linking.openURL(`https://wa.me/${open.whatsapp}`)} style={{ flex: 1 }} />}
              {open.whatsapp && <Button label="Call" tone="light" small icon={<Phone color={colors.text} size={16} />} onPress={() => Linking.openURL(`tel:+${open.whatsapp}`)} style={{ flex: 1 }} />}
            </View>
            {open.pageUrl && <Button label="Open their review page" tone="dark" small icon={<ExternalLink color={colors.lime} size={16} />} onPress={() => Linking.openURL(open.pageUrl as string)} style={{ marginTop: 8 }} />}
          </View>
        )}
      </Sheet>
    </View>
  );
}
