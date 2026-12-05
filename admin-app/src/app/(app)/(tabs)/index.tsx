import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { AlertCircle, BadgeIndianRupee, CheckCircle2, CreditCard, LifeBuoy, Megaphone, MessageSquareText, MessagesSquare } from 'lucide-react-native';
import { Card, Change, Chips, ErrorCard, ListRow, Loading, Pill, Screen, SectionHead, Avatar } from '@/components/ui';
import { FunnelBars, LineChart, Sparkline } from '@/components/charts';
import { Logo } from '@/components/Logo';
import { useOwner } from '@/lib/useOwner';
import { RANGES, rangeLabel, useRange } from '@/range';
import { ago, dayLabel, greeting, inr, initials, num } from '@/lib/format';
import { WEB_ADMIN_URL } from '@/lib/config';
import { useSession } from '@/ctx';
import type { Summary } from '@/lib/types';
import { colors, type } from '@/theme';

const SOURCE_NAME: Record<string, string> = {
  meta_ads: 'Meta ads', meta: 'Facebook & Instagram', google_ads: 'Google ads', google: 'Google search', partner: 'Partners',
  whatsapp: 'WhatsApp', other: 'Other sites', direct: 'Direct', sales_team: 'Sales team',
};

export default function Home() {
  const { range, setRange } = useRange();
  const { email } = useSession();
  const { data, error, loading, refreshing, refresh, reload } = useOwner<Summary>(`/api/owner/summary?range=${range}`);
  const [funnelView, setFunnelView] = useState<'meta' | 'all'>('meta');

  const header = (
    <View style={s.header}>
      <Logo size={38} dark />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 13, color: colors.subdued }}>{greeting()}</Text>
        <Text style={[type.title, { fontSize: 20 }]}>Pixora Admin</Text>
      </View>
      <Pressable onPress={() => router.push('/more')} accessibilityRole="button" accessibilityLabel="Account">
        <Avatar label={initials(email?.split('@')[0] || 'A')} tone="dark" size={38} />
      </Pressable>
    </View>
  );

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      {header}
      <Chips items={RANGES.map((r) => ({ key: r.key, label: r.label }))} value={range} onChange={setRange} />

      {loading && !data ? <Loading label="Getting your numbers…" /> : error && !data ? <ErrorCard message={error} onRetry={reload} /> : data ? (
        <>
          {/* Net profit hero */}
          <View style={s.hero}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 14, fontWeight: '600' }}>Net profit · {rangeLabel(range)}</Text>
              <Change value={data.money.profitChange} />
            </View>
            <Text style={s.heroValue} accessibilityLabel={`Net profit ${inr(data.money.netProfit)}`}>{inr(data.money.netProfit)}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13 }}>
              {inr(data.money.revenue)} sales − costs and {inr(data.money.adSpend)} ads
            </Text>
            {data.series.length > 1 && (
              <View style={{ marginTop: 14 }}>
                <LineChart
                  height={110}
                  series={[
                    { values: data.series.map((d) => d.revenue), color: colors.lime, fill: true },
                    { values: data.series.map((d) => d.adSpend), color: 'rgba(255,255,255,0.55)', dashed: true },
                  ]}
                />
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
                  <Text style={s.heroTiny}>{dayLabel(data.series[0].day)}</Text>
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <Legend color={colors.lime} label="Sales" />
                    <Legend color="rgba(255,255,255,0.55)" label="Ad spend" />
                  </View>
                  <Text style={s.heroTiny}>{dayLabel(data.series[data.series.length - 1].day)}</Text>
                </View>
              </View>
            )}
          </View>

          {/* Tiles */}
          <View style={s.grid}>
            <Tile label="Sales" value={inr(data.money.revenue, { short: true })} change={data.money.revenueChange} spark={data.series.map((d) => d.revenue)} onPress={() => router.push('/sales')} />
            <Tile label="Orders" value={num(data.money.sales)} change={data.money.salesChange} spark={data.series.map((d) => d.sales)} onPress={() => router.push('/sales')} />
            <Tile label="Meta ad spend" value={inr(data.money.adSpend, { short: true })} change={data.money.adSpendChange} invert spark={data.series.map((d) => d.adSpend)} color={colors.meta} onPress={() => router.push('/traffic')} />
            <Tile
              label="Return on ads"
              value={data.money.adSpend ? `${data.money.roas.toFixed(1)}×` : '—'}
              sub={data.money.costPerSale ? `${inr(data.money.costPerSale)} per sale` : 'No Meta sale yet'}
              onPress={() => router.push('/traffic')}
            />
          </View>

          {!data.meta.adsConnected && (
            <Card onPress={() => router.push('/meta-setup')} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: colors.metaSoft, borderColor: '#CFE0FF' }}>
              <Megaphone color={colors.meta} size={22} />
              <View style={{ flex: 1 }}>
                <Text style={[type.body, { fontWeight: '700' }]}>Connect Meta ads</Text>
                <Text style={type.small}>See ad spend, cost per sale and true profit. Free, takes 10 minutes.</Text>
              </View>
            </Card>
          )}
          {data.meta.syncError ? (
            <Card style={{ flexDirection: 'row', gap: 10, backgroundColor: colors.amberSoft, borderColor: '#F3DFA8' }}>
              <AlertCircle color={colors.amber} size={20} />
              <Text style={[type.small, { flex: 1, color: colors.amber }]}>{data.meta.syncError}</Text>
            </Card>
          ) : null}

          {/* Funnel */}
          <Card>
            <SectionHead title="From ad click to sale" />
            <View style={{ marginBottom: 14, marginTop: 4 }}>
              <Chips items={[{ key: 'meta', label: 'Meta ads' }, { key: 'all', label: 'All visitors' }]} value={funnelView} onChange={setFunnelView} />
            </View>
            <FunnelBars
              steps={funnelView === 'meta' ? [
                ...(data.meta.adsConnected ? [{ label: 'Ad link clicks (Meta)', value: data.funnel.adClicks }] : []),
                { label: 'Visits from Meta', value: data.funnel.metaVisits },
                { label: 'Sign-ups', value: data.funnel.signupsMeta },
                { label: 'Previews made', value: data.funnel.previewsMeta },
                { label: 'Sales', value: data.funnel.salesMeta, highlight: true },
              ] : [
                { label: 'Website visits', value: data.funnel.visits },
                { label: 'Sign-ups', value: data.funnel.signups },
                { label: 'Previews made', value: data.funnel.previews },
                { label: 'Started payment', value: data.funnel.checkouts },
                { label: 'Sales', value: data.funnel.sales, highlight: true },
              ]}
            />
            <Text style={[type.tiny, { marginTop: 12 }]}>The % shows how many moved on from the step above.</Text>
          </Card>

          {/* To do */}
          <Card style={{ paddingVertical: 6 }}>
            <View style={{ paddingTop: 10 }}><SectionHead title="To do" /></View>
            <TodoList todo={data.todo} />
          </Card>

          {/* Latest sales */}
          <Card style={{ paddingVertical: 6 }}>
            <View style={{ paddingTop: 10 }}><SectionHead title="Latest sales" action="See all" onAction={() => router.push('/sales')} /></View>
            {data.latestSales.length === 0 ? (
              <Text style={[type.small, { paddingVertical: 14 }]}>No sales in this period yet.</Text>
            ) : data.latestSales.map((sale, i) => (
              <ListRow
                key={sale.id}
                last={i === data.latestSales.length - 1}
                left={<Avatar label={initials(sale.business)} tone={sale.source.startsWith('meta') ? 'meta' : 'green'} />}
                title={sale.business}
                subtitle={`${sale.city ? `${sale.city} · ` : ''}${ago(sale.paidAt)} · ${SOURCE_NAME[sale.source] || 'Direct'}`}
                right={
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[type.body, { fontWeight: '700' }]}>{inr(sale.amount)}</Text>
                    <Text style={{ fontSize: 12, color: sale.margin >= 0 ? colors.green : colors.red, fontWeight: '600' }}>{inr(sale.margin)} margin</Text>
                  </View>
                }
              />
            ))}
          </Card>

          {/* Sources */}
          {data.sources.length > 0 && (
            <Card style={{ paddingVertical: 6 }}>
              <View style={{ paddingTop: 10 }}><SectionHead title="Where customers come from" action="Details" onAction={() => router.push('/traffic')} /></View>
              {data.sources.slice(0, 5).map((src, i, arr) => (
                <ListRow
                  key={src.source}
                  last={i === arr.length - 1}
                  title={SOURCE_NAME[src.source] || src.source}
                  subtitle={`${num(src.visits)} visits · ${num(src.previews)} previews`}
                  right={<Pill label={`${src.sales} ${src.sales === 1 ? 'sale' : 'sales'}`} tone={src.sales ? 'green' : 'neutral'} />}
                />
              ))}
            </Card>
          )}
        </>
      ) : null}
    </Screen>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: 10, height: 3, borderRadius: 2, backgroundColor: color }} />
      <Text style={s.heroTiny}>{label}</Text>
    </View>
  );
}

