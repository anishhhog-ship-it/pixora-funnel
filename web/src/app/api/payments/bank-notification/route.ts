import { timingSafeEqual } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { verifyAdminAccess } from '@/services/adminService';

/**
 * SECURITY: this endpoint used to activate the most recent trial business on
 * any unauthenticated POST. It now:
 *   1. requires BANK_NOTIFICATION_SECRET (server env) via the
 *      `x-pixora-webhook-secret` header, or a signed-in platform admin token
 *      (the admin "simulate" button), and
 *   2. never activates a business. Parsed notifications are only logged for
 *      manual review until a verified payment gateway (Cashfree) replaces it.
 */
function secretMatches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function isAuthorizedNotification(req: NextRequest, bodySecret?: string): Promise<boolean> {
  const expected = process.env.BANK_NOTIFICATION_SECRET || '';
  const provided = req.headers.get('x-pixora-webhook-secret') || bodySecret || '';
  if (expected.length >= 16 && provided && secretMatches(provided, expected)) return true;

  const bearer = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!bearer) return false;
  const admin = await verifyAdminAccess(bearer);
  return admin.isAdmin;
}

interface NotificationPayload {
  title?: string;
  message?: string;
  body?: string;
  text?: string;
  sender?: string;
  packageName?: string;
  amount?: number;
  utr?: string;
  secret?: string;
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json().catch(() => ({}));
    const payload: NotificationPayload = rawBody;

    if (!(await isAuthorizedNotification(req, typeof payload.secret === 'string' ? payload.secret : undefined))) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const text = payload.message || payload.body || payload.text || payload.title || '';
    const sender = payload.sender || payload.packageName || 'PhonePe / Bank SMS';

    if (!text && !payload.amount) {
      return NextResponse.json(
        { success: false, error: 'No notification text or amount provided.' },
        { status: 400 }
      );
    }

    // 1. Amount Extraction
    let amount = payload.amount;
    if (!amount) {
      const amountRegex = /(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i;
      const amountMatch = text.match(amountRegex);
      if (amountMatch) {
        amount = parseFloat(amountMatch[1].replace(/,/g, ''));
      } else {
        const altMatch = text.match(/(?:received|credited|added)\s*(?:of\s*)?(?:rs\.?|inr|₹)?\s*([\d,]+)/i);
        if (altMatch) {
          amount = parseFloat(altMatch[1].replace(/,/g, ''));
        }
      }
    }

    // 2. 12-digit UTR Extraction
    let utr = payload.utr;
    if (!utr) {
      const utrRegex = /(?:upi(?:\s*ref)?(?:\s*no)?|ref(?:\s*no)?|utr(?:\s*no)?|txn(?:\s*id)?|reference)\s*[:\-\/]?\s*(\d{10,16})/i;
      const utrMatch = text.match(utrRegex);
      if (utrMatch) {
        utr = utrMatch[1];
      } else {
        const generalUtrMatch = text.match(/\b(\d{12})\b/);
        if (generalUtrMatch) {
          utr = generalUtrMatch[1];
        }
      }
    }

    // 3. Record the notification for manual admin review. A bank SMS is not
    // proof of which customer paid, so it must never activate a business.
    try {
      const supabase = getSupabaseAdminClient();
      const { error: logError } = await (supabase as any).from('system_logs').insert({
        level: 'info',
        source: 'payments.bank-notification',
        message: 'Bank payment notification received (pending manual review)',
        context: {
          text: String(text).slice(0, 1000),
          amount: typeof amount === 'number' && Number.isFinite(amount) ? amount : null,
          utr: utr ? String(utr).slice(0, 32) : null,
          sender: String(sender).slice(0, 120),
        },
      });
      if (logError) console.warn('Bank notification log error:', logError.message);
    } catch (dbErr) {
      console.warn('Bank notification log error:', dbErr);
    }

    return NextResponse.json({
      success: true,
      message: 'Notification recorded for manual review. No account was activated.',
      parsed: {
        amount,
        utr,
        sender,
        text,
        matchedBusiness: null,
      },
    });
  } catch (error: any) {
    console.error('Bank notification webhook error:', error);
    return NextResponse.json({ success: false, error: error.message || 'Internal error' }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    status: 'ONLINE',
    endpoint: '/api/payments/bank-notification',
    supportedApps: ['PhonePe', 'Google Pay', 'Paytm', 'BHIM', 'HDFC', 'SBI', 'ICICI', 'Axis', 'MacroDroid'],
    format: {
      message: 'Received ₹2,599 from Rajesh (UPI Ref: 429381920391)',
      sender: 'com.phonepe.app',
    },
  });
}
