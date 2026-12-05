import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Share, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import QRCode from 'react-native-qrcode-svg';
import { Check, ClipboardPaste, ExternalLink, MapPin } from 'lucide-react-native';
import { useSession } from '@/ctx';
import { useWorkspace } from '@/workspace';
import { colors, radii } from '@/theme';
import { getPublicFunnelUrl } from '@/lib/config';
import { createBusiness, MobileApiError, readMapsLink, type MapsListing } from '@/lib/mobileApi';
import { PrimaryButton, SecondaryButton } from '@/components/ui';

type Step = 'link' | 'details' | 'done';

const COMMON_TYPES = ['Restaurant', 'Café', 'Salon', 'Clinic', 'Retail store', 'Home decor store', 'Gym', 'Hotel', 'Bakery', 'Clothing store'];

const message = (error: unknown) => (error instanceof MobileApiError || error instanceof Error ? error.message : 'Something went wrong. Please try again.');

/** New owners set up their business here: paste a Google Maps link, check details, done. */
export default function SetupScreen() {
  const { session } = useSession();
  const { refresh } = useWorkspace();
  const token = session?.access_token || '';

  const [step, setStep] = useState<Step>('link');
  const [link, setLink] = useState('');
  const [listing, setListing] = useState<MapsListing | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [type, setType] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [slug, setSlug] = useState('');

  const check = async (text = link) => {
    if (!text.trim()) return setError('Paste the link you copied from Google Maps.');
    setBusy(true);
    setError(null);
    setListing(null);
    try {
      const result = await readMapsLink(token, text.trim());
      setListing(result.place);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  const paste = async () => {
    const text = (await Clipboard.getStringAsync()).trim();
    if (!text) return setError('Nothing copied yet. In Google Maps tap Share, then Copy link.');
    setLink(text);
    void check(text);
  };

  const continueToDetails = () => {
    if (!listing) return;
    setName(listing.name);
    setCity(listing.city);
    setError(null);
    setStep('details');
  };

  const create = async () => {
    if (name.trim().length < 2) return setError('Enter your business name.');
    if (type.trim().length < 2) return setError('Tell us what kind of business this is.');
    if (city.trim().length < 2) return setError('Enter your city.');
    if (!listing) return setStep('link');
    setBusy(true);
    setError(null);
    try {
      const result = await createBusiness(token, {
        name: name.trim(),
        category: type.trim(),
        city: city.trim(),
        phone: phone.trim(),
        placeId: listing.placeId,
        mapsUrl: listing.mapsUrl,
        reviewLink: listing.placeId ? '' : listing.reviewUrl,
      });
      setSlug(result.business.slug);
      setStep('done');
      void refresh(true);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  const pageUrl = getPublicFunnelUrl(slug) || '';

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {step !== 'done' && (
          <View style={styles.bar}>
            <View style={[styles.barSeg, styles.barOn]} />
            <View style={[styles.barSeg, step === 'details' && styles.barOn]} />
          </View>
        )}

        {step === 'link' && (
          <>
            <Text style={styles.eyebrow}>Step 1 of 2</Text>
            <Text style={styles.title}>Connect your Google listing</Text>
            <Text style={styles.lead}>Copy your business link from Google Maps and paste it here. We set up your Google review link from it.</Text>

            <View style={styles.how}>
              <HowRow n={1} text="Open your business on Google Maps">
                <TouchableOpacity accessibilityRole="link" style={styles.mapsBtn} onPress={() => void Linking.openURL('https://www.google.com/maps')}>
                  <MapPin color="#EA4335" size={16} /><Text style={styles.mapsBtnText}>Open Google Maps</Text>
                </TouchableOpacity>
              </HowRow>
              <HowRow n={2} text="Tap Share, then Copy link" />
              <HowRow n={3} text="Come back and paste it below" last />
            </View>

            <Text style={styles.label}>Your Google Maps link</Text>
            <View style={styles.inputRow}>
              <TextInput style={[styles.input, styles.flex]} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="maps.app.goo.gl/…" placeholderTextColor={colors.muted} value={link} onChangeText={(t) => { setLink(t); setListing(null); setError(null); }} />
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Paste link" style={styles.pasteBtn} onPress={() => void paste()}>
                <ClipboardPaste color="#fff" size={16} /><Text style={styles.pasteText}>Paste</Text>
              </TouchableOpacity>
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}
            {busy ? <ActivityIndicator color={colors.blue} style={{ marginVertical: 16 }} /> : null}
            {listing && !busy ? (
              <View style={styles.found}>
                <View style={styles.foundG}><Text style={styles.foundGText}>G</Text></View>
                <View style={styles.flex}>
                  <Text style={styles.foundName} numberOfLines={2}>{listing.name || 'Your business'}</Text>
                  <Text style={styles.foundSub}>{listing.city ? `${listing.city} · ` : ''}Google review link ready</Text>
                </View>
                <View style={styles.foundOk}><Check color="#fff" size={14} /></View>
              </View>
            ) : null}

            <View style={styles.gap} />
            {listing ? <PrimaryButton label="Continue" onPress={continueToDetails} /> : <PrimaryButton label="Check my link" onPress={() => void check()} disabled={busy || !link.trim()} />}
            <TouchableOpacity accessibilityRole="link" style={styles.addLink} onPress={() => void Linking.openURL('https://business.google.com/create')}>
              <Text style={styles.addLinkText}>Not on Google Maps yet? Add your business free</Text><ExternalLink color={colors.blue} size={14} />
            </TouchableOpacity>
          </>
        )}

        {step === 'details' && (
          <>
            <Text style={styles.eyebrow}>Step 2 of 2</Text>
            <Text style={styles.title}>Check your details</Text>
            <Text style={styles.lead}>This is what customers see on your review page. You can change it later.</Text>
            <Text style={styles.label}>Business name</Text>
            <TextInput style={styles.input} value={name} onChangeText={setName} maxLength={80} />
            <Text style={styles.label}>Type of business</Text>
            <TextInput style={styles.input} value={type} onChangeText={setType} maxLength={60} placeholder="e.g. Home decor store" placeholderTextColor={colors.muted} />
            <View style={styles.chips}>
              {COMMON_TYPES.map((t) => (
                <TouchableOpacity key={t} accessibilityRole="button" style={[styles.chip, type === t && styles.chipOn]} onPress={() => setType(t)}>
                  <Text style={[styles.chipText, type === t && styles.chipTextOn]}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.hint}>Type anything. It sets the review topics your customers can tap.</Text>
            <Text style={styles.label}>City</Text>
            <TextInput style={styles.input} value={city} onChangeText={setCity} maxLength={60} />
            <Text style={styles.label}>Phone (optional)</Text>
            <TextInput style={styles.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={20} placeholder="98765 43210" placeholderTextColor={colors.muted} />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <View style={styles.gap} />
            <PrimaryButton label={busy ? 'Creating…' : 'Create my free preview'} onPress={() => void create()} disabled={busy} />
            <View style={{ height: 10 }} />
            <SecondaryButton label="Back" onPress={() => setStep('link')} />
          </>
        )}

        {step === 'done' && (
          <View style={styles.doneWrap}>
            <View style={styles.doneIcon}><Check color={colors.black} size={30} /></View>
            <Text style={[styles.title, styles.center]}>Your preview is ready</Text>
            <Text style={[styles.lead, styles.center]}>{name} now has its own review page and QR code. Customers see &ldquo;not live yet&rdquo; until your page goes live.</Text>
            {pageUrl ? <View style={styles.qrCard}><QRCode value={pageUrl} size={180} /><Text style={styles.qrUrl} numberOfLines={1}>{pageUrl.replace(/^https?:\/\//, '')}</Text></View> : null}
            <PrimaryButton label="Open my preview" onPress={() => void Linking.openURL(pageUrl)} />
            <View style={{ height: 10 }} />
            <SecondaryButton label="Share link" onPress={() => void Share.share({ message: pageUrl })} />
            <View style={{ height: 10 }} />
            <SecondaryButton label="Go to my dashboard" onPress={() => router.replace('/')} />
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function HowRow({ n, text, last = false, children }: { n: number; text: string; last?: boolean; children?: React.ReactNode }) {
  return (
    <View style={[styles.howRow, !last && styles.howDivider]}>
      <View style={styles.howN}><Text style={styles.howNText}>{n}</Text></View>
      <View style={styles.flex}><Text style={styles.howText}>{text}</Text>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 20, paddingBottom: 48 },
  bar: { flexDirection: 'row', gap: 6, marginBottom: 20 },
  barSeg: { flex: 1, height: 4, borderRadius: 4, backgroundColor: '#E3E8E2' },
  barOn: { backgroundColor: colors.blue },
  eyebrow: { color: colors.blue, fontSize: 12, fontWeight: '700', letterSpacing: 1.4, textTransform: 'uppercase' },
  title: { color: colors.ink, fontSize: 28, fontWeight: '600', letterSpacing: -0.8, marginTop: 8, lineHeight: 33 },
  lead: { color: colors.body, fontSize: 15, lineHeight: 22, marginTop: 8, marginBottom: 20 },
  center: { textAlign: 'center' },
  how: { backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, marginBottom: 20 },
  howRow: { flexDirection: 'row', gap: 12, paddingVertical: 13 },
  howDivider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  howN: { width: 28, height: 28, borderRadius: 9, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
  howNText: { color: colors.lime, fontWeight: '700', fontSize: 13 },
  howText: { color: colors.ink, fontSize: 15, fontWeight: '600', paddingTop: 4 },
  mapsBtn: { flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start', marginTop: 9, minHeight: 40, paddingHorizontal: 14, borderRadius: 11, borderWidth: 1, borderColor: '#DADCE0', backgroundColor: '#fff' },
  mapsBtnText: { color: '#1F1F1F', fontSize: 14, fontWeight: '600' },
  label: { color: colors.ink, fontSize: 14, fontWeight: '600', marginBottom: 7, marginTop: 6 },
  input: { minHeight: 52, borderRadius: radii.button, borderWidth: 1, borderColor: '#DFE3DF', backgroundColor: '#fff', paddingHorizontal: 14, fontSize: 16, color: colors.ink, marginBottom: 8 },
  inputRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  pasteBtn: { minHeight: 52, paddingHorizontal: 16, borderRadius: radii.button, backgroundColor: colors.black, flexDirection: 'row', alignItems: 'center', gap: 6 },
  pasteText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  error: { color: colors.danger, backgroundColor: colors.dangerSoft, padding: 12, borderRadius: 12, fontSize: 14, marginTop: 8 },
  found: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: colors.blueSoft, borderWidth: 1, borderColor: '#DBEFD2', marginTop: 10 },
  foundG: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  foundGText: { color: '#4285F4', fontSize: 22, fontWeight: '700' },
  foundName: { color: colors.ink, fontSize: 15.5, fontWeight: '600' },
  foundSub: { color: '#0C5A31', fontSize: 12.5, fontWeight: '500', marginTop: 2 },
  foundOk: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center' },
  gap: { height: 18 },
  addLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 18, minHeight: 40 },
  addLinkText: { color: colors.blue, fontSize: 13.5, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff' },
  chipOn: { backgroundColor: colors.black, borderColor: colors.black },
  chipText: { color: colors.ink, fontSize: 13, fontWeight: '500' },
  chipTextOn: { color: colors.lime },
  hint: { color: colors.muted, fontSize: 12.5, marginBottom: 6 },
  doneWrap: { alignItems: 'stretch', paddingTop: 20 },
  doneIcon: { width: 64, height: 64, borderRadius: 20, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  qrCard: { alignItems: 'center', padding: 20, borderRadius: 22, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, marginBottom: 18, gap: 12 },
  qrUrl: { color: colors.body, fontSize: 13 },
});
