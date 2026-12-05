# Google sign-in branding and no-login previews

## Why Google says "to continue to wpjkmzwzijxzdldtaktz.supabase.co"

Google sign-in goes through Supabase, so Google shows the Supabase address of your project. You can change it in two ways:

| Way | Cost | What people see |
|---|---|---|
| **Google brand verification** (recommended) | Free | "Sign in to continue to **Pixora Funnel**", with your logo |
| Supabase custom domain (for example `auth.pixoraautomations.com`) | $10 a month add-on, paid Supabase plan | "to continue to auth.pixoraautomations.com" |

The free previews no longer use Google: owners only type their WhatsApp number. Google appears only when someone logs in or taps "Save with Google".

## Steps in Google Cloud (free, takes 2–5 working days for Google to check)

Use the Google account that owns the OAuth client for Supabase sign-in.

1. **Open the right project.** Go to console.cloud.google.com, pick the project that has your Supabase OAuth client, then open **Google Auth Platform**.
2. **Branding.** Fill in:
   - **App name:** `Pixora Funnel`. It must match the name on your home page exactly.
   - **User support email:** your support address.
   - **App logo:** upload `docs/brand/pixora-funnel-google-logo-120.png` (exactly 120 × 120 px, made from your logo).
   - **Application home page:** `https://funnel.pixoraautomations.com`
   - **Privacy policy:** `https://funnel.pixoraautomations.com/privacy`
   - **Terms of service:** `https://funnel.pixoraautomations.com/terms`
   - **Authorized domains:** `pixoraautomations.com` only. If `supabase.co` is in the list, remove it, because you can't prove you own it.
   - **Developer contact email:** your email.
3. **Prove you own the domain.** Open Google Search Console with the same Google account. Add `pixoraautomations.com` as a **Domain** property and add the TXT record it gives you at your domain provider (DNS). Wait until it says "Ownership verified".
4. **Data access (scopes).** Keep only `openid`, `.../auth/userinfo.email` and `.../auth/userinfo.profile`. These are non-sensitive, so Google only checks your branding, with no security review.
5. **Audience.** User type **External**. Press **Publish app** so the status is **In production**. Testing mode only lets test users sign in.
6. **Clients.** Leave the redirect URI as it is: `https://wpjkmzwzijxzdldtaktz.supabase.co/auth/v1/callback`. Changing it breaks sign-in.
7. **Verification Center.** Press **Verify branding** (or "Prepare for verification", then submit). Google emails the developer contact address. Answer quickly if they ask anything.
8. **Check it.** After Google approves, open an incognito window and tap "Continue with Google" on `/login`. It should say "to continue to Pixora Funnel" with your logo.

**Why Google rejects it, and how to avoid that:**

- The home page must be public and must show "Pixora Funnel" in the header. It already does.
- The home page must link to the same privacy policy as the Branding page. The footer already links to `/privacy`.
- The logo must not copy Google's logo or colours.

## Supabase switches for the no-login preview (Dashboard → Authentication)

1. **Sign In / Providers → "Allow anonymous sign-ins": ON.** This is what lets a free preview start with only a WhatsApp number. While it is off, the website asks for Google or email instead, as before. Nothing breaks.
2. **Sign In / Providers → "Allow manual linking": ON.** This lets a preview owner tap "Save with Google" later. While it is off, they can still save their login with email.
3. **Optional, recommended once you run ads: Attack Protection → CAPTCHA with Cloudflare Turnstile (free).** This stops bots from making lots of no-login accounts. Supabase already limits anonymous sign-ins to 30 an hour per IP address. If you turn this on, tell me so I can add the Turnstile box to step 1.
4. **URL Configuration → Redirect URLs:** add `https://funnel.pixoraautomations.com/dashboard/**` (and `http://localhost:3000/dashboard/**` for testing). "Save with Google" returns to `/dashboard` and the email link to `/dashboard/settings?tab=account`. Without this, Supabase sends them to the home page instead.

**What happens to a no-login owner:**

- **Step 1:** they type their WhatsApp number. Supabase makes an anonymous account kept on that phone, and the number shows straight away in the owner app's Win back list as "Stopped at step 2".
- **Steps 2 and 3:** they paste their Maps link and check their details. The preview is made, and the lead is linked to the business.
- **Afterwards:** the done screen and the dashboard show "Save your login" (Google, or email with a confirmation link and then a password in Settings → Account). Until they save it, the account works only on that phone. Logging out asks them to confirm first.
- **Old anonymous accounts that never made a preview** can be deleted from Supabase now and then. They hold no business.

## Logo prompt: "Pixora Funnel" app mark

Paste this into an image tool (Midjourney, Ideogram, Gemini, ChatGPT images):

> A premium app icon for "Pixora Funnel", a review-collection product by Pixora Automations. Rounded-square (squircle) tile with a glossy emerald-green gradient, from #2FD07A at the top left to #008044 at the bottom right. A soft glass highlight covers the top half, and a small lime (#CEF993) four-point sparkle sits in the top left corner, matching the existing Pixora Automations "P" icon style. In the centre is a bold, simple white symbol that shows the product: a clean funnel shape built from three stacked rounded bars getting narrower towards the bottom, with a single five-point star dropping out of the funnel's spout. The top bar is subtly shaped like a speech bubble, to suggest customer reviews. Flat white symbol with no outlines, geometric and friendly, with generous padding. Readable at 48 px. No text, no letters, no Google logo, no QR code detail. Centered, vector style, soft shadow under the tile, plain white background, 1024 × 1024.

**Variations to try:**

- **Wordmark lockup:** "Same icon on the left. On the right, in DM Sans Bold, 'Pixora' in black above 'Funnel' in green #00AD5C, with 'by Pixora Automations' in small grey #6D6969 text below. Horizontal layout, white background."
- **Google Branding logo (120 × 120):** "Same icon, flat colours, no shadow, no gloss, square canvas filled edge to edge with the green tile."
- **Dark version:** "Same icon on a #0B0F0C background, symbol in lime #CEF993 instead of white."

Done (5 Dec 2026): your final logo is in `docs/brand/` and every website and app icon is made from it.
