# Pixora Funnel — Agency Partner Program: Architecture and Migration Plan

Date: 2026-11-30 · Status: **proposal for approval, no code written yet**

This is based on the actual repository as of today. Nothing below exists yet. There are no partner, referral, UTM, pixel or commission tables or routes. All migrations are additive and nothing is deleted.

**Design rule for every new screen:** mobile first (≈390px). Partners and customers mostly arrive and work on phones.

---

## 1. What we reuse vs. what is new

| Concept | Decision | Why |
|---|---|---|
| Paid order and payment | **Reuse `sales_orders`**: add `partner_id`, `attribution_id`, `is_test`, refund fields | It is already the single order record. Cashfree verifies payment and `activate_paid_sales_order()` unlocks once, without duplicates. |
| Webhook dedupe | **Reuse `webhook_events`** | It already deduplicates Cashfree webhooks. |
| Audit | **Reuse `admin_audit_logs`** for admin financial actions | One audit trail for admins. |
| Plans and prices | **Reuse `commercial_plans`** | It already sets the price on the server. |
| Business analytics (`analytics_events`) | **Not reused** for acquisition | It requires `business_id`, but acquisition events happen before a business exists. It also stays per-tenant funnel analytics. |
| Agencies, attribution, ledgers, spend, payouts | **New tables** (below) | No existing concept covers them. `sales_staff` is internal employees, not external organisations with money ledgers. |

---

## 2. Trial model change (section 10 of your spec)

Today a signup gets a **live 24-hour trial** (`businesses.plan_status='trial'`, `trial_expires_at`), which then locks.

**New model:**
- New signups get `plan_status = 'draft'`. The public `/f/{slug}` shows nothing live. Visitors see a neutral "not published yet" page, never pricing.
- The owner previews at **`/preview/{slug}`** (login required). It uses the real production funnel components with an "Unpublished preview" watermark. The QR preview is watermarked and not downloadable.
- The production QR (`qr_codes.status='inactive'` until paid), live publishing and the full dashboard unlock only through verified payment. That is the existing Cashfree flow plus `activate_paid_sales_order()`.
- **Existing live trials are left as they are** (no data rewrite) and expire normally.
- Sales-made 24-hour demos (`sales_demos.expires_at`) continue unchanged and stay separate.
- A plan comparison and pricing screen comes before checkout.

**Knock-on changes to work already done:**
- The Phase 2a trigger currently forces browser-created businesses to `trial` with a 24-hour expiry. It changes to `draft` with no expiry.
- The approved designs ("Start 1-day free trial", "Trial ended — unlock") need a copy change to "Create your free preview" and "Publish your page". I'll redraw those boards mobile-first.

---

## 3. New tables (additive migration plan)

All money is stored in **paise (BIGINT)**. All ledger tables are **append-only**: a trigger blocks `UPDATE` of amounts and blocks `DELETE`, and corrections are new reversal or adjustment rows. RLS lets partner members **read** only their own partner's rows. **All writes go through server routes** using the service role plus `requirePartnerSession` / `verifyAdminAccess`.

### Migration A — partner identity
- **`partners`**: `id`, `code` (e.g. `PX001`, unique, immutable), `legal_name`, `display_name`, `contact_email`, `contact_phone`, `gstin`, `pan_last4` (full KYC docs kept in a private storage bucket), `verification_status` (pending/verified/rejected), `meta_business_id`, `meta_ad_account_id`, `status` (applied/approved/active/paused/suspended/terminated), `funding_status` (active/on_hold/paused), `max_outstanding_fund_paise`, `max_allowed_cpa_paise`, `campaign_ceiling_paise`, `compliance_notes`, timestamps.
- **`partner_members`**: `partner_id`, `auth_user_id` (unique per partner), `role` (owner/member), `status`. These are invited logins, linked by `auth_user_id`, the same pattern as `staffIdentity.ts`.
- **`partner_program_settings`** (single row, admin-editable with audit): `initial_fund_paise` = 100000, `tranche_paise` = 100000, `attribution_window_days` = 30, `purchase_window_days` (TBD, see Q3), `commission_tiers` jsonb `[{from:1,to:20,bps:1000},{from:21,to:50,bps:1200},{from:51,bps:1500}]`, `commission_hold_days` (TBD, see Q4).