function Tile({ label, value, change, invert, spark, sub, color = colors.green, onPress }: { label: string; value: string; change?: number | null; invert?: boolean; spark?: number[]; sub?: string; color?: string; onPress?: () => void }) {
  return (
    <Card style={s.tile} onPress={onPress}>
      <Text style={[type.small, { fontWeight: '600' }]} numberOfLines={1}>{label}</Text>
      <Text style={[type.number, { fontSize: 24, marginTop: 4 }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, minHeight: 28 }}>
        {sub ? <Text style={type.tiny} numberOfLines={1}>{sub}</Text> : <Change value={change ?? null} invert={invert} />}
        {spark && spark.length > 1 ? <Sparkline values={spark} color={color} width={60} /> : null}
      </View>
    </Card>
  );
}

function TodoList({ todo }: { todo: Summary['todo'] }) {
  const rows = [
    { n: todo.checkoutsAbandoned, title: `${todo.checkoutsAbandoned} ${todo.checkoutsAbandoned === 1 ? 'payment' : 'payments'} not finished`, sub: 'They tried to pay. Message them first.', icon: <CreditCard color={colors.amber} size={20} />, go: () => router.push('/recover?tab=hot') },
    { n: todo.recoverNew, title: `${todo.recoverNew} ${todo.recoverNew === 1 ? 'preview' : 'previews'} to win back`, sub: 'Send a WhatsApp offer', icon: <BadgeIndianRupee color={colors.green} size={20} />, go: () => router.push('/recover?tab=new') },
    { n: todo.chatsNeedReply, title: `${todo.chatsNeedReply} chatbot ${todo.chatsNeedReply === 1 ? 'chat needs' : 'chats need'} you`, sub: 'The bot could not answer, or they left a number', icon: <MessagesSquare color={colors.meta} size={20} />, go: () => router.push('/chats') },
    { n: todo.bankApprovals, title: `${todo.bankApprovals} bank ${todo.bankApprovals === 1 ? 'payment' : 'payments'} to approve`, sub: 'Opens the web admin', icon: <MessageSquareText color={colors.subdued} size={20} />, go: () => Linking.openURL(`${WEB_ADMIN_URL}/payments`) },
    { n: todo.openTickets, title: `${todo.openTickets} support ${todo.openTickets === 1 ? 'ticket' : 'tickets'} open`, sub: 'Opens the web admin', icon: <LifeBuoy color={colors.subdued} size={20} />, go: () => Linking.openURL(`${WEB_ADMIN_URL}/support`) },
  ].filter((r) => r.n > 0);

  if (!rows.length) {
    return (
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 14 }}>
        <CheckCircle2 color={colors.green} size={20} />
        <Text style={type.body}>All caught up.</Text>
      </View>
    );
  }
  return (
    <>
      {rows.map((r, i) => (
        <ListRow key={r.title} last={i === rows.length - 1} left={<View style={s.todoIcon}>{r.icon}</View>} title={r.title} subtitle={r.sub} onPress={r.go} />
      ))}
    </>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 2 },
  hero: { backgroundColor: colors.black, borderRadius: 20, padding: 18 },
  heroValue: { color: '#fff', fontSize: 38, fontWeight: '700', letterSpacing: -1, marginTop: 6, marginBottom: 2, fontVariant: ['tabular-nums'] },
  heroTiny: { color: 'rgba(255,255,255,0.5)', fontSize: 11 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flexBasis: '47%', flexGrow: 1, padding: 14 },
  todoIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
});
