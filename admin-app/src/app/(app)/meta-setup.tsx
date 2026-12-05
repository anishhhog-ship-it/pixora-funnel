import { useState, type ReactNode } from 'react';
import { Linking, Pressable, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { CheckCircle2, Circle, Copy, ExternalLink, Link2, RefreshCw, Unplug } from 'lucide-react-native';
import { Button, Card, ErrorCard, KV, Loading, Pill, Screen, Sheet, TopBar } from '@/components/ui';
import { useOwner } from '@/lib/useOwner';
import { ownerGet, ownerPost } from '@/lib/api';
import { ago } from '@/lib/format';
import type { MetaAdAccount, MetaConnection, MetaPixel } from '@/lib/types';
import { colors, radii, type } from '@/theme';

export default function MetaSetup() {
  const { data, error, loading, refreshing, refresh, reload } = useOwner<MetaConnection>('/api/owner/meta');
  const [token, setToken] = useState('');
  const [capi, setCapi] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const [picker, setPicker] = useState(false);
  const [accounts, setAccounts] = useState<MetaAdAccount[]>([]);
  const [pixels, setPixels] = useState<MetaPixel[]>([]);
  const [account, setAccount] = useState<string | null>(null);
  const [pixel, setPixel] = useState<string | null>(null);
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);

  const fail = (err: unknown) => setNote({ text: err instanceof Error ? err.message : 'Something went wrong.', bad: true });

  const openPicker = async (accountId?: string) => {
    setPicker(true);
    setPickerError(null);
    setBusy('options');
    try {
      const res = await ownerGet<MetaConnection>(`/api/owner/meta?options=1${accountId ? `&account=${accountId}` : ''}`);
      if (res.optionsError) setPickerError(res.optionsError);
      setAccounts(res.accounts || []);
      setPixels(res.pixels || []);
      const chosen = accountId || res.adAccount?.id || (res.accounts?.length === 1 ? res.accounts[0].id : null);
      setAccount(chosen);
      setPixel(accountId && accountId !== res.adAccount?.id ? (res.pixels?.length === 1 ? res.pixels[0].id : null) : res.pixel?.id || (res.pixels?.length === 1 ? res.pixels[0].id : null));
    } catch (err) {
      setPickerError(err instanceof Error ? err.message : 'Could not reach Meta.');
    } finally {
      setBusy(null);
    }
  };

  const connect = async () => {
    setBusy('connect');
    setNote(null);
    try {
      const res = await ownerPost<MetaConnection>('/api/owner/meta', { action: 'connect', token: token.trim() });
      setToken('');
      void refresh();
      if (res.connected && res.pixel) setNote({ text: `Connected to ${res.adAccount?.name}. ${res.synced ? `Pulled ${res.synced} days of ad spend.` : ''}` });
      else void openPicker();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  const saveChoice = async () => {
    if (!account) return setPickerError('Pick an ad account.');
    setBusy('select');
    setPickerError(null);
    try {
      const res = await ownerPost<MetaConnection>('/api/owner/meta', { action: 'select', adAccountId: account, pixelId: pixel || undefined });
      setPicker(false);
      setNote(res.syncError ? { text: `Saved, but Meta spend could not load: ${res.syncError}`, bad: true } : { text: `Saved. Pulled ${res.synced ?? 0} days of ad spend from ${res.adAccount?.name || 'Meta'}.` });
      void refresh();
    } catch (err) {
      setPickerError(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setBusy(null);
    }
  };

  const sync = async () => {
    setBusy('sync');
    setNote(null);
    try {
      const res = await ownerPost<{ days: number }>('/api/owner/finance', { action: 'syncMeta' });
      setNote({ text: `Updated ${res.days ?? 0} days of ad spend.` });
      void refresh();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  const saveCapi = async (remove = false) => {
    setBusy('capi');
    setNote(null);
    try {
      await ownerPost('/api/owner/meta', { action: 'capi', token: remove ? null : capi.trim() });
      setCapi('');
      setNote({ text: remove ? 'Conversions API turned off.' : 'Conversions API is on. Sales are now also sent from the server.' });
      void refresh();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  const disconnect = async () => {
    setConfirmOff(false);
    setBusy('off');
    try {
      await ownerPost('/api/owner/meta', { action: 'disconnect' });
      setNote({ text: 'Meta disconnected. Past ad spend stays in your numbers.' });
      void refresh();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  const copyParams = async () => {
    if (!data) return;
    await Clipboard.setStringAsync(data.urlParameters);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const fromEnv = data?.source === 'env';

  return (
    <View style={{ flex: 1 }}>
      <TopBar title="Connect Meta" subtitle="Ad spend, campaigns and Pixel. Free." onBack={() => router.back()} />
      <Screen refreshing={refreshing} onRefresh={refresh}>
        {loading && !data ? <Loading /> : error && !data ? <ErrorCard message={error} onRetry={reload} /> : data ? (
          <>
            <Card style={data.connected ? { borderColor: colors.green } : undefined}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                {data.connected ? <CheckCircle2 color={colors.green} size={24} /> : <Circle color={colors.faint} size={24} />}
                <Text style={[type.h2, { flex: 1 }]}>{data.connected ? 'Meta is connected' : data.tokenSaved ? 'Pick your ad account' : 'Not connected yet'}</Text>
                {fromEnv ? <Pill label="Hosting settings" /> : null}
              </View>
              {data.connected ? (
                <>
                  <KV label="Ad account" value={data.adAccount?.name || `act_${data.adAccount?.id}`} />
                  <KV label="Pixel" value={data.pixel ? data.pixel.name || data.pixel.id : 'Not picked'} />
                  <KV label="Conversions API" value={data.conversionsApi ? 'On' : 'Off (optional)'} />
                  {data.tokenHint ? <KV label="Token" value={data.tokenHint} /> : null}
                  <KV label="Last sync" value={data.lastSync ? ago(data.lastSync) : 'Not yet'} last />
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                    <Button label="Sync now" tone="light" small busy={busy === 'sync'} icon={<RefreshCw color={colors.text} size={16} />} onPress={sync} style={{ flex: 1 }} />
                    {!fromEnv && <Button label="Change" tone="light" small icon={<Link2 color={colors.text} size={16} />} onPress={() => void openPicker()} style={{ flex: 1 }} />}
                  </View>
                </>
              ) : data.tokenSaved ? (
                <>
                  <Text style={type.small}>Your token works. Choose which ad account and Pixel this app should use.</Text>
                  <Button label="Choose ad account" onPress={() => void openPicker()} style={{ marginTop: 12 }} />
                </>
              ) : (
                <Text style={type.small}>Connect once and the app shows your real ad spend, cost per sale and profit after ads. The website also starts sending visits, sign-ups, previews and sales to your Pixel.</Text>
              )}
              {note ? <Text style={[type.small, { marginTop: 10, color: note.bad ? colors.red : colors.green }]}>{note.text}</Text> : null}
            </Card>

            {!data.tokenSaved && (
              <>
                <Step n={1} title="Make a Meta access token">
                  <Bullet>Open Business settings → Users → System users → Add. Name it Pixora, role Admin.</Bullet>
                  <Bullet>Click Assign assets → Ad accounts → your ad account → turn on View performance. Do the same under Pixels (Datasets) for your Pixel.</Bullet>
                  <Bullet>Click Generate new token → pick your app → expiry Never → tick ads_read → Generate. Copy it.</Bullet>
                  <Bullet>No app in the list? First make a free one at developers.facebook.com → My Apps → Create app → Business.</Bullet>
                  <Button label="Open Business settings" tone="light" small icon={<ExternalLink color={colors.text} size={16} />} onPress={() => Linking.openURL('https://business.facebook.com/settings/system-users')} style={{ marginTop: 10 }} />
                </Step>

                <Step n={2} title="Paste it here">
                  <TextInput
                    value={token}
                    onChangeText={setToken}
                    placeholder="EAA…"
                    placeholderTextColor={colors.faint}
                    autoCapitalize="none"
                    autoCorrect={false}
                    secureTextEntry
                    style={input}
                    accessibilityLabel="Meta access token"
                  />
                  <Text style={[type.tiny, { marginTop: 6 }]}>Saved encrypted on your server. The app only shows its last 4 characters.</Text>
                  <Button label="Connect" onPress={connect} busy={busy === 'connect'} disabled={token.trim().length < 20} style={{ marginTop: 10 }} />
                </Step>
              </>
            )}

            <Step n={data.tokenSaved ? 1 : 3} title="Tag your ad links" done={undefined}>
              <Text style={type.small}>So each visitor and sale shows which campaign and ad it came from. In every ad: Destination → Website URL → URL parameters, paste:</Text>
              <View style={{ backgroundColor: colors.bg, borderRadius: radii.control, padding: 12, marginTop: 8 }}>
                <Text selectable style={{ fontFamily: 'monospace', fontSize: 12, lineHeight: 18, color: colors.text }}>{data.urlParameters}</Text>
              </View>
              <Button label={copied ? 'Copied' : 'Copy URL parameters'} tone="light" small icon={<Copy color={colors.text} size={16} />} onPress={copyParams} style={{ marginTop: 10 }} />
            </Step>

            {data.connected && !fromEnv && (
              <Step n={2} title="Conversions API (optional)" done={data.conversionsApi}>
                <Text style={type.small}>Meta still counts your sales when a phone blocks the Pixel. Events Manager → your Pixel → Settings → Conversions API → Generate access token.</Text>
                {data.conversionsApi ? (
                  <Button label="Turn off" tone="light" small busy={busy === 'capi'} onPress={() => saveCapi(true)} style={{ marginTop: 10 }} />
                ) : (
                  <>
                    <TextInput value={capi} onChangeText={setCapi} placeholder="Conversions API token" placeholderTextColor={colors.faint} autoCapitalize="none" autoCorrect={false} secureTextEntry style={[input, { marginTop: 10 }]} accessibilityLabel="Conversions API token" />
                    <Button label="Save" tone="light" small busy={busy === 'capi'} disabled={capi.trim().length < 20} onPress={() => saveCapi(false)} style={{ marginTop: 8 }} />
                  </>
                )}
              </Step>
            )}

            {data.tokenSaved && !fromEnv && (
              <Button label="Disconnect Meta" tone="danger" icon={<Unplug color={colors.red} size={18} />} busy={busy === 'off'} onPress={() => setConfirmOff(true)} />
            )}
            <Text style={[type.tiny, { textAlign: 'center' }]}>List the Meta Pixel in your Privacy Policy before running ads.</Text>
          </>
        ) : null}
      </Screen>

      <Sheet visible={picker} onClose={() => setPicker(false)} title="Ad account and Pixel">
        {busy === 'options' && !accounts.length ? <Loading label="Asking Meta…" /> : (
          <View style={{ gap: 8 }}>
            {pickerError ? <Text style={[type.small, { color: colors.red }]}>{pickerError}</Text> : null}
            <Text style={[type.small, { fontWeight: '700', color: colors.text }]}>Ad account</Text>
            {accounts.map((a) => (
              <Choice key={a.id} on={account === a.id} title={a.name} subtitle={`act_${a.id}${a.currency ? ` · ${a.currency}` : ''}${a.active ? '' : ' · not active'}`} onPress={() => { if (a.id !== account) void openPicker(a.id); }} />
            ))}
            <Text style={[type.small, { fontWeight: '700', color: colors.text, marginTop: 8 }]}>Pixel</Text>
            {busy === 'options' ? <Loading label="Loading Pixels…" /> : pixels.length === 0 ? (
              <Text style={type.small}>No Pixel in this ad account yet. Make one in Events Manager → Connect data sources → Web, then come back.</Text>
            ) : pixels.map((p) => (
              <Choice key={p.id} on={pixel === p.id} title={p.name} subtitle={`${p.id}${p.lastFired ? ` · last event ${ago(p.lastFired)}` : ' · no events yet'}`} onPress={() => setPixel(p.id)} />
            ))}
            <Button label="Save" onPress={saveChoice} busy={busy === 'select'} disabled={!account} style={{ marginTop: 8 }} />
          </View>
        )}
      </Sheet>

      <Sheet visible={confirmOff} onClose={() => setConfirmOff(false)} title="Disconnect Meta?">
        <View style={{ gap: 10 }}>
          <Text style={type.small}>The app stops reading ad spend and the website stops loading your Pixel. Ad spend already pulled stays. You can connect again any time.</Text>
          <Button label="Disconnect" tone="danger" onPress={disconnect} />
          <Button label="Keep connected" tone="light" onPress={() => setConfirmOff(false)} />
        </View>
      </Sheet>
    </View>
  );
}

const input = { height: 48, borderWidth: 1, borderColor: colors.border, borderRadius: radii.control, paddingHorizontal: 12, fontSize: 16, color: colors.text, minWidth: 0 } as const;

function Step({ n, title, done, children }: { n: number; title: string; done?: boolean; children: ReactNode }) {
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: done ? colors.green : colors.black, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: done ? '#fff' : colors.lime, fontWeight: '700', fontSize: 13 }}>{done ? '✓' : n}</Text>
        </View>
        <Text style={[type.h2, { flex: 1 }]}>{title}</Text>
      </View>
      {children}
    </Card>
  );
}

function Bullet({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
      <Text style={[type.small, { color: colors.green, fontWeight: '700' }]}>•</Text>
      <Text style={[type.small, { flex: 1, color: colors.text }]}>{children}</Text>
    </View>
  );
}

function Choice({ on, title, subtitle, onPress }: { on: boolean; title: string; subtitle: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: on ? colors.black : colors.border, borderRadius: radii.control, padding: 12 }, pressed && { backgroundColor: colors.bg }]}>
      {on ? <CheckCircle2 color={colors.black} size={20} /> : <Circle color={colors.faint} size={20} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[type.body, { fontWeight: '600' }]} numberOfLines={1}>{title}</Text>
        <Text style={type.tiny} numberOfLines={1}>{subtitle}</Text>
      </View>
    </Pressable>
  );
}
