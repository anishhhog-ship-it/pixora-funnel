import { useEffect, useState } from 'react';
import { Linking, Pressable, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Flame, MoreHorizontal, Pencil, Phone, Send } from 'lucide-react-native';
import { Avatar, Button, Card, Chips, Empty, ErrorCard, Loading, Pill, Screen, Sheet, TopBar } from '@/components/ui';
import { useOwner } from '@/lib/useOwner';
import { ownerPost } from '@/lib/api';
import { ago, inr, initials } from '@/lib/format';
import { fillTemplate, firstName, loadTemplates, whatsappUrl, type Template } from '@/lib/templates';
import type { RecoverItem, RecoverResponse } from '@/lib/types';
import { colors, radii, type } from '@/theme';

type Tab = 'hot' | 'new' | 'contacted' | 'won' | 'all';
const STAGE_LABEL: Record<string, string> = { new: 'New', contacted: 'Messaged', replied: 'Replied', won: 'Won', lost: 'Lost' };
const STAGE_TONE: Record<string, 'neutral' | 'green' | 'amber' | 'red' | 'meta'> = { new: 'amber', contacted: 'meta', replied: 'green', won: 'green', lost: 'red' };

export default function Recover() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>((['hot', 'new', 'contacted', 'won', 'all'].includes(params.tab || '') ? params.tab : 'all') as Tab);
  const [seenParam, setSeenParam] = useState(params.tab);
  if (params.tab !== seenParam) {
    setSeenParam(params.tab);
    if (params.tab && ['hot', 'new', 'contacted', 'won', 'all'].includes(params.tab)) setTab(params.tab as Tab);
  }

  const { data, error, loading, refreshing, refresh, reload } = useOwner<RecoverResponse>(`/api/owner/recover?tab=${tab}`);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [offerFor, setOfferFor] = useState<RecoverItem | null>(null);
  const [menuFor, setMenuFor] = useState<RecoverItem | null>(null);
  const [numberFor, setNumberFor] = useState<RecoverItem | null>(null);
  const [numberText, setNumberText] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { void loadTemplates().then(setTemplates); }, [offerFor]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const target = (item: RecoverItem) => (item.leadId ? { leadId: item.leadId } : { businessId: item.businessId });

  const sendOffer = async (item: RecoverItem, template: Template) => {
    if (!item.whatsapp) return;
    const text = fillTemplate(template.text, { name: firstName(item.name, item.business), business: item.business, link: item.goLiveUrl });
    setOfferFor(null);
    await Linking.openURL(whatsappUrl(item.whatsapp, text)).catch(() => setToast('Could not open WhatsApp.'));
    try {
      await ownerPost('/api/owner/recover', { ...target(item), action: 'sent', template: template.id });
      setToast(`Marked ${item.business || item.name} as messaged`);
      void refresh();
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Could not save.');
    }
  };

  const setStage = async (item: RecoverItem, stage: string) => {
    setMenuFor(null);
    try {
      await ownerPost('/api/owner/recover', { ...target(item), action: 'stage', stage });
      setToast(`Moved to ${STAGE_LABEL[stage]}`);
      void refresh();
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Could not save.');
    }
  };

  const saveNumber = async () => {
    if (!numberFor) return;
    setBusy(true);
    try {
      await ownerPost('/api/owner/recover', { ...target(numberFor), action: 'whatsapp', whatsapp: numberText });
      setNumberFor(null);
      setToast('Number saved');
      void refresh();
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  };

  const c = data?.counts;
  return (
    <View style={{ flex: 1 }}>
      <TopBar title="Win back" subtitle="Previews and chats to message on WhatsApp" />
      <Screen refreshing={refreshing} onRefresh={refresh}>
        <Chips<Tab>
          items={[
            { key: 'all', label: 'Open', count: c?.all },
            { key: 'hot', label: 'Tried to pay', count: c?.hot },
            { key: 'new', label: 'Not messaged', count: c?.new },
            { key: 'contacted', label: 'Messaged', count: c?.contacted },
            { key: 'won', label: 'Won', count: c?.won },
          ]}
          value={tab}
          onChange={setTab}
        />
        {c && <Text style={type.small}>{c.withWhatsApp} of {c.all} open leads have a WhatsApp number.</Text>}

        {loading && !data ? <Loading /> : error && !data ? <ErrorCard message={error} onRetry={reload} /> : data && data.items.length === 0 ? (
          <Empty title={tab === 'won' ? 'No wins yet' : 'Nobody to message here'} body="Owners who make a free preview but don't pay show up here, with their WhatsApp number." />
        ) : data?.items.map((item) => (
          <Card key={item.key} style={{ padding: 14 }}>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Avatar label={initials(item.business || item.name)} tone={item.hot ? 'amber' : item.source.startsWith('meta') ? 'meta' : 'green'} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[type.body, { fontWeight: '700' }]} numberOfLines={1}>{item.business || item.name}</Text>
                <Text style={type.small} numberOfLines={1}>{[item.business && item.name !== item.business ? item.name : null, item.city, item.category].filter(Boolean).join(' · ') || item.sourceLabel}</Text>
              </View>
              <Pill label={STAGE_LABEL[item.stage] || item.stage} tone={STAGE_TONE[item.stage] || 'neutral'} />
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
              {item.hot && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.amberSoft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
                  <Flame color={colors.amber} size={13} />
                  <Text style={{ fontSize: 12, fontWeight: '600', color: colors.amber }}>Tried to pay {item.checkoutAmount ? inr(item.checkoutAmount) : ''}</Text>
                </View>
              )}
              <Pill label={item.sourceLabel} tone={item.source.startsWith('meta') ? 'meta' : 'neutral'} />
              <Pill label={`${item.businessId ? 'Preview' : 'Chat'} ${ago(item.createdAt)}`} />
              {item.contactCount > 0 && <Pill label={`Messaged ${item.contactCount}× · ${ago(item.lastContactedAt)}`} />}
            </View>

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              {item.whatsapp ? (
                <Button label="WhatsApp offer" tone="whatsapp" small icon={<Send color="#fff" size={16} />} onPress={() => setOfferFor(item)} style={{ flex: 1 }} />
              ) : (
                <Button label="Add WhatsApp number" tone="light" small icon={<Pencil color={colors.text} size={16} />} onPress={() => { setNumberText(''); setNumberFor(item); }} style={{ flex: 1 }} />
              )}
              {item.whatsapp && (
                <Pressable onPress={() => Linking.openURL(`tel:+${item.whatsapp}`)} accessibilityRole="button" accessibilityLabel={`Call ${item.whatsappDisplay}`} style={iconBtn}>
                  <Phone color={colors.text} size={18} />
                </Pressable>
              )}
              <Pressable onPress={() => setMenuFor(item)} accessibilityRole="button" accessibilityLabel="More actions" style={iconBtn}>
                <MoreHorizontal color={colors.text} size={18} />
              </Pressable>
            </View>
          </Card>
        ))}
      </Screen>

      <Sheet visible={Boolean(offerFor)} onClose={() => setOfferFor(null)} title={`Message ${offerFor?.business || offerFor?.name || ''}`}>
        {offerFor && (
          <View style={{ gap: 10 }}>
            <Text style={type.small}>Pick a message. WhatsApp opens with it ready; you can change it before sending.</Text>
            {templates.map((tpl) => (
              <Pressable key={tpl.id} onPress={() => sendOffer(offerFor, tpl)} accessibilityRole="button" style={({ pressed }) => [{ borderWidth: 1, borderColor: colors.border, borderRadius: radii.control, padding: 12 }, pressed && { backgroundColor: colors.bg }]}>
                <Text style={[type.body, { fontWeight: '700', marginBottom: 4 }]}>{tpl.title}</Text>
                <Text style={type.small} numberOfLines={4}>{fillTemplate(tpl.text, { name: firstName(offerFor.name, offerFor.business), business: offerFor.business, link: offerFor.goLiveUrl })}</Text>
              </Pressable>
            ))}
            <Button label="Edit these messages" tone="light" small onPress={() => { setOfferFor(null); router.push('/templates'); }} />
            <Text style={type.tiny}>To {offerFor.whatsappDisplay}</Text>
          </View>
        )}
      </Sheet>

      <Sheet visible={Boolean(menuFor)} onClose={() => setMenuFor(null)} title={menuFor?.business || menuFor?.name || 'Lead'}>
        {menuFor && (
          <View style={{ gap: 8 }}>
            {menuFor.whatsappDisplay ? <Text style={type.small}>WhatsApp {menuFor.whatsappDisplay}{menuFor.email ? ` · ${menuFor.email}` : ''}</Text> : null}
            <Button label="They replied" tone="light" onPress={() => setStage(menuFor, 'replied')} />
            <Button label="Mark as won" tone="light" onPress={() => setStage(menuFor, 'won')} />
            <Button label="Not interested" tone="light" onPress={() => setStage(menuFor, 'lost')} />
            {menuFor.stage !== 'new' && <Button label="Move back to not messaged" tone="light" onPress={() => setStage(menuFor, 'new')} />}
            <Button label="Change WhatsApp number" tone="light" onPress={() => { const m = menuFor; setMenuFor(null); setNumberText(m.whatsapp ? m.whatsapp.replace(/^91/, '') : ''); setNumberFor(m); }} />
            {menuFor.previewUrl && <Button label="Open their preview page" tone="dark" onPress={() => { const url = menuFor.previewUrl as string; setMenuFor(null); void Linking.openURL(url); }} />}
          </View>
        )}
      </Sheet>

      <Sheet visible={Boolean(numberFor)} onClose={() => setNumberFor(null)} title="WhatsApp number">
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: radii.control, paddingHorizontal: 12, height: 50 }}>
            <Text style={[type.body, { color: colors.subdued, marginRight: 8 }]}>+91</Text>
            <TextInput value={numberText} onChangeText={setNumberText} keyboardType="phone-pad" placeholder="98765 43210" placeholderTextColor={colors.faint} style={{ flex: 1, minWidth: 0, fontSize: 16, color: colors.text }} maxLength={16} autoFocus />
          </View>
          <Button label="Save number" onPress={saveNumber} busy={busy} />
        </View>
      </Sheet>

      {toast && (
        <View style={{ position: 'absolute', left: 16, right: 16, bottom: 16, backgroundColor: colors.black, borderRadius: 14, padding: 14 }} pointerEvents="none">
          <Text style={{ color: '#fff', fontSize: 14, fontWeight: '600', textAlign: 'center' }}>{toast}</Text>
        </View>
      )}
    </View>
  );
}

const iconBtn = { width: 38, height: 38, borderRadius: radii.control, borderWidth: 1, borderColor: colors.border, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: colors.card };
