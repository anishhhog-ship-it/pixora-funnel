# Pixora Funnel: sell-ready report (5 December 2026)

Everything below is built and tested locally. **Nothing is committed or deployed yet.** As agreed, it all goes out as one final commit after you check it.

## 1. What changed

### Customer review page (funnel)
- **Return visits show a thank-you screen.** Customers coming back from Google (tab switch, back button or in-app browser reload) now land on it instead of the instructions popup. It stays that way for 2 hours after they leave for Google.
- **Better thank-you screen:**
  - your menu or catalogue first;
  - then Call, WhatsApp, Directions, Website and Share;
  - a "Didn't finish posting? Open Google" box and a "Write again" link.
- **Every business type works.** 60 new business families sit on top of the 32 built-in ones (home decor, furniture, mobile repair, laundry, packers and movers, PG and hostel, diagnostics and more). Anything else gets reviews written around the owner's own wording, for example "Astrologer service". Tested on 203 business types. The 32 built-in types behave exactly as before. No AI and no cost.
- **Any typed business type is accepted,** with suggestions, in onboarding, the app and Settings.

### Sign-up and onboarding (zero API cost)
- **Three steps, no login:**
  1. WhatsApp number only. No account form, no password, no OTP. A Supabase anonymous account is made quietly, kept on that phone, and the number lands in the owner app's Win back list straight away ("Stopped at step 2").
  2. Paste your Google Maps share link.
  3. Check your details (the WhatsApp number is filled in).
- **Save your login (optional):** the done screen and the dashboard offer "Save with Google" or email, so the owner can open the dashboard from any phone. Logging out without saving asks them to confirm first. Returning owners still log in with Google or email ("Already have an account? Log in").
- **Needs one Supabase switch:** "Allow anonymous sign-ins" (and "Allow manual linking" for Save with Google). While it is off, step 1 falls back to Google or email, so nothing breaks. Steps are in `docs/GOOGLE-SIGNIN-BRANDING.md`.
- **The Maps link is read for free.** Our server follows the link on Google and works out the official place ID for the "write a review" link. The city comes from free OpenStreetMap data. This was tested on 4 real links from your database, and Google confirmed each one.
- **Fixed bugs from the old flow:**
  - Failed saves showed "done".
  - New users were told they already had a business.
  - Search showed made-up ratings and addresses.
  - A wrong password quietly logged into a fake account.
- **Deleted:** the paid Google Places search and its fake-data fallback, which also put the server API key in links sent to the browser.

### Website (all mobile-first, new brand)
- **New Pixora Funnel logo (the funnel and star tile you sent):** used for the site header and footer, favicons, the installed web app, the Apple icon, the share image, the logos that show the name next to the mark, and both Android apps' icons, splash screens and in-app marks. Master files are in `docs/brand/`, including the 120 px logo for Google's branding page. Icon links carry `?v=2` so browsers and WhatsApp drop the old cached copies.
- **New pages:**
  - `/about` with the founder story and vision (Anish Mitharwal);
  - an interactive founder section on the home page;
  - `/contact`, `/partner-program`, `/refund-policy`, `/shipping-policy`;
  - a new app download page at `/download`.
- **Rebuilt:** `/terms`, `/privacy`, `/login` (with a working "Forgot password"), `/reset-password` and `/payment/return`.
- **Redirects:** `/admin-login`, `/verify` and `/signup` now forward to the new pages.
- **Footer:** now carries Company and Policies links. This is what Cashfree checks: business name, founder, contact, terms, privacy, refunds and delivery.
- **Checked:** 16 public pages at 360px, 390px and 1440px. No sideways scrolling and no console errors.

### Client dashboard
- **New frame:**
  - phone tab bar: Home, Reviews, QR, Catalogue, and More (a sheet with the rest);
  - brand sidebar on desktop;
  - business switcher with a Preview/Live badge.
- **Home:** a new top section with View page, Share link, Get QR and Edit page.
- **Settings:** "Connect your Google listing" uses the same free link reader, and Business type accepts anything.
- **Store:** shows "Order on WhatsApp" because its database tables don't exist on the live database yet (see section 3).
- **Site-wide colours:** the old blue-grey neutrals are replaced with the brand green-grey, so the remaining inner pages match too.

