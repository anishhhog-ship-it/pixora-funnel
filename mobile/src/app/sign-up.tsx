import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useSession } from '@/ctx';
import { colors, radii } from '@/theme';
import { LogoMark, PrimaryButton } from '@/components/ui';

/** New owners create their account here, then set up their business in the app. */
export default function SignUpScreen() {
  const { signUp } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return Alert.alert('Check your email', 'Please enter a valid email address.');
    if (password.length < 8) return Alert.alert('Choose a longer password', 'Use at least 8 characters.');
    setBusy(true);
    try {
      const result = await signUp(clean, password);
      if (result === 'confirm-email') {
        Alert.alert('Confirm your email', `We sent a link to ${clean}. Open it, then log in here.`);
        router.replace('/sign-in');
      }
    } catch (error) {
      Alert.alert('Could not create your account', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.brandRow}><LogoMark /><Text style={styles.brandName}>Pixora Funnel</Text></View>
        <Text style={styles.eyebrow}>Free preview</Text>
        <Text style={styles.title}>Create your account</Text>
        <Text style={styles.subtitle}>Get your Google review page and QR in about a minute. No card needed.</Text>

        <Text style={styles.label}>Email</Text>
        <TextInput style={styles.input} autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="you@business.com" placeholderTextColor={colors.muted} value={email} onChangeText={setEmail} />
        <Text style={styles.label}>Password</Text>
        <TextInput style={styles.input} secureTextEntry autoComplete="new-password" placeholder="At least 8 characters" placeholderTextColor={colors.muted} value={password} onChangeText={setPassword} />

        <View style={{ height: 8 }} />
        <PrimaryButton label={busy ? 'Creating…' : 'Create account'} onPress={() => void submit()} disabled={busy} />

        <View style={styles.ticks}>
          {['Free preview, no time limit', 'Your QR code in minutes'].map((t) => (
            <View key={t} style={styles.tick}><Check color={colors.blue} size={15} /><Text style={styles.tickText}>{t}</Text></View>
          ))}
        </View>

        <TouchableOpacity accessibilityRole="link" style={styles.switch} onPress={() => router.replace('/sign-in')}>
          <Text style={styles.switchText}>Already have an account? <Text style={styles.switchLink}>Log in</Text></Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 22, paddingTop: 18, paddingBottom: 40 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 32 },
  brandName: { color: colors.ink, fontSize: 18, fontWeight: '600' },
  eyebrow: { color: colors.blue, fontSize: 12, fontWeight: '700', letterSpacing: 1.4, textTransform: 'uppercase' },
  title: { color: colors.ink, fontSize: 30, fontWeight: '600', letterSpacing: -0.8, marginTop: 8 },
  subtitle: { color: colors.body, fontSize: 15, lineHeight: 22, marginTop: 8, marginBottom: 24 },
  label: { color: colors.ink, fontSize: 14, fontWeight: '600', marginBottom: 7 },
  input: { minHeight: 52, borderRadius: radii.button, borderWidth: 1, borderColor: '#DFE3DF', backgroundColor: '#fff', paddingHorizontal: 14, fontSize: 16, color: colors.ink, marginBottom: 14 },
  ticks: { marginTop: 18, gap: 8 },
  tick: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tickText: { color: colors.body, fontSize: 14 },
  switch: { marginTop: 26, alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  switchText: { color: colors.body, fontSize: 15 },
  switchLink: { color: colors.blue, fontWeight: '600' },
});
