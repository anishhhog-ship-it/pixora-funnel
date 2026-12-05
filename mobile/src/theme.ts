import { Platform, ViewStyle } from 'react-native';

export const colors = {
  // Pixora brand (green, black and lime). Older names are kept so every screen picks these up.
  navy: '#0B0F0C',
  blue: '#008044',
  blueDark: '#00763F',
  blueSoft: '#F4FEE7',
  bluePale: '#F6F8F5',
  mint: '#E4F8EC',
  mintText: '#0B7A3B',
  orange: '#F5B400',
  ink: '#0B0F0C',
  body: '#4F5852',
  muted: '#8A938D',
  border: '#E3E8E2',
  surface: '#FFFFFF',
  background: '#F6F8F5',
  danger: '#B42318',
  dangerSoft: '#FFF1F0',
  /** Brand accent used on black buttons and active tabs. */
  lime: '#CEF993',
  black: '#000000',
};

export const radii = {
  card: 22,
  button: 14,
  pill: 999,
};

export const shadow: ViewStyle = Platform.select({
  ios: {
    shadowColor: '#0B2A18',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
  },
  android: {
    elevation: 3,
  },
  default: {},
});