### Dashboard inner pages (second pass)
- **Shared pieces restyled:** page headers, cards, stat tiles, loading, empty and error states, plus a readability layer: no 10–11px text on phones, and inputs no longer zoom on iPhone. The same layer covers admin and sales pages.
- **Auto Reply replaced:** a free reply helper (pick stars, get a ready reply, copy, open Google) plus an honest "Automatic replies are coming soon" note. This replaces the fake 14-day beta countdown.
- **Support:** removed the unbacked claims ("avg reply under 5 minutes", "24/7").
- **Settings:** the Business information card now fits on phones.
- **Wording:** clearer titles and messages on QR, Customers, Menu, Analytics and Settings.

### Admin and sales portals
- **One shared frame for both**, matching the client dashboard:
  - phone: bottom tabs plus a More sheet with every page, grouped;
    - admin tabs: Overview, Customers, Payments, Support;
    - sales tabs: Today, Leads, Demo, Follow-ups;
  - desktop: a grouped sidebar;
  - header search that works: admin search goes to Customers, Businesses or Orders; sales search opens Leads (before, the sales search box did nothing);
  - an account menu with Sign out. Admin had no sign-out before.
- **Admin overview rebuilt:**
  - period switch: 7 days, 30 days, 90 days, 1 year;
  - six number tiles;
  - a "Needs attention" list: waiting tickets, trials ending, broken Google links, suspended accounts;
  - growth chart, new customers with Suspend/Reactivate, orders, Google listings and support.
  - Before, the page spun forever when data failed to load; now it shows an error with "Try again".
- **Sales home rebuilt as "Your sales today":**
  - today's follow-ups first, each with Call and WhatsApp buttons;
  - then the pipeline, number tiles, latest leads, lead sources, activity and a 30-day chart.
  - "Add lead" opens the add form directly.
- **Every other admin and sales page (33):**
  - on phones, wide tables turn into readable cards with the column names shown;
  - page titles and buttons stack instead of squeezing;
  - plain titles: "Customer Management" is now "Customers", "Sales Telemetry & Conversion Analytics" is now "Reports";
  - technical error text such as "Minified React error #441" now reads as a plain message.
- **Checked:** all 35 staff pages at 390px and 1440px with sample data, with no sideways scrolling.

### Client app (Android)
- **Sign-up and setup in the app:**
  - new owners can sign up (email);
  - set up their business inside the app (paste link, then details, then QR and share);
  - existing owners log in as before.
- **Brand:** brand colours and new Pixora app icons replace the default Expo ones.
- **Push notifications:** the app registers for push.
- **Packages:** updated to the versions Expo SDK 57 expects. One indirect library was incompatible and broke the Android build.
- **Test APK:** `builds/PixoraFunnel-1.0.0-test.apk` (58 MB) installs on any Android phone for testing. It is signed with the Android debug key, so for Google Play, build a release-signed AAB with `eas build` or with your own upload key.

### Targeted notifications (free)
- **Where to send from:** Admin → Notifications.
- **Who gets it:** pick by business type (for example "Home decor"), city, plan (preview or live) and join date. "Check audience" shows the count, then you send.
- **Where it arrives:**
  - every match gets it in the dashboard bell;
  - phones with the app also get a push, sent free through Expo.
- **Templates included:** "Ready to start selling online?", "Go live reminder", "NFC cards".
- **History:** a log of every send is kept.

### Partner program
- **Public page:** `/partner-program` explains the agreed rules:
  - 10%, 12% or 15% per sale, based on monthly volume;
  - ₹1,000 ad fund;
  - 30-day attribution;
  - payouts around the 15th.
- **Apply:** applications come through WhatsApp.
- **Partner portal:** already mobile-first in the new brand.

### Scale and safety
- **Database indexes** for page-visit and AI-limit checks.
- **Locked database functions:** two that anyone could call through the API, including one that could use up lifetime plan slots.
- **Database changes applied to live:** only new tables, columns and indexes, plus those two permission locks. No existing data changed. All are saved in `supabase/migrations/202612050*`.
- **Tests:** all 9 test suites pass, and the production build is clean (104 pages).

