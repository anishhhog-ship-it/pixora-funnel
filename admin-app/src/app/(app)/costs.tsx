import { useState } from 'react';
import { Pressable, Switch, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Plus, Trash2 } from 'lucide-react-native';
import { Button, Card, Chips, Empty, ErrorCard, Loading, Screen, SectionHead, Sheet, TopBar } from '@/components/ui';
import { useOwner } from '@/lib/useOwner';
import { ownerPost } from '@/lib/api';
import { dayLabel, inr } from '@/lib/format';
import type { FinanceResponse, FinanceSettings } from '@/lib/types';
import { colors, radii, type } from '@/theme';

const CATEGORIES = [
  { key: 'nfc_stock', label: 'NFC cards' },
  { key: 'printing', label: 'Printing' },
  { key: 'hosting', label: 'Hosting / domain' },
  { key: 'tools', label: 'Tools' },
  { key: 'ads_other', label: 'Other ads' },
  { key: 'salary', label: 'Salary' },
  { key: 'travel', label: 'Travel' },
  { key: 'other', label: 'Other' },
] as const;
type Category = (typeof CATEGORIES)[number]['key'];
const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label])) as Record<string, string>;

type NumberField = Exclude<keyof FinanceSettings, 'pricesIncludeGst'>;
const FIELDS: { key: NumberField; label: string; hint: string; unit: '%' | '₹' }[] = [
  { key: 'gatewayFeePercent', label: 'Payment gateway fee', hint: 'Cashfree fee + GST on it, per online payment', unit: '%' },
  { key: 'nfcCardCostInr', label: 'NFC card cost', hint: 'Per card, for plans with the NFC card', unit: '₹' },
  { key: 'nfcShippingCostInr', label: 'Delivery cost', hint: 'Per NFC card shipped', unit: '₹' },
  { key: 'salesCommissionPercent', label: 'Sales team commission', hint: 'Default, when a seller made the sale', unit: '%' },
  { key: 'monthlyFixedCostInr', label: 'Fixed costs per month', hint: 'Hosting, domain, tools you pay every month', unit: '₹' },
  { key: 'gstPercent', label: 'GST rate', hint: 'Used only if your prices include GST', unit: '%' },
];

const today = () => {
  const d = new Date(Date.now() + 5.5 * 3_600_000);
  return d.toISOString().slice(0, 10);
};

