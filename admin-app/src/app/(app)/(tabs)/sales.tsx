import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Settings2 } from 'lucide-react-native';
import { Avatar, Button, Card, Chips, Empty, ErrorCard, KV, Loading, Pill, Screen, SectionHead, Sheet, TopBar } from '@/components/ui';
import { useOwner } from '@/lib/useOwner';
import { RANGES, rangeLabel, useRange } from '@/range';
import { ago, inr, initials, shortDate } from '@/lib/format';
import type { SaleItem, SalesResponse } from '@/lib/types';
import { colors, type } from '@/theme';

export default function Sales() {
  const { range, setRange } = useRange();
  const { data, error, loading, refreshing, refresh, reload } = useOwner<SalesResponse>(`/api/owner/sales?range=${range}`);
  const [open, setOpen] = useState<SaleItem | null>(null);
  const t = data?.totals;

  return (
    <View style={{ flex: 1 }}>
      <TopBar title="Sales & profit" subtitle={rangeLabel(range)} />
      <Screen refreshing={refreshing} onRefresh={refresh}>
        <Chips items={RANGES.map((r) => ({ key: r.key, label: r.label }))} value={range} onChange={setRange} />
        {loading && !data ? <Loading /> : error && !data ? <ErrorCard message={error} onRetry={reload} /> : data && t ? (
          <>
            <Card>
              <SectionHead title="Profit" action="Edit costs" onAction={() => router.push('/costs')} />
              <KV label={`Sales (${t.sales})`} value={inr(t.revenue)} strong />
              {t.gst > 0 && <KV label="GST inside your prices" value={`−${inr(t.gst)}`} />}
              <KV label="Payment gateway fees" value={`−${inr(t.gatewayFees)}`} />
              <KV label="NFC cards and delivery" value={`−${inr(t.productCosts)}`} />
              {t.partnerCommissions > 0 && <KV label="Partner commission" value={`−${inr(t.partnerCommissions)}`} />}
              {t.salesCommissions > 0 && <KV label="Sales team commission" value={`−${inr(t.salesCommissions)}`} />}
              {t.refunds > 0 && <KV label="Refunds" value={`−${inr(t.refunds)}`} />}
              <KV label="Meta ad spend" value={`−${inr(t.adSpend)}`} />
              {t.fixedCosts > 0 && <KV label="Fixed costs (hosting, domain…)" value={`−${inr(t.fixedCosts)}`} />}
              {t.otherExpenses > 0 && <KV label="Other expenses" value={`−${inr(t.otherExpenses)}`} />}
              <KV label="Net profit" value={inr(t.netProfit)} strong tone={t.netProfit >= 0 ? 'green' : 'red'} last />
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <Stat label="Avg margin" value={inr(t.avgMargin)} />
                <Stat label="Ad cost / sale" value={t.costPerSale ? inr(t.costPerSale) : '—'} />
                <Stat label="Return on ads" value={t.adSpend ? `${t.roas.toFixed(1)}×` : '—'} />
              </View>
              {t.adSpendWithoutSale > 0 && (
                <Text style={[type.small, { marginTop: 10, color: colors.amber }]}>{inr(t.adSpendWithoutSale)} was spent on Meta ads with no Meta sale in this period.</Text>
              )}
            </Card>

            <SectionHead title={`Sales (${data.sales.length})`} />
            {data.sales.length === 0 ? (
              <Empty title="No sales in this period" body="Paid orders show here with their margin." />
            ) : data.sales.map((sale) => (
              <Card key={sale.id} onPress={() => setOpen(sale)} style={{ padding: 14 }}>
                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                  <Avatar label={initials(sale.business)} tone={sale.source.startsWith('meta') ? 'meta' : 'green'} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[type.body, { fontWeight: '700' }]} numberOfLines={1}>{sale.business}</Text>
                    <Text style={type.small} numberOfLines={1}>{[sale.city, shortDate(sale.paidAt), sale.plan].filter(Boolean).join(' · ')}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[type.body, { fontWeight: '700' }]}>{inr(sale.price)}</Text>
                    <Text style={{ fontSize: 12, color: colors.faint }}>{ago(sale.paidAt)}</Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                  <Pill label={`Margin ${inr(sale.margin)} · ${sale.marginPercent}%`} tone={sale.margin >= 0 ? 'green' : 'red'} />
                  <Pill label={sale.sourceLabel} tone={sale.source.startsWith('meta') ? 'meta' : 'neutral'} />
                  {!sale.paidOnline && <Pill label="Paid offline" tone="neutral" />}
                </View>
              </Card>
            ))}
          </>
        ) : null}
      </Screen>

      <Sheet visible={Boolean(open)} onClose={() => setOpen(null)} title={open?.business || 'Sale'}>
        {open && (
          <View>
            <Text style={[type.small, { marginBottom: 8 }]}>{[open.orderNo, shortDate(open.paidAt), open.plan, open.channel, open.sourceLabel].filter(Boolean).join(' · ')}</Text>
            <KV label="Price" value={inr(open.price)} strong />
            {open.gst > 0 && <KV label="GST" value={`−${inr(open.gst)}`} />}
            <KV label={open.paidOnline ? 'Gateway fee' : 'Gateway fee (paid offline)'} value={`−${inr(open.gatewayFee)}`} />
            <KV label="NFC card and delivery" value={`−${inr(open.productCost)}`} />
            {open.partnerCommission > 0 && <KV label="Partner commission" value={`−${inr(open.partnerCommission)}`} />}
            {open.salesCommission > 0 && <KV label="Sales team commission" value={`−${inr(open.salesCommission)}`} />}
            <KV label="Share of Meta ad spend" value={`−${inr(open.adCost)}`} />
            {open.refunds > 0 && <KV label="Refunds" value={`−${inr(open.refunds)}`} />}
            <KV label="Margin" value={`${inr(open.margin)} (${open.marginPercent}%)`} strong tone={open.margin >= 0 ? 'green' : 'red'} last />
            <Text style={[type.tiny, { marginTop: 10 }]}>Meta ad spend is shared equally between the sales that came from Meta in this period.</Text>
            <Button label="Edit cost settings" tone="light" icon={<Settings2 color={colors.text} size={18} />} onPress={() => { setOpen(null); router.push('/costs'); }} style={{ marginTop: 14 }} />
          </View>
        )}
      </Sheet>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, borderRadius: 12, padding: 10 }}>
      <Text style={{ fontSize: 11, color: colors.subdued }} numberOfLines={1}>{label}</Text>
      <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text, marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}
