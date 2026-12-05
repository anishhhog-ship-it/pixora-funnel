import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Eye, EyeOff, Lock } from 'lucide-react-native';
import { useSession } from '@/ctx';
import { Button } from '@/components/ui';
import { Logo } from '@/components/Logo';
import { colors, radii, type } from '@/theme';

export default function SignIn() {
  const { signIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!email.trim() || !password) return setError('Enter your email and password.');
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.black }}>
      <View style={s.wrap}>
        <View style={{ alignItems: 'center', gap: 14, marginBottom: 28 }}>
          <Logo size={64} />
          <Text style={{ color: '#fff', fontSize: 26, fontWeight: '700', letterSpacing: -0.4 }}>Pixora Admin</Text>
          <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 15, textAlign: 'center', maxWidth: 300 }}>Sales, profit, Meta ads and win-backs for Pixora Funnel.</Text>
        </View>
        <View style={s.card}>
          <Text style={s.label}>Email</Text>
          <TextInput style={s.input} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="you@example.com" placeholderTextColor={colors.faint} />
          <Text style={[s.label, { marginTop: 14 }]}>Password</Text>
          <View style={[s.input, { flexDirection: 'row', alignItems: 'center', paddingRight: 4 }]}>
            <TextInput style={{ flex: 1, minWidth: 0, fontSize: 16, color: colors.text, height: '100%' }} value={password} onChangeText={setPassword} secureTextEntry={!show} autoComplete="password" placeholder="Your admin password" placeholderTextColor={colors.faint} onSubmitEditing={submit} />
            <Pressable onPress={() => setShow((v) => !v)} hitSlop={8} style={{ padding: 8 }} accessibilityLabel={show ? 'Hide password' : 'Show password'}>
              {show ? <EyeOff color={colors.subdued} size={20} /> : <Eye color={colors.subdued} size={20} />}
            </Pressable>
          </View>
          {error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
          <Button label="Sign in" onPress={submit} busy={busy} style={{ marginTop: 18 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center', marginTop: 14 }}>
            <Lock color={colors.faint} size={13} />
            <Text style={type.tiny}>Only the Pixora super admin account can sign in.</Text>
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', padding: 20 },
  card: { backgroundColor: colors.card, borderRadius: 24, padding: 20 },
  label: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 6 },
  input: { height: 50, borderWidth: 1, borderColor: colors.border, borderRadius: radii.control, paddingHorizontal: 14, fontSize: 16, color: colors.text, backgroundColor: '#fff' },
  error: { marginTop: 12, color: colors.red, fontSize: 14 },
});
