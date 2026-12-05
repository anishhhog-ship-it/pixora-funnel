import { Platform, TextStyle, ViewStyle } from 'react-native';

/** Pixora Admin: calm Shopify-style surfaces with the Pixora black, green and lime. */
export const colors = {
  bg: '#F1F2F0',
  card: '#FFFFFF',
  border: '#E3E6E2',
  divider: '#EEF0ED',
  text: '#1A1D1B',
  subdued: '#5F6762',
  faint: '#8A938D',
  black: '#0B0F0C',
  green: '#008044',
  greenStrong: '#00AD5C',
  greenSoft: '#E3F6EA',
  lime: '#CEF993',
  limeSoft: '#F4FEE7',
  red: '#B42318',
  redSoft: '#FDECEA',
  amber: '#8A5A00',
  amberSoft: '#FFF4D6',
  meta: '#0866FF',
  metaSoft: '#EAF1FF',
  whatsapp: '#1FAF38',
  chartGrid: '#EEF1ED',
};

export const radii = { card: 16, control: 12, pill: 999 };

export const shadow: ViewStyle = Platform.select({
  ios: { shadowColor: '#0B2A18', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 3 },
  android: { elevation: 1 },
  default: { boxShadow: '0 1px 2px rgba(11,15,12,.06)' } as ViewStyle,
}) as ViewStyle;

export const type = {
  title: { fontSize: 22, fontWeight: '700', color: colors.text, letterSpacing: -0.3 } as TextStyle,
  h2: { fontSize: 16, fontWeight: '700', color: colors.text } as TextStyle,
  body: { fontSize: 15, color: colors.text } as TextStyle,
  small: { fontSize: 13, color: colors.subdued } as TextStyle,
  tiny: { fontSize: 12, color: colors.faint } as TextStyle,
  number: { fontSize: 28, fontWeight: '700', color: colors.text, letterSpacing: -0.5, fontVariant: ['tabular-nums'] } as TextStyle,
};
