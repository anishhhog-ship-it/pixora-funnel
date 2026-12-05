import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Loading, Screen, TopBar } from '@/components/ui';
import { DEFAULT_TEMPLATES, fillTemplate, loadTemplates, saveTemplates, type Template } from '@/lib/templates';
import { colors, radii, type } from '@/theme';

export default function Templates() {
  const [list, setList] = useState<Template[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => { void loadTemplates().then(setList); }, []);

  const update = (id: string, patch: Partial<Template>) => {
    setNote(null);
    setList((l) => (l || []).map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const save = async () => {
    if (!list) return;
    setSaving(true);
    try {
      await saveTemplates(list.map((t) => ({ ...t, title: t.title.trim() || 'Message', text: t.text.trim() })));
      setNote('Saved on this phone.');
    } catch {
      setNote('Could not save. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    setList(DEFAULT_TEMPLATES);
    await saveTemplates(DEFAULT_TEMPLATES).catch(() => undefined);
    setNote('Back to the default messages.');
  };

  return (
    <View style={{ flex: 1 }}>
      <TopBar title="WhatsApp messages" subtitle="Used on the Win back tab" onBack={() => router.back()} />
      <Screen>
        <Card style={{ backgroundColor: colors.limeSoft, borderColor: colors.lime }}>
          <Text style={type.small}>
            Write <Text style={{ fontWeight: '700', color: colors.text }}>{'{name}'}</Text> for their first name, <Text style={{ fontWeight: '700', color: colors.text }}>{'{business}'}</Text> for the business name and <Text style={{ fontWeight: '700', color: colors.text }}>{'{link}'}</Text> for their go-live link. WhatsApp opens with the message ready, so you can still change it before sending.
          </Text>
        </Card>
        {!list ? <Loading /> : list.map((t) => (
          <Card key={t.id}>
            <TextInput
              value={t.title}
              onChangeText={(title) => update(t.id, { title })}
              maxLength={40}
              style={{ fontSize: 16, fontWeight: '700', color: colors.text, paddingVertical: 4 }}
              accessibilityLabel="Message name"
            />
            <TextInput
              value={t.text}
              onChangeText={(text) => update(t.id, { text })}
              multiline
              maxLength={600}
              style={{ minHeight: 96, borderWidth: 1, borderColor: colors.border, borderRadius: radii.control, padding: 12, fontSize: 15, lineHeight: 21, color: colors.text, textAlignVertical: 'top', marginTop: 6 }}
              accessibilityLabel={`${t.title} text`}
            />
            <Text style={[type.tiny, { marginTop: 8 }]} numberOfLines={3}>
              Preview: {fillTemplate(t.text, { name: 'Ravi', business: 'Sharma Sweets', link: 'pixora.link/go' })}
            </Text>
          </Card>
        ))}
        <Button label="Save messages" onPress={save} busy={saving} disabled={!list} />
        <Button label="Reset to defaults" tone="light" onPress={reset} />
        {note ? <Text style={[type.small, { textAlign: 'center' }]}>{note}</Text> : null}
      </Screen>
    </View>
  );
}
