import { Image } from 'react-native';

const LOGO_MARK = require('../../assets/logo-mark.png');

/** Pixora Funnel app mark (the brand logo). `dark` is kept for older call sites. */
export function Logo({ size = 36 }: { size?: number; dark?: boolean }) {
  return <Image source={LOGO_MARK} style={{ width: size, height: size }} accessibilityIgnoresInvertColors accessible={false} />;
}
