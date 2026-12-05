import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { RefreshCw } from 'lucide-react-native';
import { Button, Card, Chips, Empty, ErrorCard, KV, Loading, Pill, Screen, SectionHead, TopBar } from '@/components/ui';
import { SplitBar } from '@/components/charts';
import { useOwner } from '@/lib/useOwner';
import { ownerPost } from '@/lib/api';
import { RANGES, rangeLabel, useRange } from '@/range';
import { ago, inr, num, pct } from '@/lib/format';
import type { TrafficResponse } from '@/lib/types';
import { colors, type } from '@/theme';

const SOURCE_COLOR: Record<string, string> = {
  meta_ads: colors.meta,
  meta: '#7BA7FF',
  google_ads: '#E8710A',
  google: '#F2A900',
  whatsapp: colors.whatsapp,
  partner: '#7C5CFF',
  direct: colors.black,
  other: '#B9C0BB',
};

export default function Traffic() {
  const { range, setRange } = useRange();
  const { data, error, loading, refreshing, refresh, reload } = useOwner<TrafficResponse>(`/api/owner/traffic?range=${range}`);
  const [syncing, setSyncing] = useState(false);
  const [syncNote, setSyncNote] = useState<string | null>(null);

  const sync = async () => {
    setSyncing(true);
    setSyncNote(null);
    try {
      const res = await ownerPost<{ days: number }>('/api/owner/finance', { action: 'syncMeta' });
      setSyncNote(`Updated ${res.days ?? 0} days of ad spend from Meta.`);
      void refresh();
    } catch (err) {
      setSyncNote(err instanceof Error ? err.message : 'Could not reach Meta.');
    } finally {
      setSyncing(false);
    }
  };

  const totalVisits = data?.sources.reduce((a, s) => a + s.visits, 0) || 0;
  const deviceVisits = data?.devices.reduce((a, d) => a + d.visits, 0) || 0;
  const m = data?.meta;

  return (
    <View style={{ flex: 1 }}>
      <TopBar title="Traffic and Meta ads" subtitle={rangeLabel(range)} onBack={() => router.back()} />
      <Screen refreshing={refreshing} onRefresh={refresh}>
        <Chips items={RANGES.map((r) => ({ key: r.key, label: r.label }))} value={range} onChange={setRange} />
        {loading && !data ? <Loading /> : error && !data ? <ErrorCard message={error} onRetry={reload} /> : data && m ? (
          <>
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: m.adsConnected ? colors.greenStrong : colors.faint }} />
                <Text style={[type.h2, { flex: 1 }]}>Meta ads</Text>
                <Pill label={m.adsConnected ? 'Connected' : 'Not connected'} tone={m.adsConnected ? 'green' : 'neutral'} />
              </View>
              {m.adsConnected ? (
                <>
                  <KV label="Ad spend" value={inr(m.adSpend)} strong />
                  <KV label="Impressions" value={num(m.impressions)} />
                  <KV label="Link clicks" value={num(m.linkClicks)} />
                  <KV label="Cost per click" value={m.linkClicks ? inr(m.adSpend / m.linkClicks) : '—'} />
                  <KV label="Pixel" value={m.pixelConnected ? 'On' : 'Not added'} />
                  <KV label="Conversions API" value={m.conversionsApi ? 'On' : 'Off (optional)'} last />
                  <Text style={[type.tiny, { marginTop: 8 }]}>{m.lastSync ? `Last synced ${ago(m.lastSync)}. Syncs on its own every 3 hours.` : 'Not synced yet.'}</Text>
                  {m.syncError ? <Text style={[type.small, { color: colors.red, marginTop: 6 }]}>{m.syncError}</Text> : null}
                  <Button label="Sync now" tone="light" small busy={syncing} icon={<RefreshCw color={colors.text} size={16} />} onPress={sync} style={{ marginTop: 10 }} />
                  {syncNote ? <Text style={[type.small, { marginTop: 8 }]}>{syncNote}</Text> : null}
                </>
              ) : (
                <>
                  <Text style={type.small}>Connect your Meta ad account to see spend, clicks and profit after ads. Visits from Meta are already counted below.</Text>
                  <Button label="Connect Meta" small onPress={() => router.push('/meta-setup')} style={{ marginTop: 12 }} />
                </>
              )}
            </Card>

            <Card>
              <SectionHead title={`Where visitors came from (${num(totalVisits)})`} />
              {totalVisits === 0 ? (
                <Text style={type.small}>No visits in this period yet.</Text>
              ) : (
                <>
                  <SplitBar parts={data.sources.map((s) => ({ value: s.visits, color: SOURCE_COLOR[s.source] || colors.faint }))} />
                  <View style={{ marginTop: 10 }}>
                    {data.sources.map((s, i) => (
                      <View key={s.source} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: i === data.sources.length - 1 ? 0 : 1, borderBottomColor: colors.divider }}>
                        <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: SOURCE_COLOR[s.source] || colors.faint }} />
                        <Text style={[type.body, { flex: 1 }]}>{s.label}</Text>
                        <Text style={[type.small, { width: 48, textAlign: 'right' }]}>{pct(s.visits, totalVisits)}</Text>
                        <Text style={[type.body, { fontWeight: '600', width: 56, textAlign: 'right' }]}>{num(s.visits)}</Text>
                      </View>
                    ))}
                  </View>
                </>
              )}
            </Card>

            <SectionHead title="Campaigns" />
            {data.campaigns.length === 0 && data.metaCampaigns.length === 0 ? (
              <Empty title="No campaign visits yet" body="Add the Pixora URL parameters to your Meta ads so each campaign shows here." action={<Button label="See how" tone="light" small onPress={() => router.push('/meta-setup')} />} />
            ) : (
              <>
                {data.campaigns.map((c) => (
                  <Card key={`${c.source}:${c.name}`} style={{ padding: 14 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={[type.body, { fontWeight: '700', flex: 1 }]} numberOfLines={2}>{c.name}</Text>
                      <Pill label={c.source.startsWith('meta') ? 'Meta' : c.source} tone={c.source.startsWith('meta') ? 'meta' : 'neutral'} />
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                      <Mini label="Visitors" value={num(c.visitors)} />
                      <Mini label="Sign-ups" value={num(c.signups)} />
                      <Mini label="Spend" value={c.spend !== null ? inr(c.spend, { short: true }) : '—'} />
                      <Mini label="Per sign-up" value={c.spend && c.signups ? inr(c.spend / c.signups) : '—'} />
                    </View>
                  </Card>
                ))}
                {data.metaCampaigns.filter((mc) => !data.campaigns.some((c) => c.name === mc.name)).map((mc) => (
                  <Card key={mc.id} style={{ padding: 14 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={[type.body, { fontWeight: '700', flex: 1 }]} numberOfLines={2}>{mc.name}</Text>
                      <Pill label="No visits tracked" tone="amber" />
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                      <Mini label="Spend" value={inr(mc.spend, { short: true })} />
                      <Mini label="Impressions" value={num(mc.impressions)} />
                      <Mini label="Link clicks" value={num(mc.linkClicks)} />
                    </View>
                  </Card>
                ))}
              </>
            )}

            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Card style={{ flex: 1 }}>
                <Text style={[type.h2, { marginBottom: 6 }]}>Devices</Text>
                {data.devices.length === 0 ? <Text style={type.small}>—</Text> : data.devices.map((d) => (
                  <View key={d.label} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
                    <Text style={type.small}>{d.label.charAt(0).toUpperCase() + d.label.slice(1)}</Text>
                    <Text style={[type.small, { color: colors.text, fontWeight: '600' }]}>{pct(d.visits, deviceVisits)}</Text>
                  </View>
                ))}
              </Card>
              <Card style={{ flex: 1.4 }}>
                <Text style={[type.h2, { marginBottom: 6 }]}>Top pages</Text>
                {data.pages.length === 0 ? <Text style={type.small}>—</Text> : data.pages.slice(0, 6).map((p) => (
                  <View key={p.label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 6, paddingVertical: 4 }}>
                    <Text style={[type.small, { flex: 1 }]} numberOfLines={1}>{p.label === '/' ? 'Home page' : p.label}</Text>
                    <Text style={[type.small, { color: colors.text, fontWeight: '600' }]}>{num(p.visits)}</Text>
                  </View>
                ))}
              </Card>
            </View>
          </>
        ) : null}
      </Screen>
    </View>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, borderRadius: 10, padding: 8 }}>
      <Text style={{ fontSize: 11, color: colors.subdued }} numberOfLines={1}>{label}</Text>
      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text, marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}
