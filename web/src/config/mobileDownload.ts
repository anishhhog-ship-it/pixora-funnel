import { PLATFORM_CONFIG } from '@/config/env';

export type MobilePlatform = 'android' | 'ios';

function readConfiguredUrl(...keys: string[]): string | null {
  for (const key of keys) {
    const value = process.env[key]?.trim();

    if (!value) {
      continue;
    }

    try {
      const url = new URL(value);

      if (url.protocol === 'https:' || url.protocol === 'http:') {
        return url.toString();
      }
    } catch {
      // Treat invalid values as unconfigured so the page never renders a dead link.
    }
  }

  return null;
}

const version = process.env.NEXT_PUBLIC_MOBILE_APP_VERSION?.trim() || '1.0.0';

/**
 * The Android APK clients download from /download.
 *
 * New release: build it, copy it to web/public/downloads/pixora-funnel-<version>.apk,
 * then update `version` (or NEXT_PUBLIC_MOBILE_APP_VERSION) and `sizeLabel`.
 * To host the file somewhere else (for example GitHub Releases), set
 * NEXT_PUBLIC_ANDROID_DOWNLOAD_URL to its full https link; /download/android
 * always redirects to the current file, so shared links never change.
 */
const ANDROID_APK = {
  file: `/downloads/pixora-funnel-${version}.apk`,
  sizeLabel: process.env.NEXT_PUBLIC_ANDROID_APK_SIZE?.trim() || '61 MB',
  minAndroid: '7.0',
};

export const MOBILE_DOWNLOAD_CONFIG = {
  appName: PLATFORM_CONFIG.appName,
  version,
  /** Stable link to share on WhatsApp, QR codes and the app itself. */
  downloadPage: '/download',
  android: {
    platform: 'android' as const,
    packageId: process.env.NEXT_PUBLIC_ANDROID_PACKAGE_ID?.trim() || 'com.pixora.funnel',
    /** Where /download/android sends people: a full https link, or a file on this site. */
    apkUrl: readConfiguredUrl('NEXT_PUBLIC_ANDROID_DOWNLOAD_URL') ?? ANDROID_APK.file,
    /** Stable download link used on the page. */
    downloadHref: '/download/android',
    sizeLabel: ANDROID_APK.sizeLabel,
    minAndroid: ANDROID_APK.minAndroid,
    playStoreUrl: readConfiguredUrl('NEXT_PUBLIC_ANDROID_PLAY_URL'),
  },
  ios: {
    platform: 'ios' as const,
    bundleId: process.env.NEXT_PUBLIC_IOS_BUNDLE_ID?.trim() || 'com.pixora.funnel',
    /** App Store or TestFlight link. While empty, iPhones get the home-screen web app. */
    url: readConfiguredUrl('NEXT_PUBLIC_IOS_STORE_URL', 'NEXT_PUBLIC_IOS_DOWNLOAD_URL'),
    /** Page the home-screen app opens; logged-in owners go straight on to their dashboard. */
    webAppStart: '/login',
  },
} satisfies {
  appName: string;
  version: string;
  downloadPage: string;
  android: {
    platform: 'android';
    packageId: string;
    apkUrl: string;
    downloadHref: string;
    sizeLabel: string;
    minAndroid: string;
    playStoreUrl: string | null;
  };
  ios: { platform: 'ios'; bundleId: string; url: string | null; webAppStart: string };
};
