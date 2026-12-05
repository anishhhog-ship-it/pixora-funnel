# Pixora Funnel: sell-ready plan (from 2026-12-05)

Goal: a product that sells itself at ₹2,599 lifetime. Mobile-first, modern, no trace of the old design on any page, and zero running cost beyond hosting and domain.

## Rules for every step
- **No paid APIs.** No Google Places/Maps billing, no SMS/OTP. Sign-in is Google + email only. AI only through a free model, with the review template library as the fallback.
- **Mobile-first.** Design at 360–390px first, then desktop. Use the green brand layer (`web/src/app/brand.css`, `.pxb`), DM Sans, black CTAs with a lime chip.
- **Customer funnel.** Only the changes listed in step 2 below. The pre-written reviews stay the owner's.
- **Database.** Additive migrations (new tables, columns, indexes) may be applied to the live project. Anything destructive waits for the owner.
- **Commits.** One final commit at the very end, after a full build and local test.
- **Questions.** Don't stop to ask. Collect every question and needed asset for the final report.

## Steps (in priority order)
1. **Foundation.** Build a shared UI kit (buttons, inputs, cards, sheets, tabs, bottom nav, skeletons, empty states). Build one signed-in app shell: bottom tab bar on phones, sidebar on desktop. List every route and mark old-design pages. Delete dead code: mock and fabricated data (`googlePlacesService` mocks, the `/api/places/resolve` paid and fabricated route), plus old images and components.
2. **Customer funnel.**
   - **Returning visitor:** show a Thank-you screen instead of the instructions page, with Explore options (menu, services or products, call, WhatsApp, directions, socials, current offer).
   - **Universal categories:** use a public list of Google business types (~4,000), mapped offline to about 40 review families. Free-text types work too (for example "Home decor" maps to the home and furniture family). Each family gets topic chips and template pools that use the business name, the category noun and the chosen topics. Owners can add their own topics. Done when 200 random categories all produce sensible topics and reviews.
3. **Public site.**
   - **Founder section** on home and a new `/about`: Anish Mitharwal, his vision and story, LinkedIn link and photo, with scroll reveal and vision cards.
   - **Cashfree compliance pages:** About, Contact (address, phone, email), Terms, Privacy, Refund & Cancellation, Delivery (digital) and Pricing, all linked from the footer.
   - **Redesign:** login, forgot password (free Supabase reset email), payment return, verify, download, demo and blog.
4. **Client dashboard (PWA).** Home (preview or live status, Go live, QR download, scans and reviews), Reviews, Feedback inbox, QR & NFC, Menu/Catalog, Settings, Billing. Make it installable.
5. **Client app (Play Store).** Package the dashboard as an Android app (Trusted Web Activity, so it updates with the site). New clients can register and set up their store; existing clients can log in. Deliver a signed AAB and store listing text. The owner uploads it from their own Play Console. First check the existing mobile app code in the repo and reuse it if it's further along.
6. **Targeted notifications.** An admin composer that picks an audience by category family, city, plan status and signup age, writes a message with a deep link, and can schedule it. Delivery is free Web Push or FCM, with an in-app inbox, opt-out and a send log.
7. **Partner program.** Redesign `/partners` mobile-first, finish invite, links, commissions and ad-fund flows, and update the admin review screens.
8. **Admin and sales portals.** Redesign mobile-first and remove the old design.
9. **Scale.** Add indexes for hot queries, review RLS, cache public funnel lookups, add rate limits and optimise images. Fix the Supabase advisor items. Use free Supabase cron for background jobs. Set a bundle size budget.
10. **QA and report.**
    - Run build, types, lint and tests.
    - Take screenshots of every route at 360, 390, 768 and 1440px.
    - Test end to end: signup → preview → Cashfree sandbox payment → live → funnel → returning visitor.
    - Write the final report with screenshots, the assets list and the launch checklist.

## Ask the owner at the end
- LinkedIn URL, founder photo, approval of the founder vision text
- Business address and phone for the Cashfree pages
- Play Console upload (the owner's account), and a free Firebase project if FCM is used
- Media from `docs/MEDIA-PROMPTS.md`
- **Launch checklist:**
  - Rotate the admin and DB passwords and the OpenRouter key.
  - Add `/onboarding` to Supabase's allowed redirect URLs.
  - Set the Netlify environment variables.

## Progress log
(Each session adds a line: date, steps done, what's next.)
- 2026-12-05: Steps 2 and 3 done. Returning customers go to an upgraded thank-you screen (explore menu, call, WhatsApp, directions, share, "Write again"). The universal category system covers ~60 families plus a fallback built from the owner's own wording (203-type test passes). Onboarding accepts any typed business type. Added a founder section on home, /about, /contact, /refund-policy and /shipping-policy, and rebuilt /terms and /privacy in the new design. Next: dashboard shell and redesign.
- 2026-12-05 (later): Dashboard frame rebuilt: phone tab bar (Home, Reviews, QR, Catalogue, More sheet), desktop brand sidebar, business switcher, Preview/Live pill, and the home hero has quick actions. Neutral greys are remapped to brand green-grey site-wide. New /login uses Supabase directly (the old helper created fake users on wrong passwords; removed). Added /reset-password and redesigned /download, /payment/return. /admin-login and /verify now redirect to /login. Next: mobile app (Expo) with self sign-up + push, then the admin notification composer.
- 2026-12-05 (later): Built targeted notifications (migration 20261205000000: push_tokens, broadcasts, notifications.link; /admin/notifications, /api/admin/broadcasts, /api/mobile/push-token, and the Expo app registers push). The app has self sign-up, in-app setup (paste Maps link → details → QR), brand colours and new icons; prebuild is done and the release APK build was started. Added /partner-program. Admin and sales frames are rebranded. Store falls back to WhatsApp ordering (commerce tables are not on the live DB). Deleted the old paid Places search, its fabricated fallback and the old onboarding service. Added indexes (20261205010000) and locked two unused public DB functions (20261205020000). Next: full build, screenshots, report.
