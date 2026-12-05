import { MOBILE_DOWNLOAD_CONFIG } from '@/config/mobileDownload';

/**
 * Stable Android download link: always points at the current APK, wherever it
 * is hosted, so links shared on WhatsApp or printed in QR codes never go stale.
 */
export function GET(request: Request) {
  const target = new URL(MOBILE_DOWNLOAD_CONFIG.android.apkUrl, request.url);

  return new Response(null, {
    status: 302,
    headers: {
      Location: target.toString(),
      'Cache-Control': 'no-store',
    },
  });
}
