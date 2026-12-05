# Publish Pixora Funnel on Google Play

Everything to fill in Play Console, in order, with ready-to-paste text. Answers below match what the app really does (checked against the code on 5 Dec 2026). If you change the app, update the Data safety answers too.

## What's ready

| Item | File or link |
|---|---|
| App bundle to upload | `builds/PixoraFunnel-1.0.0.aab` (package `com.pixora.funnel`, version 1.0.0, versionCode 1, targets Android 16 / API 36, works on Android 7.0+) |
| App icon (512 × 512) | `docs/play-store/graphics/play-icon-512.png` |
| Feature graphic (1024 × 500) | `docs/play-store/graphics/feature-graphic-1024x500.png` |
| Phone screenshots | You take these (see "Before you start", step 4) |
| Privacy policy | https://funnel.pixoraautomations.com/privacy |
| Account deletion page | https://funnel.pixoraautomations.com/delete-account |

## Before you start

1. **Deploy the website first.** The privacy policy (now with an app section) and the new `/delete-account` page must be live, because Google checks both links.
2. **Play Console account.** Sign up at play.google.com/console (one-time US$25 fee) and complete identity verification.
   - **Personal account created after 13 Nov 2023:** Google requires a closed test with **at least 12 testers, opted in for 14 days in a row**, before you can apply for production. Line up 12 people with Gmail accounts now (clients, staff, friends).
   - **Organization account:** needs a free D-U-N-S number for Pixora Automations (can take up to 30 days to get).
3. **Make a reviewer account.** Google's reviewers must be able to log in. On the website, create an email and password account with a demo business, for example "Pixora Demo Café". Don't use a real client's business. Keep the email and password for "App access" below.
4. **Take 4 to 8 phone screenshots** with the reviewer account, so no real customer data shows. Use portrait mode and capture:
   1. Home tab (page status and quick actions)
   2. Funnel tab, QR code card
   3. Funnel tab, appearance settings
   4. Store tab (NFC cards)
   5. Account tab
   6. Optional: the setup screen where you paste a Google Maps link

   Play's rules: PNG or JPEG, 9:16 portrait, each side between 320 and 3,840 px. Normal phone screenshots (1080 px wide) are fine. Send them to me if you want them framed with captions.

## Step 1 · Create the app

Play Console → **Create app**