### Owner app "Pixora Admin" (Android, your phone only)
- **What it is:** a separate app in `admin-app/`, styled like the Shopify admin app. Only the super admin account can sign in; every other account is refused by the app and by the server.
- **Tabs:**
  - **Home:** net profit, sales, orders, Meta ad spend, return on ads, the "from ad click to sale" funnel (Meta only or all visitors), a to-do list, latest sales and where customers come from. Range: today, yesterday, 7, 30, 90 or 365 days.
  - **Sales:** a full profit statement and every sale with its own margin (price − GST if included − gateway fee − NFC card and delivery − partner and sales commission − its share of Meta ad spend − refunds).
  - **Win back:** everyone who made a free preview but didn't pay, plus chatbot visitors who left a number. "Tried to pay" shows people whose Cashfree payment didn't finish. One tap opens WhatsApp with a ready offer; the lead then moves to "Messaged". Stages: new, messaged, replied, won, lost. A paid order moves the lead to "Won" by itself.
  - **Customers:** search and filter live and preview businesses, then WhatsApp, call or open their page.
  - **More:** Traffic and Meta ads (sources, campaigns, devices, pages, "Sync now"), Chatbot chats, editable WhatsApp messages, Costs and expenses, and a step-by-step "Connect Meta" guide.
- **Alerts:** "New free preview", "New sale ₹2,599" and "Chatbot lead" pushes go to this app only (never to customers). They need an Expo project ID (`eas init` in `admin-app/`) and Firebase, the same as the client app.
- **APK:** `builds/PixoraAdmin-1.0.0.apk`, signed with the debug key for sideloading. It is not meant for Play.

### Meta ads tracking, WhatsApp capture and chatbot (all free)
- **Visit tracking:** every website visit records its source (Meta ads, Facebook/Instagram, Google, WhatsApp, partner, direct) and its campaign. Each new account is linked to the visit that brought it.
- **Connect Meta inside the app:** More → Connect Meta. You paste one Meta access token, then pick your ad account and Pixel. Nothing goes into Netlify and no redeploy is needed.
  - The token is checked with Meta, then saved encrypted (AES-256-GCM) in a server-only table. The app only ever shows its last 4 characters.
  - Applied to live as `owner_meta_connection`; it adds one table and changes no existing data.
  - Netlify env vars still work and take priority if you ever set them.
- **Meta Pixel:** PageView, CompleteRegistration, Lead (free preview), InitiateCheckout and Purchase, with event IDs so nothing is counted twice. The website picks up the Pixel you chose in the app within about 5 minutes. An optional Conversions API token, also saved in the app, sends Purchase from the server too. The Pixel doesn't run on customers' review pages, admin, sales or partner pages.
- **Ad spend:** pulled from the Meta Marketing API every 3 hours (read only). You can also type it in by hand.
- **WhatsApp on the preview:** the onboarding phone field is now labelled "WhatsApp number". Preview owners also see a "Get your go-live offer on WhatsApp" card in their dashboard. Numbers land in Win back.
- **Chatbot "Ask Pixora":** a button on every marketing and dashboard page. Answers type out word by word with bold, numbered steps and links; follow-up chips after each answer; a "Call me back on WhatsApp" chip that switches the box to a phone keypad; Try again after a network error; New chat; a one-time "Questions about Pixora?" bubble after 14 seconds; and on phones the box stays above the keyboard. It does not use OpenRouter unless `CHAT_AI_MODEL` is set to a model ending in `:free`. It answers from a built-in list of about 28 Pixora facts (price, NFC, setup, refunds, partner program and more), and understands simple Hinglish. If a free `GEMINI_API_KEY` is set, it also answers unusual questions, using those facts only. Visitors can leave their WhatsApp number in the chat. It is limited to 40 messages an hour per visitor.
- **Database:** new tables for visits, attribution, leads, ad spend, expenses, cost settings and chats. Applied to live as `owner_app_growth` and `owner_app_stats`; only additions, no existing data changed. Nobody but the server can read them.

## 2. What I need from you (assets and accounts)
1. **Founder photo:** square, at least 800px. Put it in `web/public/media/founder.jpg` and I'll switch it on.
2. **Your LinkedIn profile URL.** The button stays hidden until I have it.
3. **Business address** (and GSTIN if you have one) for the Contact and policy pages. Cashfree asks for it.
4. **Approve the wording** of the Refund and Shipping policies (dispatch within 24–48 business hours and 3–5 day delivery, matching your existing Support FAQ; 48-hour damage window; 7-day refund request) and of the founder vision text.
5. **Google Play Console account.** Google charges $25 once; this is the only store cost. You upload the app there yourself.
6. **For phone push:**
   - a free Firebase project (its `google-services.json` file);
   - a free Expo account, then run `eas init` in `mobile/` so pushes get a project ID.

   Without these the app works, but pushes don't reach phones. The dashboard bell still works.
