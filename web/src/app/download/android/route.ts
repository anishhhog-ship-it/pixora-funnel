import { MOBILE_DOWNLOAD_CONFIG } from '@/config/mobileDownload';

/**
 * Stable Android download link: always points at the current APK, wherever it
 * is hosted, so links shared on WhatsApp or printed in QR codes never go stale.
 */
export function GET() {
  const { apkUrl } = MOBILE_DOWNLOAD_CONFIG.android;

  // A file on this site stays a relative path, so the browser keeps the
  // visitor's own domain. (On Netlify, request.url is the internal
  // *.netlify.app deploy address, which would leak into the download bar.)
  const location = apkUrl.startsWith('/') && !apkUrl.startsWith('//')
    ? apkUrl
    : new URL(apkUrl).toString();

  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      'Cache-Control': 'no-store',
    },
  });
}