export default function Costs() {
  const { data, error, loading, refreshing, refresh, reload } = useOwner<FinanceResponse>('/api/owner/finance');
  const [draft, setDraft] = useState<Record<string, string> | null>(null);
  const [gst, setGst] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'expense' | 'ads' | null>(null);
  const [form, setForm] = useState({ day: today(), amount: '', note: '', category: 'nfc_stock' as Category });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const settings = data?.settings;
  const value = (k: NumberField) => (draft && draft[k] !== undefined ? draft[k] : settings ? String(settings[k]) : '');
  const includesGst = gst ?? settings?.pricesIncludeGst ?? true;
  const dirty = Boolean(draft && Object.keys(draft).length) || (gst !== null && gst !== settings?.pricesIncludeGst);

  const save = async () => {
    setSaving(true);
    setNote(null);
    try {
      const body: Record<string, unknown> = { action: 'saveSettings', pricesIncludeGst: includesGst };
      for (const f of FIELDS) body[f.key] = Number(value(f.key).replace(/[^\d.]/g, ''));
      await ownerPost('/api/owner/finance', body);
      setDraft(null);
      setGst(null);
      setNote('Saved. Margins and profit now use these costs.');
      void refresh();
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setSaving(false);
    }
  };

  const openSheet = (kind: 'expense' | 'ads') => {
    setForm({ day: today(), amount: '', note: '', category: 'nfc_stock' });
    setFormError(null);
    setSheet(kind);
  };

  const submit = async () => {
    const amount = Number(form.amount.replace(/[^\d.]/g, ''));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.day)) return setFormError('Write the date as YYYY-MM-DD.');
    if (!Number.isFinite(amount) || (sheet === 'expense' && amount <= 0)) return setFormError('Enter an amount.');
    setBusy(true);
    setFormError(null);
    try {
      if (sheet === 'expense') await ownerPost('/api/owner/finance', { action: 'addExpense', day: form.day, amount, category: form.category, note: form.note });
      else await ownerPost('/api/owner/finance', { action: 'setAdSpend', day: form.day, amount, note: form.note });
      setSheet(null);
      void refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await ownerPost('/api/owner/finance', { action: 'deleteExpense', id });
      void refresh();
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Could not delete.');
    }
  };

  const removeAdDay = async (day: string) => {
    try {
      await ownerPost('/api/owner/finance', { action: 'setAdSpend', day, amount: 0 });
      void refresh();
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Could not delete.');
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <TopBar title="Costs and expenses" subtitle="Used for margin and net profit" onBack={() => router.back()} />
      <Screen refreshing={refreshing} onRefresh={refresh}>
        {loading && !data ? <Loading /> : error && !data ? <ErrorCard message={error} onRetry={reload} /> : data && settings ? (
          <>
            <Card>
              <SectionHead title="Cost per sale" />
              {FIELDS.map((f) => (
                <View key={f.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.divider }}>
                  <View style={{ flex: 1 }}>
                    <Text style={[type.body, { fontWeight: '600' }]}>{f.label}</Text>
                    <Text style={type.tiny}>{f.hint}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 10, height: 42, width: 108 }}>
                    {f.unit === '₹' && <Text style={[type.body, { color: colors.subdued, marginRight: 4 }]}>₹</Text>}
                    <TextInput
                      value={value(f.key)}
                      onChangeText={(t) => setDraft((d) => ({ ...(d || {}), [f.key]: t }))}
                      keyboardType="decimal-pad"
                      style={{ flex: 1, minWidth: 0, fontSize: 16, color: colors.text, textAlign: 'right' }}
                      accessibilityLabel={f.label}
                    />
                    {f.unit === '%' && <Text style={[type.body, { color: colors.subdued, marginLeft: 4 }]}>%</Text>}
                  </View>
                </View>
              ))}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[type.body, { fontWeight: '600' }]}>My prices include GST</Text>
                  <Text style={type.tiny}>Turn off if you are not GST registered</Text>
                </View>
                <Switch value={includesGst} onValueChange={setGst} trackColor={{ true: colors.green, false: colors.border }} thumbColor="#fff" />
              </View>
              <Button label="Save costs" onPress={save} busy={saving} disabled={!dirty} style={{ marginTop: 6 }} />
              {note ? <Text style={[type.small, { marginTop: 8 }]}>{note}</Text> : null}
            </Card>

            <SectionHead title="Ad spend added by hand" action="Add" onAction={() => openSheet('ads')} />
            <Text style={[type.small, { marginTop: -4 }]}>
              {data.meta.adsConnected ? 'Meta spend syncs on its own. Add spend here only for ads Meta does not report.' : 'Meta is not connected yet. Add your daily Meta spend here so profit is right.'}
            </Text>
            {data.manualAdSpend.length === 0 ? (
              <Empty title="Nothing added" />
            ) : (
              <Card style={{ paddingVertical: 4 }}>
                {data.manualAdSpend.map((a, i) => (
                  <Row key={a.day} title={dayLabel(a.day)} subtitle={a.note || 'Ad spend'} amount={inr(a.amount)} last={i === data.manualAdSpend.length - 1} onDelete={() => removeAdDay(a.day)} />
                ))}
              </Card>
            )}

            <SectionHead title="Other expenses (last 90 days)" action="Add" onAction={() => openSheet('expense')} />
            {data.expenses.length === 0 ? (
              <Empty title="No expenses" body="Add one-off costs like NFC stock, printing or tools." />
            ) : (
              <Card style={{ paddingVertical: 4 }}>
                {data.expenses.map((e, i) => (
                  <Row key={e.id} title={CATEGORY_LABEL[e.category] || e.category} subtitle={[dayLabel(e.day), e.note].filter(Boolean).join(' · ')} amount={inr(e.amount)} last={i === data.expenses.length - 1} onDelete={() => remove(e.id)} />
                ))}
              </Card>
            )}
          </>
        ) : null}
      </Screen>

      <Sheet visible={sheet !== null} onClose={() => setSheet(null)} title={sheet === 'ads' ? 'Add ad spend' : 'Add expense'}>
        <View style={{ gap: 12 }}>
          {sheet === 'expense' && (
            <Chips items={CATEGORIES.map((c) => ({ key: c.key, label: c.label }))} value={form.category} onChange={(category) => setForm((f) => ({ ...f, category }))} />
          )}
          <Field label="Date (YYYY-MM-DD)" value={form.day} onChange={(day) => setForm((f) => ({ ...f, day }))} />
          <Field label="Amount (₹)" value={form.amount} onChange={(amount) => setForm((f) => ({ ...f, amount }))} numeric autoFocus />
          <Field label="Note (optional)" value={form.note} onChange={(n) => setForm((f) => ({ ...f, note: n }))} />
          {formError ? <Text style={[type.small, { color: colors.red }]}>{formError}</Text> : null}
          <Button label="Save" icon={<Plus color={colors.lime} size={18} />} onPress={submit} busy={busy} />
        </View>
      </Sheet>
    </View>
  );
}

function Row({ title, subtitle, amount, last, onDelete }: { title: string; subtitle: string; amount: string; last: boolean; onDelete: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.divider }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[type.body, { fontWeight: '600' }]} numberOfLines={1}>{title}</Text>
        <Text style={type.small} numberOfLines={1}>{subtitle}</Text>
      </View>
      <Text style={[type.body, { fontWeight: '700' }]}>{amount}</Text>
      <Pressable onPress={onDelete} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Delete ${title}`} style={{ width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.redSoft }}>
        <Trash2 color={colors.red} size={16} />
      </Pressable>
    </View>
  );
}

function Field({ label, value, onChange, numeric, autoFocus }: { label: string; value: string; onChange: (v: string) => void; numeric?: boolean; autoFocus?: boolean }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={[type.small, { fontWeight: '600', color: colors.text }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType={numeric ? 'decimal-pad' : 'default'}
        autoFocus={autoFocus}
        style={{ height: 48, borderWidth: 1, borderColor: colors.border, borderRadius: radii.control, paddingHorizontal: 12, fontSize: 16, color: colors.text }}
        placeholderTextColor={colors.faint}
        accessibilityLabel={label}
      />
    </View>
  );
}