7. **Optional:** the images and videos from `docs/MEDIA-PROMPTS.md`.
8. **Meta:** after the deploy, open More → Connect Meta in the app and follow the steps there. You make a system-user token with `ads_read` in Meta Business settings, paste it into the app yourself, then pick your ad account and Pixel. Don't send the token to me.
9. **Your OK to add the Meta Pixel to the Privacy Policy.** It must be listed before ads run. I haven't changed the policy text.

## 3. Not done or not verified (honest list)
- **No real end-to-end test yet.** Nothing has been tried with a real account: sign-up, paste a link, save, pay with Cashfree sandbox, go live. Every screen was tested with sample data only. Please run your test shop.
- **Some inner layouts are restyled, not rebuilt.**
  - Rebuilt by hand: the client dashboard home, the Admin overview and the Sales home.
  - Restyled: the other dashboard pages and the other 33 admin and sales pages. They use the new frame, cards, phone table layout and wording, but keep their original arrangement.
  - Not checked with real data: admin and sales were checked with sample data only, not with a real admin or sales login.
- **Store needs its database tables.** Its migration depends on an older 900-line migration that doesn't match the live database, so I did not apply it.
- **iPhone app not built.** It needs a Mac or Expo cloud build and an Apple developer account ($99 a year).
- **AI review drafts still cost money if switched on.** They only run when `OPENROUTER_API_KEY` is set. Leave it empty for zero cost and the review library is used.
- **Owner app not tried with your real login or data.** It was checked with sample data in a phone-sized preview. A live-data preview, `pixora-admin-live` in `.claude/launch.json`, runs the app against the local website and the real database, but nobody has signed in to it yet. The phone app shows live data only after the deploy, because the live site doesn't have the owner API yet. Connecting Meta, Pixel events and the Conversions API are untested until you connect a real token. The chatbot's AI answers are untested until a Gemini key is set; the built-in answers pass their tests.
- **No-login preview not tried for real.** I can't see the Supabase auth switches from here, and I didn't make accounts in the live database. Turn the switch on, then make one preview on your phone with only a WhatsApp number, and tap Save your login.
- **Margins are estimates.** They come from the cost settings in the app (gateway fee 2.36%, NFC card ₹150, delivery ₹80 by default). Check them in More → Costs and expenses. Meta ad spend is split equally between the sales that came from Meta in the period.

## 4. Launch checklist
- **Supabase:**
  - Authentication → Sign In / Providers: turn on "Allow anonymous sign-ins" (no-login previews) and "Allow manual linking" (Save with Google);
  - add `https://funnel.pixoraautomations.com/dashboard/**` to the redirect URLs;
  - add allowed redirect URLs: `https://funnel.pixoraautomations.com/login`, `/onboarding`, `/reset-password` (and the same on `http://localhost:3000`), and `pixorafunnel://`;
  - turn on leaked-password protection;
  - add a free SMTP sender (for example Brevo) so reset emails aren't rate-limited.
- **Rotate secrets:** the super admin password, the Supabase DB password and the OpenRouter key (all were exposed earlier).
- **Netlify:** set `NEXT_PUBLIC_ANDROID_DOWNLOAD_URL` once the app is on Play. `EXPO_ACCESS_TOKEN` is optional.
- **Netlify, optional:**
  - `GEMINI_API_KEY` (free) for smarter chatbot answers.
  - `OWNER_SECRETS_KEY` (32+ random characters) to encrypt the saved Meta token with its own key. Without it, a key derived from the Supabase service key is used. If either key ever changes, connect Meta again.
  - The Meta env vars are no longer needed, because Meta is connected in the app.
- **Google sign-in name:** follow `docs/GOOGLE-SIGNIN-BRANDING.md` (free brand verification) so Google says "Pixora Funnel" instead of the Supabase address.
- **Meta ads:** paste the URL parameters from the app's "Connect Meta" screen into every ad.
- **Ship:** one final commit, then deploy.