### Migration B — tracking and attribution
- **`partner_campaigns`**: `partner_id`, `name`, `utm_campaign`, `meta_campaign_id`, `meta_adset_id`, `meta_ad_id`, `status`, `approved_ceiling_paise`.
- **`partner_links`**: `partner_id`, `campaign_id?`, `utm_*` defaults, `status` (active/disabled).
- **`referral_touches`** (append-only): `partner_id`, `link_id?`, `campaign_id?`, `utm_source/medium/campaign/content/term`, `meta_campaign_id/adset_id/ad_id`, `fbclid`, `landing_path`, `visitor_id`, `ip_hash`, `ua_hash`, `created_at`.
- **`customer_attributions`** (one row per customer account, immutable): `auth_user_id` **UNIQUE**, `partner_id`, `touch_id`, `rule`, `attributed_at`, `status` (eligible/ineligible/under_review), `ineligible_reason`.
- **`sales_orders` additions**: `partner_id`, `attribution_id`, `is_test`, `refund_status`, `refunded_paise`, `chargeback_status`. A trigger makes `partner_id`/`attribution_id` **write-once**. One column means **one partner per order** by construction.

### Migration C — first-party events
- **`acquisition_events`** (append-only): `event_id` **UNIQUE** (also reused as the Meta dedupe `event_id`), `event_type` (one of your 12 events), `occurred_at`, `visitor_id`, `auth_user_id`, `partner_id`, `touch_id`, `campaign_id`, `business_id`, `order_id`, `properties` jsonb.

### Migration D — commission ledger
- **`partner_commission_entries`** (append-only amounts): `partner_id`, `order_id`, `entry_type` (accrual/reversal/adjustment), `base_paise` (eligible net revenue), `rate_bps`, `tier`, `period_month`, `month_sequence`, `amount_paise` (signed), `status` (pending/on_hold/approved/paid/reversed/disputed), `reason`, `created_by`, `payout_id`.
  - **UNIQUE (`order_id`) WHERE `entry_type='accrual'`**: a retried webhook can never create a second commission.
  - Status changes go only through an admin route, with a mandatory reason and audit.
- **`partner_payouts`**: `partner_id`, `amount_paise`, `method`, `reference`, `status` (draft/approved/paid/failed/cancelled), `paid_at`, `approved_by`, `reason`. Commission entries attach to a payout. **Ad funds can never be attached to a payout** (separate tables, no shared balance).

### Migration E — ad fund wallet (completely separate from commission)
- **`partner_fund_requests`**: `partner_id`, `kind` (initial/tranche/adjustment), `requested_paise`, `approved_paise`, `status` (requested/eligible/approved/partially_approved/rejected/disbursed/cancelled), `eligibility_snapshot` jsonb (verified sales, approved spend, CPA, refunds and outstanding at decision time), `decided_by`, `decision_reason`.
- **`partner_fund_entries`** (append-only ledger): `entry_type` (disbursement/approved_spend/rejected_spend/unused_returned/adjustment/hold/release), `amount_paise` signed, `request_id?`, `spend_report_id?`, `reason`, `created_by`. Balance = disbursed − approved spend − returned (± adjustments).
- **`partner_spend_reports`**: `partner_id`, `campaign_id`, `period_start/end`, `reported_spend_paise`, `approved_spend_paise`, `status` (submitted/approved/rejected/needs_info), evidence files in a **private** `partner-evidence` storage bucket (signed URLs only), `reviewed_by`, `review_reason`.

---

## 4. How attribution works (server-side only)