| Field | Answer |
|---|---|
| App name | `Pixora Funnel` |
| Default language | English (India) – en-IN |
| App or game | App |
| Free or paid | Free (this can't be changed to paid later) |
| Declarations | Tick both (Developer Program Policies, US export laws) |

## Step 2 · App content

Play Console → **Policy and programs → App content**. Answer each card:

| Section | Answer |
|---|---|
| Privacy policy | `https://funnel.pixoraautomations.com/privacy` |
| App access | **All or some functionality is restricted.** Add instructions: name `Reviewer account`, username = the reviewer email, password = the reviewer password. In "Any other information", paste the text below. |
| Ads | **No**, my app does not contain ads |
| Content rating | Fill in the questionnaire (see below) |
| Target audience | Age group **18 and over** only. "Could your store listing appeal to children?" **No** |
| News app | **No** |
| Data safety | See the full answers below |
| Government apps | **No** |
| Financial features | **My app doesn't provide any financial features** |
| Health apps | **My app doesn't have health features** (if asked) |
| Advertising ID | **No**. The app has no `AD_ID` permission. |

**App access, "Any other information":**

```
Log in with the email and password above. The account has a demo business with a review page, so every tab has content. You can also create a new account from the sign-in screen: it needs only an email and a password, with no payment and no OTP. The Store tab sends order requests for physical NFC cards; no payment is taken in the app.
```

**Content rating questionnaire:** email `support@pixoraautomations.com`, category **All other app types**. Answer **No** to every question: violence, fear, sexuality, gambling, bad language, drugs, crude humour, users interacting or sharing content with each other, sharing physical location, buying digital goods, web browser or search engine. You should get **Everyone / 3+**.

### Data safety

**Data collection and security:**

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | **Yes** |
| Is all of the user data collected by your app encrypted in transit? | **Yes** (HTTPS only) |
| Which methods of account creation does your app support? | **Username and password** |
| Delete account URL | `https://funnel.pixoraautomations.com/delete-account` |
| Can users request that some or all of their data be deleted without deleting their account? | **Yes** |

**Data types.** Tick these, and leave every other type unticked. For every row below, set Shared = **No**, Processed ephemerally = **No**, and Collected = **Yes**.

| Category → type | Required or optional | Purposes | What it is |
|---|---|---|---|
| Personal info → Name | Optional | App functionality | Name for NFC card deliveries |
| Personal info → Email address | Required | App functionality, Account management, Developer communications | Login email, business email, delivery email |
| Personal info → User IDs | Required | App functionality, Account management | Account ID |
| Personal info → Address | Optional | App functionality | Business address, NFC delivery address |
| Personal info → Phone number | Optional | App functionality, Account management | WhatsApp or business phone, delivery phone |
| Financial info → Purchase history | Optional | App functionality | NFC card order requests |
| App activity → Other user-generated content | Required | App functionality | Business details, review page name, tagline, colour, logo link |
| Device or other IDs | Optional | App functionality, Developer communications | Push notification token (only if notifications are allowed) |

**Not collected:** location, contacts, photos, videos, audio, files, calendar, messages, health, web browsing, installed apps, crash logs, diagnostics. The app has no analytics or crash-reporting tools.

"Shared" is **No** for all of them, because Google doesn't count service providers that work for you (Supabase, Netlify, Expo push) as sharing.

## Step 3 · Store listing

Play Console → **Grow users → Store presence → Main store listing**

| Field | Paste |
|---|---|
| App name (30 max) | `Pixora Funnel` |
| Short description (80 max) | `Check your Google review page, share your QR code and order NFC review cards.` |
| Full description (4,000 max) | The text below |
| App icon | `play-icon-512.png` |
| Feature graphic | `feature-graphic-1024x500.png` |
| Phone screenshots | Your 4 to 8 screenshots |

**Full description:**

```
Pixora Funnel is the free companion app for businesses that use a Pixora Funnel review page. Your customers scan your QR code or tap your NFC card, rate their visit and can leave a Google review in a few taps. This app puts your page in your pocket.

What you can do
• See whether your review page is live and what happened on it recently.
• Show, copy or share your QR code and review link anywhere.
• Change how your page looks: business name, logo, colour and tagline.
• Order tap-to-review NFC cards and counter stands, delivered to you.
• Keep your business details and contact information up to date.
• Get notifications with tips and offers for your kind of business.

Made for local businesses
Cafés, restaurants, salons, clinics, gyms, shops and service businesses.

Getting started
Create a free preview in the app or at funnel.pixoraautomations.com: paste your Google Maps link, and your review page and QR code are ready in about a minute. Already a customer? Log in with the same account you use on the website.

Your data
No ads. The app doesn't use your location, contacts, camera or photos. Privacy policy: https://funnel.pixoraautomations.com/privacy

Pixora Funnel is made by Pixora Automations in Jaipur, India. Questions? Email support@pixoraautomations.com or WhatsApp +91 92573 78047.
```

**Store settings** (Store presence → Store settings):

| Field | Answer |
|---|---|
| App category | **Business** |
| Tags | Pick up to 5 that Google offers, closest to "Business", "Marketing", "Customer service" |
| Email | `support@pixoraautomations.com` |
| Phone | `+91 92573 78047` |
| Website | `https://funnel.pixoraautomations.com` |

## Step 4 · App signing and the closed test

Play Console → **Test and release → Testing → Closed testing → Create track**

1. **Countries:** India.
2. **Testers:** create an email list with your 12+ testers' Gmail addresses. Copy the **opt-in link** and send it to them.
3. **Create a release.** Play asks how to sign the app. **Choose your own key** ("Use a different key", then "Export and upload a key from Java keystore"). That way the Play version and the website download share one signature, and either can update the other.
   1. Download `pepk.jar` from that dialog. Put it in `mobile\credentials\`, along with the encryption key file if the dialog gives you one.
   2. Open PowerShell in `mobile\credentials\` and run the exact command the dialog shows, starting with Android Studio's Java:
      `& "C:\Program Files\Android\Android Studio\jbr\bin\java.exe" -jar pepk.jar ...`
      Use these values: keystore `pixora-funnel-release.jks`, alias `pixora-funnel`.
   3. When it asks for a password (twice), paste the `storePassword` value from `keystore.properties`.
   4. Upload the `.zip` file it creates. Leave the upload key the same, which is this key.

   *Simpler alternative:* "Let Google create and manage my app signing key". It's fine too, but the Play version and the website APK then have different signatures. Anyone who installed from the website would have to uninstall before installing from Play. If you choose this, switch the download page to the Play Store link as soon as the app is live.
4. **Upload** `builds/PixoraFunnel-1.0.0.aab`.
5. **Release name:** `1.0.0 (1)`. **Release notes:**
   ```
   <en-IN>
   First release: check your review page, share your QR code, change your page's look and order NFC cards from your phone.
   </en-IN>
   ```
6. **Review release → Start rollout to closed testing.** The first review usually takes a few days.
7. Each tester opens the opt-in link, taps **Become a tester**, installs the app from Play, and keeps it installed. Ask them to open it a few times over the 14 days and send you feedback on WhatsApp. Google checks that testers really used it.

## Step 5 · Apply for production (after 14 days with 12+ testers)

Dashboard → **Apply for production**. Answer from what really happened. Google rejects vague or copied answers. Starting points:

| Question | Starting point (replace the brackets) |
|---|---|
| How did you recruit testers? | "Owners and staff of businesses that already use Pixora Funnel, plus our team, invited by email." |
| Intended audience | "Owners of local businesses in India, such as cafés, restaurants, salons, clinics and shops, who use Pixora Funnel review pages." |
| How does your app provide value? | "It lets owners manage their Pixora review page from their phone: page status and activity, sharing their QR code and review link, changing the page's look, ordering NFC review cards and keeping business details up to date." |
| Engagement and feedback | "[How many testers used it, which features, what they told you]" |
| Changes made after testing | "[What you fixed or improved]" |
| Expected installs in year one | Your honest estimate |

## Step 6 · Go live

1. **Production → Countries:** India (add more later).
2. **Create release → Add from library:** pick the same 1.0.0 (1) bundle from the closed test. Use the same release notes.
3. **Review → Start rollout to production.** Review takes about 1 to 7 days.

## After it's live

- **Netlify:** add `NEXT_PUBLIC_ANDROID_PLAY_URL` = `https://play.google.com/store/apps/details?id=com.pixora.funnel` and redeploy. The download page then shows a "Get it on Google Play" badge next to the APK download.
- **Updates:** follow `docs/ANDROID-SIGNING.md` (raise `versionCode`), build with `./gradlew bundleRelease`, and upload the new `.aab` to Production → Create release.
- **Developer verification:** Google is rolling out developer verification for apps installed outside Play, with a worldwide rollout planned for 2027. Complete it in Play Console when asked, so the website APK keeps installing.
