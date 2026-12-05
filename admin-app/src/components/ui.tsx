import { PropsWithChildren, ReactNode } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronRight, TrendingDown, TrendingUp, X } from 'lucide-react-native';
import { colors, radii, shadow, type } from '@/theme';

export function Screen({ children, refreshing, onRefresh, padded = true }: PropsWithChildren<{ refreshing?: boolean; onRefresh?: () => void; padded?: boolean }>) {
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={[padded && { padding: 16, paddingBottom: 32 }, { gap: 12 }]}
      refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} /> : undefined}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

export function TopBar({ title, subtitle, right, onBack }: { title: string; subtitle?: string; right?: ReactNode; onBack?: () => void }) {
  return (
    <View style={s.topBar}>
      {onBack && (
        <Pressable onPress={onBack} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back" style={s.back}>
          <ChevronRight color={colors.text} size={22} style={{ transform: [{ rotate: '180deg' }] }} />
        </Pressable>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={type.title} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={[type.small, { marginTop: 2 }]} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function Card({ children, style, onPress }: PropsWithChildren<{ style?: StyleProp<ViewStyle>; onPress?: () => void }>) {
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [s.card, style, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        {children}
      </Pressable>
    );
  }
  return <View style={[s.card, style]}>{children}</View>;
}

export function SectionHead({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={s.sectionHead}>
      <Text style={type.h2}>{title}</Text>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={8} accessibilityRole="button">
          <Text style={{ color: colors.green, fontWeight: '600', fontSize: 14 }}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Change({ value, invert = false, size = 13 }: { value: number | null | undefined; invert?: boolean; size?: number }) {
  if (value === null || value === undefined) return <Text style={{ fontSize: size, color: colors.faint }}>—</Text>;
  const up = value >= 0;
  const good = invert ? !up : up;
  const color = value === 0 ? colors.faint : good ? colors.green : colors.red;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
      <Icon color={color} size={size + 2} />
      <Text style={{ fontSize: size, fontWeight: '600', color }}>{Math.abs(value)}%</Text>
    </View>
  );
}

export function Pill({ label, tone = 'neutral', style }: { label: string; tone?: 'neutral' | 'green' | 'red' | 'amber' | 'meta' | 'lime' | 'dark'; style?: StyleProp<ViewStyle> }) {
  const map = {
    neutral: [colors.bg, colors.subdued],
    green: [colors.greenSoft, colors.green],
    red: [colors.redSoft, colors.red],
    amber: [colors.amberSoft, colors.amber],
    meta: [colors.metaSoft, colors.meta],
    lime: [colors.lime, colors.black],
    dark: [colors.black, colors.lime],
  }[tone];
  return (
    <View style={[{ alignSelf: 'flex-start', backgroundColor: map[0], borderRadius: radii.pill, paddingHorizontal: 8, paddingVertical: 3 }, style]}>
      <Text style={{ color: map[1], fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

export function Chips<T extends string>({ items, value, onChange }: { items: { key: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
      {items.map((item) => {
        const on = item.key === value;
        return (
          <Pressable
            key={item.key}
            onPress={() => onChange(item.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[s.chip, on && s.chipOn]}
          >
            <Text style={[s.chipText, on && { color: colors.lime }]}>{item.label}</Text>
            {item.count !== undefined && <Text style={[s.chipCount, on && { color: colors.black, backgroundColor: colors.lime }]}>{item.count}</Text>}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function Button({ label, onPress, tone = 'dark', icon, disabled, busy, style, small }: { label: string; onPress: () => void; tone?: 'dark' | 'light' | 'whatsapp' | 'danger'; icon?: ReactNode; disabled?: boolean; busy?: boolean; style?: StyleProp<ViewStyle>; small?: boolean }) {
  const bg = { dark: colors.black, light: colors.card, whatsapp: colors.whatsapp, danger: colors.redSoft }[tone];
  const fg = { dark: colors.lime, light: colors.text, whatsapp: '#FFFFFF', danger: colors.red }[tone];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      style={({ pressed }) => [
        { height: small ? 38 : 46, borderRadius: radii.control, backgroundColor: bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: small ? 12 : 16 },
        tone === 'light' && { borderWidth: 1, borderColor: colors.border },
        (disabled || busy) && { opacity: 0.5 },
        pressed && { opacity: 0.8 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} size="small" /> : icon}
      <Text style={{ color: fg, fontSize: small ? 14 : 15, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function ListRow({ title, subtitle, right, left, onPress, last }: { title: string; subtitle?: string; right?: ReactNode; left?: ReactNode; onPress?: () => void; last?: boolean }) {
  const body = (
    <View style={[s.row, !last && s.rowDivider]}>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[type.body, { fontWeight: '600' }]} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={[type.small, { marginTop: 2 }]} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {right}
      {onPress ? <ChevronRight color={colors.faint} size={18} /> : null}
    </View>
  );
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => pressed && { backgroundColor: colors.bg }}>{body}</Pressable> : body;
}

export function Avatar({ label, tone = 'green', size = 38 }: { label: string; tone?: 'green' | 'dark' | 'meta' | 'amber'; size?: number }) {
  const map = { green: [colors.greenSoft, colors.green], dark: [colors.black, colors.lime], meta: [colors.metaSoft, colors.meta], amber: [colors.amberSoft, colors.amber] }[tone];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 3, backgroundColor: map[0], alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: map[1], fontWeight: '700', fontSize: size * 0.36 }}>{label}</Text>
    </View>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={{ paddingVertical: 60, alignItems: 'center', gap: 10 }}>
      <ActivityIndicator color={colors.green} />
      <Text style={type.small}>{label}</Text>
    </View>
  );
}

export function ErrorCard({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 24 }}>
      <Text style={[type.body, { textAlign: 'center' }]}>{message}</Text>
      <Button label="Try again" tone="light" small onPress={onRetry} />
    </Card>
  );
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <Card style={{ alignItems: 'center', gap: 6, paddingVertical: 28 }}>
      <Text style={[type.h2, { textAlign: 'center' }]}>{title}</Text>
      {body ? <Text style={[type.small, { textAlign: 'center', maxWidth: 280 }]}>{body}</Text> : null}
      {action ? <View style={{ marginTop: 8 }}>{action}</View> : null}
    </Card>
  );
}

export function Sheet({ visible, onClose, title, children }: PropsWithChildren<{ visible: boolean; onClose: () => void; title: string }>) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.sheetBg} onPress={onClose} accessibilityLabel="Close" />
      <View style={[s.sheet, { paddingBottom: 16 + insets.bottom }]}>
        <View style={s.sheetHandle} />
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
          <Text style={[type.h2, { flex: 1, fontSize: 18 }]} numberOfLines={1}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close" style={s.sheetX}>
            <X color={colors.text} size={18} />
          </Pressable>
        </View>
        <ScrollView style={{ maxHeight: 560 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </View>
    </Modal>
  );
}

export function KV({ label, value, strong, tone, last }: { label: string; value: string; strong?: boolean; tone?: 'red' | 'green'; last?: boolean }) {
  const color = tone === 'red' ? colors.red : tone === 'green' ? colors.green : colors.text;
  return (
    <View style={[{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 9 }, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider }]}>
      <Text style={[type.body, { color: strong ? colors.text : colors.subdued, fontWeight: strong ? '700' : '400' }]}>{label}</Text>
      <Text style={[type.body, { color, fontWeight: strong ? '700' : '500', fontVariant: ['tabular-nums'] } as TextStyle]}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, backgroundColor: colors.bg },
  back: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  card: { backgroundColor: colors.card, borderRadius: radii.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, padding: 16, ...shadow },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: radii.pill, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  chipOn: { backgroundColor: colors.black, borderColor: colors.black },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.text },
  chipCount: { fontSize: 12, fontWeight: '700', color: colors.subdued, backgroundColor: colors.bg, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  sheetBg: { flex: 1, backgroundColor: 'rgba(8,12,9,0.45)' },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 8 },
  sheetHandle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 12 },
  sheetX: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
});