1. **Click.** `funnel.pixoraautomations.com/?partner=PX001&utm_...` hits **`proxy.ts`** (Next 16's renamed middleware). It checks the partner code is active and writes a `referral_touches` row through a server route. It sets an **HttpOnly, signed first-party cookie** `px_ref` (touch id + HMAC, 30 days) and a `px_vid` visitor id. The browser never sends a partner id that we trust.
2. **Signup.** On `signup_completed` the server reads `px_ref`, verifies the signature, and applies the rules below. It then writes the single immutable `customer_attributions` row.
3. **Business, draft, checkout.** These carry the customer's attribution. `create-order` stamps `sales_orders.partner_id/attribution_id` from the **database**, never from the request.
4. **Payment verified.** Inside the existing `reconcileCashfreeOrder()`, after `activate_paid_sales_order()`, a new idempotent SQL function `record_partner_sale(order_id)` does the following:
   - checks the order is eligible: paid, not test, not refunded, not duplicate, attribution eligible
   - calculates the month tier and inserts the accrual (the unique index makes retries no-ops)
   - recalculates spend and CPA
   - marks the next tranche **eligible for admin approval**; it never auto-disburses.

**Rules (proposed defaults):**

| Situation | Rule |
|---|---|
| Direct traffic | No partner. |
| Existing customer (account created before the click, or already has a paid order) | Not attributed. It is not a new acquisition. |
| Several partners clicked before signup | **Last eligible click** within 30 days wins. |
| Different campaign or partner after signup | Logged as a touch for analytics. Attribution does **not** change (immutable). |
| Click older than the window at signup | Not attributed. |
| Cross-device purchase after signup | Counts. Attribution belongs to the account, not the device. |
| Duplicate account (same phone, email or Google listing as an existing customer) | Order goes to `under_review`, with no automatic commission. Admin decides. |
| Partner's own team buying through their link | Not eligible (self-referral). |
| Test or sandbox payments | `is_test=true` and never commissionable. |

The admin "why attributed?" view shows the chain: touch (time, UTM, ad ids) → attribution row and rule → order → commission entry.

---

## 5. Events

Written **only by the server**. Client-originated events (`signup_started`, `funnel_preview_opened`, `checkout_started`) go through one endpoint that accepts only those three names and adds partner and visitor from cookies. `payment_verified`, `customer_activated`, `refund_created` and `chargeback_received` come from the payment code and webhooks. Rows are immutable.

---

## 6. Meta Pixel and Conversions API (later phase, modular)

- Pixora owns one dataset. The Pixel ID and CAPI token live in **server env**, never per-agency globals or the browser.
- **Purchase** goes server-side from `reconcileCashfreeOrder()` with `event_id = purchase_{order_id}`. The browser Pixel fires on `/payment/return` with the same id, so Meta counts it once. `custom_data` includes `partner_code` and `campaign_id`.
- **Consent:** the Pixel loads only after cookie consent (India's DPDP Act). Hashed email and phone are sent only where consent allows.
- Agencies get dataset access through Meta Business sharing (done manually in Business Manager, with a documented checklist). No agency tokens are stored in phase 1.
- The app works fully without Meta configured. Manual spend reports are the source for CPA. **Meta-reported purchases never create commission.**

---

## 7. Screens (all mobile-first)

- **`/partners`** (partner login, own data only):
  - Overview
  - Campaigns
  - Tracking links (copy and share, build a campaign URL)
  - Funnel activity
  - Ad fund wallet (request funds, upload spend evidence)
  - Commission wallet
  - Payout history
  - Creative library
- **Admin → Agencies:**
  - list and filters (agency, campaign, date, order, payment, funding and commission status)
  - agency detail
  - order attribution inspector
  - fund request approve/reject/partial
  - spend report review
  - commission approve/hold/reverse
  - payouts
  - program settings
  - Every money action needs a reason and is audited.
- **Customer:** "Create your free preview" signup, `/preview/{slug}`, the plan comparison screen, then checkout.

---

## 8. Security

- Partner sessions are resolved server-side from `partner_members.auth_user_id`, the same pattern as the Phase 2a staff fix. Every partner route filters by the session's `partner_id`. No route accepts a partner id from the client.
- Partners have **no write path** to sales, rates, eligibility, approved spend, payout status or attribution rules. They can only submit fund requests and spend reports, and upload evidence.
- RLS on every new table: partner members SELECT their own partner's rows. No anon access. No authenticated INSERT/UPDATE/DELETE; writes go through the service role only.
- Ledger triggers block DELETE and amount edits. A changing customer's email or phone is masked in partner views (partners see business name, city and order status, not contact details).

---

## 9. Implementation phases (each one reviewable on its own)

| # | Phase | Depends on |
|---|---|---|
| 0 | **Prerequisites:** apply the two pending migrations, Cashfree sandbox test pass, then the trial→draft preview change | Your migration approval and Cashfree keys |
| 1 | Partner identity and login (Migration A, `/partners` shell, admin create and invite) | 0 |
| 2 | Admin Agency Management (list, detail, settings) | 1 |
| 3 | Tracking links and attribution (Migration B, `proxy.ts`, signup hook) | 1 |
| 4 | Order ↔ partner association in `create-order` and `reconcile` | 3 |
| 5 | Commission ledger, tiers, reversals (Migration D) | 4 |
| 6 | Ad fund wallet (Migration E) | 1 |
| 7 | Spend reports, evidence and reconciliation | 6 |
| 8 | Next-tranche eligibility and approval | 5, 7 |
| 9 | Partner dashboard (all modules) | 5–8 |
| 10 | Admin campaign and sales monitoring | 9 |
| 11 | Meta Pixel + CAPI (with consent) | 4 |
| 12 | Meta Marketing API reporting (only if justified) | 11 |
| 13 | End-to-end tests, security review, rollout | all |

---

## 10. Final business rules (decided 2026-11-30)

These are the initial values. All of them are admin-configurable through **versioned settings**: each change is a new row with an `effective_from` date, a reason and the author, and is audited. Every commission entry stores the settings version and a full calculation snapshot, so later rule changes never alter history. **All calculations live in one module: `web/src/services/partnerProgram/rules.ts`.**

| Rule | Value |
|---|---|
| Commissionable revenue | Product revenue − GST actually charged − discounts − refunds − NFC component. If no GST was charged, the software revenue actually collected. |
| Price components (admin-configurable on `commercial_plans`) | Funnel-only: ₹2,599 software. Funnel + NFC: ₹2,599 software + ₹400 NFC/fulfilment = ₹2,999. Only the software part is commissionable. |
| Tiers | Per sale, never retroactive. Sales 1–20: 10%. 21–50: 12%. 51+: 15%. |
| Tier period and month | Calendar month (IST), assigned by **payment capture date**. |
| Which sales count toward tiers | Only paid sales still eligible after the hold. Refunds during validation don't count. A tier is finalised when the commission is approved. |
| Click window | Last eligible partner click within **30 days** before registration. The attribution then locks to the account. |
| First-purchase window | **30 days** after registration, unless an admin approves a documented exception. |
| Commission hold | **14 days** after verified payment, or the customer refund period if that's longer. |
| Post-approval refund or chargeback | A separate reversal or adjustment ledger entry. No edits. |
| Ad fund | ₹1,000 **advance** per approved agency. The next ₹1,000 tranche becomes *eligible for review* after the first verified attributed sale. Admin approves, partially approves or rejects. Unused balance is returned or rolled over with admin approval. Maximum outstanding balance and CPA ceiling are configurable. |
| Payout | NEFT/IMPS to the verified bank account, with a monthly statement, targeting the **15th of the following month** after hold and reconciliation. |
| Tax | No rate is hardcoded. Each payout records gross commission, GST on commission (if the agency is GST-registered and has submitted a valid invoice), TDS withheld (admin-configured provision, rate and threshold, confirmed by your CA), net bank payout, reference, and TDS certificate status. TDS is withheld from the agency's gross amount. It is not an expense and not extra commission. |

## 11. Original questions (now answered)

1. **Commission base:** is "eligible net product revenue" the amount **excluding GST**? For the ₹2,999 NFC plan, should the card's cost be **excluded**?
2. **Tier calculation:** I assume **per-sale bands**: sales 1–20 at 10%, sale 21 onward at 12%, with no recalculation of earlier sales. Or should the whole month's sales get the higher rate once a threshold is crossed?
3. **Purchase window:** after an attributed signup, how long can the customer take to pay and still count? (Suggest 30 days.)
4. **Hold period:** how many days does a commission stay "pending" before it can be approved? (Suggest 7 days, to cover refunds.)
5. **Ad fund mode:** do you send the ₹1,000 as an **advance** before spend, or **reimburse** after receipts? (Both are supported. Which is the default?)
6. **Payouts:** for the first release, manual bank transfer recorded by an admin (Cashfree Payouts later)? Commission to Indian agencies likely needs **TDS deduction**. Please confirm the treatment with your CA so the ledger records it correctly.
7. **Trial switch timing:** move new signups to draft preview immediately, or after Cashfree is tested?
