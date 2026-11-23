# Lodale Operating Specification

**Version:** Draft 4 · 21 Nov 2026
**Status:** Single source of truth. It replaces every earlier page specification.
**Purpose:** Describe how every page looks, what is on it, why it is there, what every button does, what the other roles see when it is used, and how the sidebar indicators behave.

---

## 0. How to read this document

**IDs:** `G` = global rule, `F` = end-to-end flow, `T` = tenant page, `L` = landlord page, `M` = manager page, `A` = admin page.

**Every page entry has the same parts:**

| Part | Meaning |
|---|---|
| **Why** | The reason the page exists and why its content is there |
| **Looks like** | The layout, top to bottom |
| **Contains** | Every element on the page |
| **Actions** | Every button: what it does, and what the other roles see or receive |
| **Indicator** | What lights the sidebar item and what clears it |
| **Empty state** | What shows when there is no data |

**Roles:** Tenant, Landlord, Manager (works for a landlord), Admin (Lodale staff).

---


## Contents

0. How to read this document
1. The product
2. Global rules (G1 to G8)
3. Attention indicators (the sidebar signal)
4. End-to-end flows (F1 to F10)
5. Tenant pages (T1 to T9)
6. Landlord pages (L0 to L12)
7. Manager pages (M0 to M10)
8. Admin pages (A1 to A8, plus My Profile)
9. Shared and public pages
10. Status dictionaries
11. Who can do what
12. Not in the product
13. Decisions still open

---

## 1. The product

Lodale is a rental platform for Nigeria. Landlords with 1 to 10 units list properties, choose tenants, sign leases and collect rent. Tenants search, apply, sign, pay rent and report problems. Managers run properties on a landlord's behalf. Admins keep the platform safe.

Lodale's difference is trust: every user is ID-verified through the NIN, and ratings come only from completed, tracked tenancies.

Lodale earns **3% of every rent payment** made through the platform. All rent and tenancy fees are paid through Lodale.

---

## 2. Global rules

### G1. Live only
- There is no demo data, no demo accounts, no mock mode. Every screen shows real data from the backend and database.
- A new system starts empty. Every page must work and show a clear empty state with zero data.
- External services run behind adapters. Until credentials are added, these adapters use a sandbox: NIN lookup (test NINs), email, SMS and WhatsApp (written to a development outbox). Paystack runs in test mode.

### G2. The shell (same on every page, every role)

| Element | Content | Why |
|---|---|---|
| **Sidebar** (dark green, left) | Logo, menu items for the role, Sign Out at the bottom (always visible). Collapsible on desktop, a drawer on mobile. Active item has a pill. | Fast, predictable navigation |
| **Top bar** | Left: hamburger on mobile; for managers the "Managing for [landlord]" switcher. Right: date, **Take a Tour** (tenant, landlord, manager only), one contextual primary button, notification bell, messages icon, avatar menu | Everything the user needs on every page, nothing more |
| **Avatar menu** | Profile (admin: My Profile), Notifications, Settings, Light/Dark, Restart tours (not admin), Sign out | Keeps the sidebar short |
| **Page header** | One h1 (serif), one line of description, page actions on the right | One title per page; the top bar never repeats it |

**Contextual primary button (top bar):** Landlord Home and Properties: Add New Property. Receipts: Generate Invoice. Tenants: Invite Tenant. Tenant: Search Homes. Pages that have their own header action show no duplicate in the top bar. Admin has none. Pages register their action via `PageActions` so repeated clicks on the same page always trigger the modal/action.

**Mobile shell (< 768 px):**
- **Tenant bottom bar:** Fixed 5-tab bar with full labels **Home**, **Search**, **Applications**, **Receipts**, and **More** (44 px minimum touch targets, iOS safe-area bottom padding, active tab highlighted, main content padded below). Each tab shows its attention count pill and pulsing ring (respecting `prefers-reduced-motion`). **More** shows the sum of unread items for **Documents**, **Maintenance**, **Chat**, **Settings**, and **Profile**, and opens a bottom sheet listing those five destinations with their own indicators.
- **Landlord & Manager mobile drawer:** Keep the sidebar drawer triggered from the mobile hamburger button with the same attention indicator rules.
- **Mobile top bar (< 640 px):** Omit the hamburger for tenants (covered by the bottom bar + More sheet + avatar menu), show the contextual page action as an icon-only button, notification bell, and avatar menu (which includes **Take a Tour** on mobile).

### G3. Page patterns (used everywhere, so every page feels the same)
- **List page:** header, then segmented status chips with counts (only where statuses matter), then **one filter row** (search plus at most three controls, never wrapping; extra filters sit in a "More" popover; mobile: search plus one Filters button opening a bottom sheet), then a table (at most 6 columns). Clicking a row opens the detail drawer.
- **Applications and Maintenance are lists only.** No cards, boards or grids. Properties and listing search use photo cards because photos drive the decision (Properties also has a list toggle).
- **Detail drawer:** opens on the right (bottom sheet on mobile). Tabs inside. Actions sit in a sticky footer.
- **Forms:** more than five fields become a stepper. Drafts autosave. Inline validation. Buttons show loading and are disabled while saving. Success shows a toast.
- **Empty state:** an icon, one sentence, one button.
- **Loading:** skeleton shapes, never a blank page.
- **Errors:** plain language with a retry. Raw system errors are never shown.
- **Tables on mobile:** become stacked rows with the two most important fields and an actions menu.

### G4. Look and wording
- Font: Inter everywhere. The serif (Inria Serif) is only for the page h1 and the greeting.
- Colour has meaning only: green = paid or good, amber = due or pending, red = overdue or error, blue = information.
- Dates: `21 Nov 2026`. Money: `₦1,250,000`. Singular and plural are correct ("1 unit", "2 units"). Names in Title Case.
- Dark mode and mobile (360 px and up) work on every page.

### G5. Money and fees
- Money is stored in kobo (integers). Never floats.
- **Lodale fee = 3% of rent lines**, rounded half up per kobo. The percentage and the fee-bearing line types are admin settings. Default: only rent carries the fee; service charge and caution deposit are paid through Lodale at 0%.
- **The tenant pays the invoice amount. The fee is taken from the landlord's side.** Example: rent ₦1,000,000, fee ₦30,000, landlord receives ₦970,000.
- **The tenant never sees the fee.** The landlord sees gross, fee and net. Admin sees the fee income.
- **All payments go through Lodale (Paystack).** There is no cash or offline payment recording, no "record payment" button, no autopay. Online payments are for whole invoices.
- Receipts are numbered in sequence per landlord, carry a QR code and a verification code, and can be downloaded as PDF.
- A landlord without a verified payout account cannot issue invoices or approve applications (production). They see a prompt on Home.

### G6. Identity
- **NIN first:** every public user (tenant, landlord, manager) types their NIN at the start of sign-up. Lodale fetches only the full name. The name is then locked.
- **Admins do not use the NIN flow and never appear in public sign-up.** Admin accounts are created by Lodale staff: the first admin with the server command `npm run admin:create`, later admins by an invitation from a senior admin (A8 > Admin roles). An admin sets a password and two-factor sign-in, and signs in only at `/login/admin`. The public login page does not accept admin accounts, and the admin login page does not accept anyone else.
- Lodale keeps the verified name, the date, the last four digits and a protected hash. Never the full NIN in clear text.
- Users are Verified from day one. There is no admin review of NIN lookups. If the name is wrong, the user fixes the record with NIMC.
- A user with no NIN (for example a foreign resident) uploads an alternative document (passport or residence permit). Only these documents are reviewed by an admin. Until approved, the user is Pending and cannot list, apply or pay.
- Each user confirms they are 18 or older and consents to the use of their NIN.

### G7. Take a Tour
- Only for tenant, landlord and manager. Never for admin.
- Each main page has its own short tour (steps pointing at real, currently visible elements using exact menu/button labels; steps whose target is hidden at the current viewport are skipped). The top-bar button (or avatar menu on mobile) starts the tour for the page the user is on. The first visit to a page offers it once. "Restart tours" is in the avatar menu.
- On mobile (< 768 px) the tour uses a bottom sheet (max 40% viewport height) positioned above the tenant bottom bar and safe area, with step count and dots, 44 px Back/Next/Close buttons, a clear highlight ring around the scrolled-into-view target, body scroll lock, focus trapped/restored, and Esc / swipe-down dismissal. Steps pointing inside the mobile drawer or More sheet open it first and close it afterwards.

### G8. Privacy rules
- A landlord sees only their own data. A manager sees only the properties assigned to them, for the landlord they are acting for. A manager never sees which other landlords they work for while inside one landlord's context.
- **Conversations between a manager and a tenant are private.** The landlord cannot read them. A tenant can choose "Add landlord to this chat".
- A landlord's score and reviews are public to tenants. A tenant's score and reviews are visible to a landlord only after that tenant applies to that landlord.
- Admins see the last four digits of a NIN, never the full number. Admins never edit a user's review or message text.

---

## 3. Attention indicators (the sidebar signal)

**Purpose:** a user should always know which page needs them, without opening every page.

### Two kinds of item
| Kind | Meaning | Example |
|---|---|---|
| **Action** | Something waits for this person to do | A new application to review |
| **Update** | Something happened; no action required | A payment was received |

### What the sidebar shows
- A **count pill** with the number of open items for that page.
- A **pulsing ring** beside the icon while any item is **unseen**. The pulse also shows when the sidebar is collapsed and on the mobile menu button. Urgent items pulse red.
- A parent group (Finance) shows the sum of its children and pulses if any child does.

### When it goes away
1. **Click or open:** opening the page stops the pulse. Opening an item (its drawer or detail) marks it seen.
2. **Update items** leave the count as soon as they are opened.
3. **Action items stay in the count (without pulsing) until the action is done.** When the user completes the action (decides the application, pays the invoice, signs the lease, answers the request) the count drops by one automatically and the related notification is marked resolved.
4. **If someone else completes the action** (for example the landlord decides what a manager recommended) the item leaves the other person's count at once.
5. The bell, the sidebar, the mobile menu and the browser tab title (for example `(3) Lodale`) all use the same numbers.
6. Clicking a notification opens the exact item. If the item no longer exists, it says "This item is no longer available" and marks the notification read.
7. A new notification shows a small toast, rings the bell once and pulses the sidebar item. Sound is off by default and can be turned on in Settings > Notifications.

### Indicator map

| Role | Sidebar item | Lights up for (kind) | Clears when |
|---|---|---|---|
| **Landlord / Manager** | Applications | New application (Action); information provided by tenant (Action); offer accepted or declined (Update); manager recommendation (Action, landlord only) | Application opened and decided or moved; recommendation decided |
| | Maintenance | New or urgent request (Action); tenant comment (Update); cost needs approval (Action, landlord only); tenant confirmed or reopened (Update) | Request acknowledged or handled; comment opened; approval decided |
| | Tenants | Overdue rent (Action) | Tenant pays the invoice (automatic) |
| | Finance > Receipts | Payment received (Update); payment failed or disputed (Action) | Opened; dispute resolved |
| | Documents | Lease needs your signature or a change was requested (Action); lease fully signed (Update) | Lease signed or revised; opened |
| | Managers (landlord) | Approval request (Action); manager accepted or declined (Update) | Request decided; opened |
| | Properties | Listing approved, rejected, changes requested or taken down (Update) | Opened |
| | Chat | Unread messages (Update) | Thread opened |
| **Tenant** | Applications | Info requested (Action); guarantor needed (Action); offer received (Action); offer expiring (Action); under review or decision (Update) | Answered, accepted, declined or opened |
| | Documents | Lease ready to review or sign (Action); revised lease (Action); fully signed (Update) | Signed or opened |
| | Receipts | Invoice due or overdue (Action); payment confirmed or failed (Update) | Invoice paid (automatic); opened |
| | Maintenance | Request updated (Update); please confirm the fix (Action) | Opened; confirmed or reopened |
| | Search | Saved search match; saved home price changed or unavailable (Update) | Opened |
| | Chat | Unread messages (Update) | Thread opened |
| **Admin** | Users | ID document to review (Action) | Approved or rejected |
| | Listings | Flagged listing (Action) | Approved, rejected or changes requested |
| | Reviews | Flagged review (Action) | Kept, hidden or escalated |
| | Support | New ticket (Action, urgent pulses red); user reply (Action) | Replied or resolved |
| | Payments | Dispute, refund awaiting second admin, payment needing review (Action) | Resolved |
| | Settings | Setting change awaiting a second admin (Action) | Approved or rejected |

**Channels:** every notification is created in the app. Email, SMS and WhatsApp follow each user's preferences. Chat messages are batched into a digest. Security and payment notifications cannot be switched off in the app. Quiet hours (21:00 to 07:00) hold non-urgent SMS and WhatsApp. The actor is never notified of their own action.

---

## 4. End-to-end flows

Each flow lists who does what, where, what changes, and what the other people receive. These flows are the reason the pages are connected the way they are.

### F1. Sign-up and first sign-in

*This flow is for public users (tenant, landlord, manager). Admin accounts are created differently; see G6.*

| # | Who and where | Action | Result | Notifies / indicator |
|---|---|---|---|---|
| 1 | New user, Sign-up | Chooses Landlord or Tenant (invited managers and tenants skip this; the invitation fixes the role) | Role set | |
| 2 | Same, NIN screen | Types the 11-digit NIN, ticks consent and "I am 18 or older" | Name lookup starts | |
| 3 | Same, "Is this you?" | Confirms the name, or taps "This is not me" | Name locked. "Not me" shows how to correct it with NIMC and a support link | |
| 4 | Same, Contact | Email, phone (code sent to confirm), password | Account created, Verified | Welcome (in-app, email) |
| 5 | Same, Role details | Landlord: approximate number of properties. Manager: nothing extra (completing the sign-up accepts the invitation). Tenant: nothing | Role details saved | Inviter notified (manager accepted) |
| 6 | **Landlord only, every sign-in** | Fee disclaimer page: reads, ticks the box, presses Accept | Dashboard opens. The server blocks all landlord data until accepted. Asked again at the next sign-in, and whenever the fee changes | |
| 7 | User with no NIN | Uploads an alternative document | Status Pending. Cannot list, apply or pay | Admin: Users indicator |

### F2. Landlord adds a property and it goes live
| # | Who and where | Action | Result | Notifies / indicator |
|---|---|---|---|---|
| 1 | Landlord, Properties | Add New Property: Basics, Units (rent, payment plan required, service charge, caution deposit), Photos, Amenities, Review and submit. Draft autosaves | Listing submitted | |
| 2 | System | Automatic screening: minimum photos, rent far below the area average, verified landlord, banned words, address already listed, reused photos | **Clean: Live at once.** **Suspicious: In review** | Landlord told which |
| 3 | Admin, Listings > Flagged | Opens the listing and approves, requests changes or rejects with a reason | Live, Changes requested, or Rejected | Landlord: Properties indicator (Update). Admin Listings indicator clears |
| 4 | Tenants | Live listings appear in Search and in saved-search alerts | | Matching tenants: Search indicator |

### F3. Tenant finds a home
| # | Who and where | Action | Result | Notifies / indicator |
|---|---|---|---|---|
| 1 | Tenant, Search | Searches, filters, opens a listing (price and full address always visible) | | |
| 2 | Same | Saves a home (heart), or saves the search with channels and frequency | Saved appears. Alerts start | New matches: Search indicator |
| 3 | Same | Message Landlord (free), Request Viewing, Apply | Starts F4 | |

### F4. From application to tenancy start (the main flow)

| # | Who and where | Action | Result | Notifies / indicator |
|---|---|---|---|---|
| 1 | Tenant, listing | Request Viewing: proposes up to 3 time slots | Viewing Requested | Landlord and permitted managers: Applications indicator |
| 2 | Landlord or Manager, Applications | Confirms a slot or proposes others | Viewing Confirmed | Tenant: Applications indicator. Reminders 24 h and 2 h before |
| 3 | Tenant, Applications | Apply: five-step form (personal, employment, guarantor, documents, move-in date). Draft autosaves. Pre-checks: verified, no other active application on the unit | Status **Submitted**. A chat thread opens, linked to the unit | Landlord and managers with scope: Applications indicator (Action). Tenant: receipt |
| 4 | Guarantor (no account) | Opens a link, confirms identity and consent, signs with their name. Link valid 5 days, reminder at 48 h | Guarantor confirmed | Tenant and landlord notified |
| 5 | Landlord or Manager | Opens the application for the first time | Status **Under review** automatically | Tenant told once |
| 6 | Landlord or Manager | **Request more info** (checklist of what is needed) | Status **Info requested** | Tenant: Applications indicator (Action) |
| 7 | Tenant | Replies or uploads | Back to Under review | Reviewer: Applications indicator |
| 8 | Reviewer | Shortlist, Compare (max 3), add internal notes (never visible to the tenant) | Status Shortlisted | Tenant not told |
| 9a | Manager **without** approve permission | Recommend (with a note) | A recommendation reaches the landlord | Landlord: Applications and Managers indicators (Action) |
| 9b | Landlord (or Manager with approve permission) | **Approve** | Status **Offer sent**: 72-hour offer, draft lease created | Tenant: Applications indicator (Action). Reminders at 48 h and 12 h. Manager told of the decision |
| 9c | Reviewer | **Reject** (reason optional) | Status Rejected | Tenant told (reason only if given) |
| 10 | Tenant | Accept, Decline (reason) or Ask a question (opens the chat) | **Offer accepted** / Offer declined | Landlord: Applications indicator |
| 10x | System | 72 hours pass | Offer expired | Both told. Landlord may extend once (+24 h) or withdraw |
| 11 | Tenant, Documents | Reviews the draft lease. Can **request a change on any clause** with a comment | Lease status **Changes requested** | Landlord or Manager: Documents indicator (Action) |
| 12 | Landlord or Manager | Edits only allowed fields (special conditions, start date, caution deposit, notice periods, grace period and late fee, house rules) and sends a new version | Lease status **Revised** (v2, v3 ...). A "what changed" summary is shown | Tenant: Documents indicator (Action). Steps 11 and 12 repeat until the tenant agrees |
| 13 | Tenant | Signs (types full name, ticks the declaration, enters a code) | Lease **Signed by tenant** | Landlord: Documents indicator (Action: countersign) |
| 14 | Landlord (or Manager with sign permission, else an approval request) | Countersigns | Lease **Fully signed** and locked. Both can download the PDF | Both notified. Tenant: Receipts indicator |
| 15 | System | Creates the **move-in invoice**: first rent period by payment plan, service charge, caution deposit | Application status **Awaiting move-in payment** | Tenant: Receipts indicator (Action) |
| 16 | Tenant, Receipts | **Pay now** through Paystack | Payment confirmed, receipt issued (see F5) | Both notified. Status **Ready for move-in** |
| 17 | Tenant and Landlord/Manager | Move-in checklist: rooms, items, condition, photos, meter readings, key handover. Each side confirms | Checklist saved to the tenancy | Both notified |
| 18 | System, on the start date | Tenancy becomes **Active**, unit becomes **Occupied**, the rent invoice schedule is created, other applicants are closed with "unit no longer available" | Dashboards update | Tenant: "Welcome home". Other applicants told |

Before the start date the tenant's Home shows "Your tenancy starts in n days".

### F5. Rent payment and the 3% fee

| # | Who and where | Action | Result | Notifies / indicator |
|---|---|---|---|---|
| 1 | System | Creates rent invoices from the unit's payment plan (annual, bi-annual, quarterly, monthly) | Invoice **Sent** | Tenant: Receipts indicator. Reminders at 7 days, 1 day and on the due date |
| 2 | Landlord or Manager, Receipts | May also issue a manual invoice (for example a service charge) | Invoice sent | Tenant notified |
| 3 | Tenant, Receipts | **Pay now**: chooses invoices, reviews, picks Card, Bank transfer or USSD, pays on the Paystack page | Payment **Initiated** | |
| 4 | Paystack and Lodale server | Webhook or status check confirms the payment (amount re-verified). In one step: payment Successful, invoice Paid, receipt numbered, Lodale fee recorded | Tenant sees the full amount paid | Tenant: payment confirmed. Landlord: "Payment received ₦350,000. Lodale fee ₦10,500. You receive ₦339,500." |
| 5 | Tenant | If not paid by the due date | Invoice **Overdue**. Reminders repeat at +3 and +7 days. A late fee applies if set in the lease | Tenant: Receipts indicator (Action). Landlord: Tenants indicator (Action) |
| 6 | Both | Download the receipt PDF (QR and code verify it publicly) | | |
| 7 | Failed payment | Tenant sees the reason and **Try again** | Payment Failed | Tenant notified. Landlord: Receipts indicator if disputed |

### F6. Maintenance
| # | Who and where | Action | Result | Notifies / indicator |
|---|---|---|---|---|
| 1 | Tenant, Maintenance | New request: category, description, photos or video, urgency | Status **New** | Landlord and permitted managers: Maintenance indicator (urgent bypasses quiet hours) |
| 2 | Landlord or Manager | Acknowledge, set priority, assign (manager, caretaker or vendor), add cost | **Acknowledged** then **Assigned**, then **In progress** | Tenant: Maintenance indicator (Update) |
| 3 | Manager | Cost above the landlord's limit | Approval request | Landlord: Maintenance and Managers indicators (Action) |
| 4 | Landlord or Manager | Mark resolved | Status **Resolved** | Tenant: Maintenance indicator (Action: confirm) |
| 5 | Tenant | Confirm, or reopen within 7 days | **Closed** or reopened | Reviewer notified. After 7 days of silence it closes automatically |

### F7. Chat and support
- Chat is only between people with a real link: application, tenancy or management. A tenant can message a landlord after viewing or applying for that landlord's listing.
- Threads are grouped (landlord: Tenants, Applicants, Managers, Support. Tenant: Landlords, Managers, Support). Each thread carries a context chip (unit, invoice, request).
- Manager and tenant threads are private to them. The tenant may add the landlord.
- Support threads go to the admin Support page. Users reach support from Chat > Support.

### F8. Manager: invite, scope, permissions, approvals
| # | Who and where | Action | Result | Notifies / indicator |
|---|---|---|---|---|
| 1 | Landlord, Managers | Add Manager: contact, properties, permissions, review. Optional "Exclusive manager" | Manager **Invited** | Invite link sent by email and SMS |
| 2 | Manager | Clicks the link in the email or SMS | The invite page shows who invited them and which properties. **Continue to sign up**, or a small "Not interested" link that declines | Landlord: Managers indicator (Update) if declined |
| 3 | Manager, Sign-up | Completes the sign-up with the role locked to Manager: types the NIN (the name comes from the NIN and is locked), confirms it, sets a password. The email and phone from the invitation are pre-filled and cannot be changed | **Completing the sign-up accepts the invitation.** Manager **Active** | Landlord: Managers indicator (Update: manager accepted) |
| 3b | Manager | Enters the dashboard | Sees the assigned properties and everything linked to them straight away. A manager who works for one landlord is set to that landlord automatically. A manager with several landlords chooses in the "Managing for" switcher, and no data loads until they do | |
| 3c | Manager who already has a Lodale manager account | Clicks the link | Asked to sign in; the invitation is then accepted automatically and the new landlord appears in the switcher | Landlord: Managers indicator (Update) |
| 4 | Manager | Uses an action that is not permitted (shown with a lock) and presses **Request approval** | Approval request created | Landlord: Managers indicator (Action) |
| 5 | Landlord | Approve once, Grant permanently, or Decline | Manager can act, or not | Manager notified |
| 6 | Landlord | Changes permissions, suspends or removes the manager | Access changes at once | Manager notified |

### F9. Move-out, deposit and reviews
| # | Who and where | Action | Result | Notifies / indicator |
|---|---|---|---|---|
| 1 | Tenant, Home quick action | Request move-out | Move-out requested | Landlord and manager: Tenants indicator |
| 2 | Landlord or Manager, Tenants | End Tenancy (blocked while invoices are unpaid unless waived with a reason): move-out inspection, deposit deductions with receipts, deposit return | Tenancy **Ended**, unit **Vacant** | Tenant notified |
| 3 | Both | The deposit step cannot be completed until each has written a review (rating categories, short text, "would rent again") | Reviews are hidden until both submit or 14 days pass (double blind) | Both: Update |
| 4 | Both | Reply once to a review, or flag it | Flagged reviews go to admin | Admin: Reviews indicator |
| 5 | System | Updates both scores | "New · ID Verified" becomes stars after the first completed tenancy | |
| 6 | System | Lease expiry alerts at 90 and 30 days. Renew copies the terms and lets the landlord change the rent | | Documents indicator |

### F10. Admin
| What | Where | Action | Result |
|---|---|---|---|
| Alternative ID document | Users | Review document: Approve or Reject with a reason | User becomes Verified, or is told why not |
| Flagged listing | Listings > Flagged | Approve, Request changes, Reject | See F2 |
| Flagged review | Reviews | Keep, Hide, Request evidence, Warn author, Escalate (never edit text) | Scores recomputed after a Hide |
| Support ticket | Support | Reply, assign, set priority, resolve. Internal notes are never visible to users | |
| Dispute or refund | Payments | Open, request refund. **A second admin must approve a refund.** The fee is reversed proportionally | Both parties notified |
| Fee change, auto-approval rules, payment partner, legal text | Settings | A second admin must approve. A fee change makes every landlord accept the disclaimer again | Everything is written to the Audit Log |

Every sensitive admin action writes one entry to the Audit Log.

---

## 5. Tenant pages

**Sidebar order:** Dashboard, Search, Applications, Documents, Maintenance, Chat, Receipts, Settings, Profile.
**Why this order:** the first four follow the journey (find, apply, sign, live); the rest are support and money.
**Top-bar button:** Search Homes. **Take a Tour:** yes.

---

### T1. Dashboard (`/dashboard/tenant/home`)

**Why:** A tenant's first question is "what do I owe and when?" This page answers it in one look, and shows what to do next. It contains no charts and no duplicated buttons, so nothing competes with the payment.

**Looks like:** greeting row, then an optional overdue banner, then three equal cards, then My Tenancy on the left with Recent payments and quick actions on the right.

**Contains**
- **Greeting** with first name and a chip: "New · ID Verified" (no history yet) or the star score. *Why:* shows the tenant their own standing.
- **Overdue banner** (only when something is overdue): "Rent overdue by 12 days · ₦350,000" and a Pay now button. *Why:* the most urgent fact must not be missed.
- **Balance card:** amount = exact sum of unpaid invoices; colour and text by state (green "All caught up", amber "Due in 5 days", red "Overdue by 3 days"); **Pay now**; **Breakdown** opens a drawer (rent, service charge, other). *Why:* one number, one button.
- **Next rent due card:** the next scheduled invoice after any overdue one: amount, date, "in 23 days". If none: "No upcoming rent". *Why:* planning ahead without repeating the Balance card.
- **My Lease card:** days left, progress bar, View lease, Renew (appears 90 days before the end). *Why:* lease end is the other date a tenant must watch.
- **My Tenancy panel:** property photo, name, address, Ready for move-in / Active chip, unit, type, lease dates, **Landlord Card** (name, Verified badge, score stars, **Message** button, **View profile** link, plus landlord phone/email and assigned manager name/contact unlocked once the lease is fully signed), a "Request move-out" link, and **"Rate your landlord"** card after the tenancy ends. A switcher appears when the tenant has more than one tenancy.
- **Recent payments:** last 3 receipts, each with a download icon.
- **Quick actions (2 by 2):** Report an issue, Message landlord, View lease, Latest receipt.
- **Before the start date:** "Your tenancy starts in n days" with a next-step card (sign the lease, or pay the move-in invoice).
- **A tenant with a pending application** sees a next-step card for it.

**Actions**

| Button | Result | Other roles |
|---|---|---|
| Pay now | Opens the payment flow (T7) | Landlord receives payment notification (F5) |
| Breakdown | Opens the invoice breakdown drawer | |
| View lease / Renew | Opens the lease (T4) / starts a renewal request | Landlord: Documents indicator |
| Report an issue | Opens a new maintenance request (T5) | Landlord/manager: Maintenance indicator |
| Message | Opens the chat thread | Recipient: Chat indicator |
| Request move-out | Sends a move-out request | Landlord/manager: Tenants indicator |
| Latest receipt | Downloads the PDF | |

**Indicator:** none. This page summarises; each item lights its own page.
**Empty state:** no tenancy: "Find your next home" and Search Homes.

---

### T2. Search (`/dashboard/tenant/search`)

**Why:** Finding a home is the start of everything. Price and full address are always shown because they decide whether a tenant will even click. Saved homes and saved searches keep a tenant coming back.

**Looks like:** page header with Save Search, three tabs (Results, Saved, Saved Searches), one filter row, then a grid of listing cards.

**Contains**
- **Filter row (one row):** search (title, city, street), State, Property type, Sort, and a **More** popover (amenities: generator, borehole, security, prepaid meter, furnished; LGA / area). There are no price or bedroom filters. *Why:* few controls keep it on one line and easy to use.
- **Listing card:** photo carousel, price per year (and payment plan), location, beds and baths, landlord Verified badge and score, heart.
- **Listing detail drawer:** gallery, description, amenities, price breakdown (rent, service charge, caution deposit), exact address and map, landlord card (score, recent reviews), similar listings.
- **Saved tab:** saved homes with a note field, a price-change alert and Compare (up to 3 side by side). A home that is rented or removed stays with "Not available".
- **Saved Searches tab:** name, filter summary, new matches, alerts switch, Edit, Pause, Delete. Up to 10 searches. A search with no activity for 60 days is paused with a reminder.

**Actions**

| Button | Result | Other roles |
|---|---|---|
| Heart | Saves or removes the home | |
| Save Search | Names it; chooses alert channels (in-app, email, SMS, WhatsApp) and frequency (instant or daily digest) | |
| Apply | Starts the application (F4) | Landlord/manager: Applications indicator |
| Request Viewing | Proposes up to 3 time slots | Landlord/manager: Applications indicator |
| Message Landlord | Opens a chat (free, no paywall) | Landlord: Chat indicator |
| Share, Report listing | Copies link / sends a report | Admin: Listings indicator (report) |
| Compare | Side-by-side modal | |

**Indicator:** saved-search matches, price changes and unavailable homes (Update). Clears when opened.
**Empty state:** "No homes match" with Clear filters. Saved: "Tap the heart on a home to save it."

---

### T3. Applications (`/dashboard/tenant/applications`)

**Why:** After applying, a tenant wants to know "where am I, and what do I do next?" The timeline and the next-step card answer that, so the tenant never has to chase the landlord.

**Looks like:** tabs (Drafts, Submitted, Approved, Rejected) with counts; a list of applications; a detail page for each.

**Contains**
- **List rows:** property photo and name, unit, rent, applied date, status chip, and the next step.
- **Detail page:** status **timeline** (every event, time and actor), a **next-step card** ("Waiting for the landlord", "Action needed: answer the landlord's request", "Accept your offer: 41 hours left"), viewings (propose, confirm, reschedule), guarantor status, documents, and the chat thread.
- **Application form (stepper, autosaves):** personal details (prefilled), employment and income, guarantor, documents, move-in date and message.
- **Offer screen:** countdown, key terms (rent, payment plan, caution deposit, service charge, start date).

**Actions**

| Button | Result | Other roles |
|---|---|---|
| Continue draft | Reopens the form | |
| Submit | Status Submitted | Landlord/manager: Applications indicator (Action) |
| Withdraw | Status Withdrawn (asks to confirm) | Landlord/manager notified |
| Reply / Upload (when info requested) | Back to Under review | Reviewer: Applications indicator |
| Accept offer | Status Offer accepted; the lease draft opens in Documents | Landlord: Applications indicator |
| Decline offer (reason) | Status Offer declined | Landlord notified |
| Ask a question | Opens the chat | Landlord: Chat indicator |
| Propose or confirm viewing | Viewing Requested or Confirmed | Other side: Applications indicator |

**Indicator:** info requested, guarantor needed, offer received, offer expiring (Action); under review, decision (Update).
**Empty state:** "You have not applied yet" and Search Homes.

---

### T4. Documents (`/dashboard/tenant/documents`)

**Why:** The lease and the move-in report are the tenant's proof. They belong in one place the tenant can always open, download and use as evidence.

**Looks like:** three sections: Lease, Inspection Reports, My Uploads.

**Contains**
- **Lease:** a document viewer with numbered clauses; status chip (Draft, Sent, Changes requested, Revised, Signed by tenant, Fully signed, Active, Expired, Terminated); version history with a "what changed" summary; signature trail.
- **Inspection Reports:** move-in and move-out reports with photos and meter readings.
- **My Uploads:** ID, proof of employment, guarantor forms, each with a "Reuse in applications" switch.

**Actions**

| Button | Result | Other roles |
|---|---|---|
| Request a change (on a clause, with a comment) | Lease status Changes requested | Landlord/manager: Documents indicator (Action) |
| Accept and sign | Types full name, ticks declaration, enters code. Status Signed by tenant | Landlord: Documents indicator (Action: countersign) |
| Download PDF | Downloads the lease. A DRAFT watermark shows until it is fully signed | |
| Upload / Delete / Reuse switch | Manages tenant documents | |

A fully signed lease cannot be edited. Changes happen only through an addendum signed by both.

**Indicator:** lease ready to review or sign, revised lease (Action); fully signed (Update).
**Empty state:** "Your lease will appear here once an offer is accepted."

---

### T5. Maintenance (`/dashboard/tenant/maintenance`)

**Why:** Reporting a problem is a core reason to live on Lodale. A time-stamped record protects the tenant and makes the landlord's responsiveness visible in their score.

**Looks like:** header with New request; status chips with counts; one filter row; list of requests.

**Contains**
- **List rows:** title and category chip, unit, priority (Urgent in red), status chip, age.
- **New request form:** category (plumbing, electrical, generator, borehole, roofing, security, other), description, photos or video, urgency.
- **Detail drawer:** status timeline, comments, assignee, buttons.

**Actions**

| Button | Result | Other roles |
|---|---|---|
| New request | Status New | Landlord/manager: Maintenance indicator (urgent bypasses quiet hours) |
| Comment | Adds a message | Landlord/manager: Maintenance indicator |
| Confirm resolved | Status Closed | Reviewer notified |
| Reopen (within 7 days) | Status reopened | Reviewer: Maintenance indicator |

**Indicator:** updates (Update); "please confirm the fix" (Action).
**Empty state:** "No maintenance requests. Report an issue" and New request.

---

### T6. Chat (`/dashboard/tenant/chat`)

**Why:** Replaces scattered WhatsApp threads and keeps every conversation tied to a unit, invoice or request.

**Looks like:** two panes. Left: conversation list grouped Landlords, Managers, Support, with search and unread counts. Right: the thread. On mobile the list and thread are separate screens with a back button.

**Contains:** a context chip on every thread (for example "Unit 2B" or "Invoice 0042"), messages, attachments (image, PDF), delivery and read ticks, mute and report buttons, and on manager threads an **Add landlord to this chat** button.

**Actions:** send, attach, mute, report (goes to admin Support), Add landlord (the tenant decides).
**Rule:** a tenant can start a chat only after viewing or applying for that landlord's listing, or when linked by a tenancy.
**Indicator:** unread messages (Update), cleared when the thread is opened.
**Empty state:** "No conversations yet."

---

### T7. Receipts (`/dashboard/tenant/receipts`)

**Why:** Money must be simple and provable. The tenant pays here and keeps proof here.

**Looks like:** header, summary strip (total outstanding and next due date), tabs **To Pay** and **Paid**, one filter row (search, status, date range), a table.

**Contains**
- **To Pay:** open invoices with amount, due date, status chip and a Pay now button.
- **Paid:** receipts with number, description, amount, method (the real channel, for example Card), date, Download.
- **Receipt drawer:** receipt number with PAID chip, amount in figures and words, date and time, received from, received by, property and unit, invoice lines and period, method and reference, balance after payment, QR and verification code, Download PDF, Copy code. **No fee line.** Footer: "Paid securely through Lodale".
- **Payment flow:** choose invoices, review the total, choose Card, Bank transfer or USSD, go to the Paystack page, return to a result page: Success (the receipt), Pending ("We are confirming your payment") or Failed (reason and Try again). If the tab is closed, the next visit re-checks pending payments.

**Actions**

| Button | Result | Other roles |
|---|---|---|
| Pay now | Paystack test or live page | Landlord: Receipts indicator and "payment received" |
| Download receipt | PDF | |
| Dispute invoice (reason) | Invoice marked disputed | Landlord: Receipts indicator (Action) |

There is no autopay and no cash payment.
**Indicator:** invoice due or overdue (Action, clears when paid); payment confirmed or failed (Update).
**Empty state:** "No invoices yet."

---

### T8. Settings (`/dashboard/tenant/settings`)

**Why:** Personal preferences and account safety, kept apart from daily tasks.

**Tabs**
1. **Account:** name (locked), phone, email, password change, two-factor (optional).
2. **Verification:** "Verified through NIN" with the date and the locked name; "Request name correction" explains the NIMC route and opens support.
3. **Notifications:** a table of categories by channel (in-app, email, SMS, WhatsApp), quiet hours, chat digest, a sound toggle, and "Send me a test notification". Payment and security rows are locked on, with a lock icon and a reason.
4. **Appearance:** light or dark.
5. **Privacy and data:** Download my data. Delete account (blocked with a clear message while a tenancy is active).

Each tab saves separately with a "Saved" confirmation. Lodale never stores card details.

**Indicator:** none.

---

### T9. Profile (`/dashboard/tenant/profile`)

**Why:** The rental passport. A good record helps the tenant win the next home, so it is shown where they can see and improve it.

**Contains**
- Photo, name, Verified badge, member since.
- **Tenant reliability score:** stars and a short summary, with bars for on-time payments, property condition, past-landlord reviews and "would rent again". With no history: "New · ID Verified. Your score appears after your first completed tenancy."
- **Reviews to write & Reviews received:** "Reviews to write" lists ended tenancies awaiting a review (with count and link opening the shared Write Review drawer: Maintenance responsiveness, Deposit fairness, Listing accuracy, Overall, max 500 chars, "Would you rent from this landlord again?"), plus "Reviews received" (reply once, or flag to admin). Sidebar Profile shows an indicator while a review is waiting.
- Saved employment and guarantor details for reuse in applications.
- "Preview as a landlord sees it" toggle (a landlord sees the score only after the tenant applies to them).

**Actions:** edit photo and details; reply to a review (once); flag a review (admin Reviews indicator).
**Indicator:** none.

---

## 6. Landlord pages

**Sidebar order:** Dashboard Home, Properties, Tenants, Applications, Maintenance, Finance (Performance Overview, Receipts), Documents, Managers, Chat, Settings, Profile.
**Why this order:** people and properties first, then the work that arrives from them, then money and paperwork, then the team.
**Top-bar button:** contextual (see G2). **Take a Tour:** yes.

---

### L0. Fee disclaimer (before the dashboard, at every sign-in)

**Why:** Lodale takes 3% of rent. The landlord must knowingly accept this each time they sign in, and again whenever the fee changes. The server enforces it, so no screen can skip it.

**Looks like:** a full-screen page with no sidebar. Title "Before you continue: Lodale fees".

**Contains**
- Text (editable by admin; numbers come from settings): "Lodale charges a 3% service fee on every rent payment collected through Lodale. The fee is deducted automatically before your payout. Example: on rent of ₦1,000,000, the fee is ₦30,000 and you receive ₦970,000. All rent and tenancy fees must be paid through Lodale. Please do not collect rent or tenancy fees outside the platform."
- A required checkbox: "I understand and accept the 3% fee and that all tenancy payments are made through Lodale."
- Buttons: **Accept and continue** (disabled until the box is ticked) and **Sign out**. Links: Terms, My fee details.

**Rules:** shown after every new sign-in; not shown on a page refresh within the same session; not shown to managers or admins; direct links to dashboard pages redirect here until accepted. The wording is marked "pending legal review" until a lawyer approves it.

---

### L1. Dashboard Home (`/dashboard/landlord/home`)

**Why:** A landlord wants a ten-second answer to "How is my money and what needs me today?" There are no quick-action cards, because the sidebar and top bar already hold those actions.

**Looks like:** greeting; one optional notice; four stat cards; chart (left) and Needs Attention (right); My Properties (left) and Recent Activity (right).

**Contains**
- **Greeting** (first name) and a chip: "New · ID Verified" or the star score.
- **One notice at most:** payout account missing ("Add your payout account to receive rent" with a button to Settings > Fees and payouts), ID document in review, or "[Property] is in review. It goes live once approved."
- **Four stat cards:** Properties (live and in review), Tenants (active and pending), This month's rent received (gross, with "net after Lodale fee" underneath, and "n of m tenants paid"), Total collected (gross and net). Each card is a link. A change indicator shows only when last month is above zero; otherwise "New".
- **Rental income chart:** collected and expected by month. Toggle **Cash received** or **Rent earned** (spreads annual and quarterly payments over the lease). Period: This Year, Last 6 Months, Last Year. When empty: "No rent recorded yet" and a button to Receipts.
- **Needs Attention:** rows with a count and arrow: overdue rent, new applications, manager recommendations, open maintenance, leases ending within 60 days, listings in review. Zero rows are hidden. All clear: "All clear". Each row can be snoozed.
- **My Properties:** compact cards (photo, name, location, status chip, "n units", rent or "Rent not set"). A dashed "Add a property" card when there are fewer than three.
- **Recent Activity:** the last 8 events with relative time.

**Actions:** every card, row and property opens its page; Snooze hides a Needs Attention row for a period.
**Indicator:** none (Home summarises).
**Empty state:** a checklist: add your first property, add a unit, add your payout account, invite your first tenant.

---

### L2. Properties (`/dashboard/landlord/properties`)

**Why:** Properties and units are the base of everything: listings, tenants, invoices. The wizard collects exactly what a listing, a lease and an invoice need later, including how rent is collected.

**Looks like:** page header with Add Property; one filter row (search, Status, Type); photo cards (list toggle available).

**Contains**
- **Property card:** photo, name, location, status chip, "2 of 4 units occupied", rent, manager name if assigned. Never "0 Beds · 0 Baths": shows "n units" or nothing.
- **Add Property wizard (stepper, Save as Draft at every step):**
  1. Basics: name, type, full address with state and LGA, description.
  2. Units: name, type, bedrooms, bathrooms, annual rent, **how rent is collected (annual, bi-annual, quarterly or monthly: required, no default)**, service charge, caution deposit. Duplicate unit button.
  3. Photos: upload several, reorder, choose a cover.
  4. Amenities: generator, borehole, security, prepaid meter, parking, water, furnished.
  5. Review and submit.
- **Property detail page, tabs:** Overview, Units, Tenants, Finances, Maintenance, Documents, Listing, Manager.

**Actions**

| Button | Result | Other roles |
|---|---|---|
| Submit (wizard) | Automatic screening (F2) | Admin: Listings indicator only if flagged |
| List for Rent / Pause | Listing Live or Paused | Tenants see it in Search |
| Edit property or unit | Saves changes | |
| Assign manager | Opens the Manager tab | Manager: notification |
| Archive | Moves to the Recycle Bin for 30 days. Blocked while a unit has an active tenancy | |

**Indicator:** listing approved, rejected, changes requested or taken down (Update), cleared when opened.
**Empty state:** "Add your first property" and Add Property.

---

### L3. Tenants (`/dashboard/landlord/tenants`)

**Why:** Who lives where, who has paid, and who is reliable, in one list. It is also where a tenancy ends.

**Looks like:** header with Invite Tenant; summary strip (total tenants, number overdue, total owed); one filter row (search, Property, Rent status); table.

**Contains**
- **Table columns:** tenant (avatar, name), property and unit, lease dates, rent status chip (Paid, Due soon, Overdue), balance, row menu.
- **Row drawer, tabs:** Overview, Payments, Lease, Maintenance, Messages, Reviews.

**Actions**

| Button | Result | Other roles |
|---|---|---|
| Invite Tenant | Opens modal with vacant unit selector, full name, email, phone, lease start date, lease term (months, default 12), optional note; sends single-use link valid 7 days (never a password). Lists pending invitations as **Invited** with **Resend** and **Cancel invitation**. | Tenant: `/invite/:token` sign-up with locked email & phone, attached to unit with lease in Documents; Landlord notified on accept/decline |
| Send reminder (single or bulk) | Reminder sent | Tenant: notification |
| Message | Opens chat | Tenant: Chat indicator |
| View lease | Opens the lease | |
| End Tenancy | Starts move-out (F9). Blocked while invoices are unpaid unless waived with a reason | Tenant notified |

There is **no Record payment** button. Rent is paid only through Lodale.
**Indicator:** overdue rent (Action), cleared automatically when the tenant pays.
**Empty state:** "No tenants yet. Invite your first tenant."

---

### L4. Applications (`/dashboard/landlord/applications`)

**Why:** This is where a landlord chooses who to rent to. It is a plain list so the landlord can scan many applicants quickly. All the detail, including the applicant's track record, is one click away and free.

**Looks like:** header; one filter row (search, Property); segmented status chips with counts (All, New, Under review, Shortlisted, Approved, Rejected); a table. No boards, no cards.

**Contains**
- **Table columns:** applicant (avatar, name, "New · ID Verified" chip or stars), property and unit (real names), applied date, status chip, primary action (Review), row menu (Shortlist, Approve, Reject, Message). Row checkboxes for Compare, with a sticky "Compare (n)" bar (maximum 3).
- **Drawer:** applicant profile, employment and income, guarantor, documents, desired move-in date, message, trust summary with written reviews (free to view), viewings, internal notes (never visible to the tenant), and the **timeline**.

**Actions**

| Button | Result | Other roles |
|---|---|---|
| Review (first open) | Status Under review automatically | Tenant told once |
| Request more info | Status Info requested | Tenant: Applications indicator (Action) |
| Shortlist | Status Shortlisted | Tenant not told |
| Approve | Offer Sent: 72-hour offer, draft lease created | Tenant: Applications indicator (Action) |
| Reject (reason optional) | Status Rejected | Tenant told |
| Schedule viewing | Proposes slots | Tenant: Applications indicator |
| Request guarantor confirmation | Sends the guarantor link | Guarantor: link by SMS or email |
| Compare | Side-by-side modal | |
| Extend offer (once, +24 h) / Withdraw offer | Updates the offer | Tenant notified |
| Message | Opens chat | |

**Indicator:** new application, information provided, manager recommendation (Action); offer accepted or declined (Update).
**Empty state:** "No applications yet. Publish a listing."

---

### L5. Maintenance (`/dashboard/landlord/maintenance`)

**Why:** Fast repairs keep tenants and protect the property. Response time is measured and feeds the landlord's score, so the page puts urgency first.

**Looks like:** header; one filter row (search, one filter); segmented status chips with counts (New, Acknowledged, Assigned, In progress, Resolved); a table. Urgent first. A second tab, **Recurring Services**, is a plain list. No boards or cards.

**Contains**
- **Table columns:** request (title and category chip), property and unit, priority (Urgent in red), status chip, age, assignee, primary action.
- **Drawer:** description, photos, timeline, comments (tenant-visible and internal), cost, assignee, status actions.
- **Recurring Services list:** generator servicing, borehole maintenance, prepaid meter top-ups with next due date and a Pause switch.

**Actions**

| Button | Result | Other roles |
|---|---|---|
| Acknowledge | Status Acknowledged; response clock stops | Tenant: Maintenance indicator |
| Assign (manager, caretaker, vendor) | Status Assigned | Assignee notified |
| Add cost | Cost saved. A manager above the cost limit needs approval | Landlord: Maintenance indicator |
| Mark resolved | Status Resolved | Tenant: Maintenance indicator (Action: confirm) |
| Comment | Adds a message (internal comments never reach the tenant) | |

**Indicator:** new or urgent request, cost approval needed (Action); tenant comment, tenant confirmed or reopened (Update).
**Empty state:** "No maintenance requests."

---

### L6. Finance > Performance Overview (`/dashboard/landlord/finance/performance`)

**Why:** Tells the landlord whether the portfolio makes money and where it leaks. It is separate from Receipts because it reads the whole portfolio, not single payments.

**Contains**
- Filters: period (This Month, Last 3 Months, This Year, Custom), property, manager.
- KPI cards: rent collected (gross), **Lodale fees**, **net after fees**, rent expected, collection rate, overdue amount, occupancy rate, vacancy loss, maintenance expenses.
- Charts: collected versus expected by month; income by property; overdue ageing (0 to 7, 8 to 30, over 30 days); occupancy.
- Property table: income, collection rate, occupancy, open issues.

**Actions:** Export CSV or PDF; click an ageing bar to open a drawer of those tenants with Send reminder.
**Indicator:** none.
**Empty state:** each chart shows its own empty state.

---

### L7. Finance > Receipts (`/dashboard/landlord/finance/receipts`)

**Why:** Every naira invoiced and received, with proof. Landlords see the fee here so the numbers always add up.

**Looks like:** header with Generate Invoice and Export CSV; tabs Invoices and Receipts; one filter row (search, Status, Type, date range); a table.

**Contains**
- **Invoices:** number, tenant, unit, amount, due date, status chip (Draft, Sent, Paid, Overdue, Void).
- **Receipts:** number, tenant, amount, method (real channel), date.
- **Receipt drawer:** gross amount, **Lodale fee (3%)**, **you receive**, tenant, property, method, reference, QR and code, Download PDF.
- **Generate Invoice:** tenant, line items (rent, service charge, other), due date, note, preview, send.

**Actions**

| Button | Result | Other roles |
|---|---|---|
| Generate Invoice | Invoice sent | Tenant: Receipts indicator (Action) |
| Void (reason) | Invoice marked Void and kept visible | Tenant notified |
| Download PDF | Receipt or invoice PDF | |
| Export CSV | Audited export | |

There is no Record payment. Rent invoices are created automatically from the payment plan.
**Indicator:** payment received (Update); payment failed or disputed (Action).
**Empty state:** "No invoices yet. Generate an invoice."

---

### L8. Documents (`/dashboard/landlord/documents`)

**Why:** The lease and its changes are the contract. One place for creating, negotiating, signing and storing them.

**Looks like:** tabs Leases, Inspection Reports, Other Documents; one filter row (search, Status); a table.

**Contains**
- **Lease table:** property and unit, tenant, status chip, version, dates, an expiry flag within 60 days.
- **Lease drawer:** clause-by-clause view, the tenant's change requests listed by clause, version history with "what changed", signature trail, Download.
- **Inspection Reports:** move-in and move-out with photos.
- **Other Documents:** uploads (drag and drop), rename, share with tenant, delete to the Recycle Bin.

**Actions**

| Button | Result | Other roles |
|---|---|---|
| Create Lease | Builds it from the template with real data | |
| Send for signature | Lease status Sent | Tenant: Documents indicator (Action) |
| Revise (allowed fields only) | New version, status Revised | Tenant: Documents indicator (Action) |
| Countersign | Lease Fully signed and locked. Move-in invoice is created | Tenant: Documents and Receipts indicators |
| Add addendum | Both must sign | Tenant: Documents indicator |
| Renew | Copies terms; landlord may change rent | Tenant notified |
| Terminate (reason) | Lease Terminated | Tenant notified |
| Download PDF | Lease PDF | |

**Indicator:** lease needs your signature or tenant requested a change (Action); fully signed (Update).
**Empty state:** "No leases yet. Approve an application to create one."

---

### L9. Managers (`/dashboard/landlord/managers`)

**Why:** A landlord can delegate day-to-day work without losing control. Permissions and approvals keep the landlord in charge.

**Looks like:** header with Add Manager; an **Approval requests** panel on top (only when there are requests); a table of managers.

**Contains**
- **Table:** name and photo, contact, number of assigned properties, status chip (Invited, Active, Suspended), last active.
- **Add Manager stepper:** 1 contact, 2 properties (multi-select), 3 permissions, 4 review and send. Also an **Exclusive manager** switch (off by default) that stops the manager accepting other landlords' invitations.
- **Permissions (defaults):** view assigned properties ON (locked); edit property and unit details ON; create and publish listings OFF; review and shortlist applications ON; approve or reject applications OFF; handle maintenance and assign vendors ON (with a cost limit in naira); generate invoices ON; see income totals and Performance Overview OFF; create and send leases ON; sign leases for the landlord OFF; start or end tenancies OFF. Managers can never see or change payout accounts and can never void a receipt.
- **Manager detail tabs:** Assigned Properties, Permissions (editable), Activity Log (actions only, never message text), Performance (response time, resolution time, collection rate for this landlord's properties).
- Notes shown: "Managers can work for more than one landlord. You only ever see your own data." and "Conversations between a manager and a tenant are private."

**Actions**

| Button | Result | Other roles |
|---|---|---|
| Add Manager | Invitation sent | Manager: invite link |
| Approve once / Grant permanently / Decline | Resolves an approval request | Manager notified |
| Edit permissions, Suspend, Remove | Takes effect at once. Removal with open maintenance requests asks to reassign them | Manager notified |

**Indicator:** approval request (Action); manager accepted or declined (Update).
**Empty state:** "No managers yet. Add a manager."

---

### L10. Chat (`/dashboard/landlord/chat`)

**Why:** One inbox for tenants, applicants, managers and support.

**Looks like:** two panes. Left: list grouped Tenants, Applicants, Managers, Support, with search and unread counts. Right: the thread. Mobile: separate screens.

**Contains:** context chip on every thread, attachments (image, PDF), delivery ticks, mute, report.
**Rule:** the landlord cannot read manager-and-tenant threads, unless the tenant adds the landlord.
**Indicator:** unread messages (Update).
**Empty state:** "No conversations yet."

---

### L11. Settings (`/dashboard/landlord/settings`)

**Why:** Account, money rules and payouts, kept away from daily work.

**Tabs (vertical)**
1. **Account:** name (locked), phone, email, password, two-factor (optional).
2. **Verification:** "Verified through NIN" with the date; name locked; "Request name correction".
3. **Notifications:** category by channel table, quiet hours, chat digest, sound toggle, test notification.
4. **Rent rules:** default due day, grace period, optional late fee.
5. **Fees and payouts:** the fee explanation, the payout account (bank list, account number, the account name shown after lookup; changing it needs password re-entry), and a list of fee acceptances (date and version). *Why:* the landlord can always see what Lodale takes and where money goes.
6. **Invoice branding:** logo, signature image, footer text with a live preview.
7. **Appearance:** light or dark.
8. **Privacy and data:** Download my data. Delete account (blocked while tenancies are active).

Each tab saves separately.
**Indicator:** none.

---

### L12. Profile (`/dashboard/landlord/profile`)

**Why:** Tenants judge landlords by this page. Showing it to the landlord makes honest service pay off.

**Contains**
- Photo, name, Verified badge, member since, number of properties.
- **Landlord and property score:** stars and a summary with bars for maintenance responsiveness, deposit fairness and listing accuracy. With no completed tenancy: "New · ID Verified. Your score appears after your first completed tenancy."
- **Reviews to write & Reviews received:** "Reviews to write" lists ended tenancies awaiting a review (with count and link opening the shared Write Review drawer: Payment reliability, Property condition at move-out, Communication, Overall, max 500 chars, "Would you rent to this tenant again?"). Reviews received, newest first, each with a **Reply** (once) and **Flag to admin**. Sidebar Profile shows an indicator while a review is waiting.
- "Preview as a tenant sees it" toggle. Edit photo, display name, bio.

**Indicator:** none.

---

## 7. Manager pages

A manager works like a landlord, only for the properties a landlord has assigned, inside the permissions the landlord has granted.

**Sidebar order:** the landlord sidebar without Managers: Dashboard Home, Properties, Tenants, Applications, Maintenance, Finance (Performance Overview, Receipts), Documents, Chat, Settings, Profile.
**Top bar adds:** the **"Managing for [landlord]" switcher**, shown once (not repeated under the title). **Take a Tour:** yes.

### M0. Rules that apply to every manager page

| Rule | Why |
|---|---|
| **Choose a landlord first.** A manager linked to several landlords must pick one; until then no page loads. A manager linked to one landlord is set automatically. | A manager must never see or change the wrong landlord's data |
| **Scope:** only properties assigned to this manager, for this landlord. | Least access |
| **Locked actions:** anything not granted shows a lock and a **Request approval** button. The request goes to the landlord (F8). | The manager can ask instead of being stuck |
| **Request status** is shown to the manager: Pending, Approved once, Granted, Declined. | No guessing |
| **No payout account access, no voiding receipts, no fee settings.** | Money control stays with the landlord |
| **No Fee disclaimer** for managers. | The fee is the landlord's agreement |
| **Every manager action is logged** for the landlord (actions only, never message text). | Trust and accountability |

### M1 to M10. Pages and how they differ from the landlord's

| ID | Page | Same as | What differs, and why |
|---|---|---|---|
| M1 | Dashboard Home | L1 | Needs Attention is the main feature. If "see income totals" is off, the money cards and the income chart are replaced by **Open tasks** and **Maintenance due**. *Why:* a manager works tasks; money visibility is the landlord's choice |
| M2 | Properties | L2 | Assigned properties only. Edit details and units, upload photos. Create or publish a listing only if granted. **No Archive.** The Manager tab is read-only. *Why:* the landlord owns the asset |
| M3 | Tenants | L3 | Invite tenants, send reminders, message. **End Tenancy** is locked unless granted. *Why:* ending a tenancy is a legal step |
| M4 | Applications | L4 | Review, shortlist, request info, schedule viewings. **Approve becomes "Recommend"** (with a note) unless approve is granted. A recommendation reaches the landlord for a one-tap decision. *Why:* the landlord chooses the tenant |
| M5 | Maintenance | L5 | Acknowledge, assign, update, record costs, close. A cost above the landlord's limit needs approval before a vendor is confirmed. *Why:* spending control |
| M6 | Finance | L6, L7 | Receipts: generate invoices and download. Performance Overview only if "see income totals" is granted. No Void. Helper text: "Online payments always go to the landlord's payout account." *Why:* managers handle billing, not money |
| M7 | Documents | L8 | Create and send leases from the template, upload documents. **Countersign** and **Terminate** are locked unless granted. *Why:* signing binds the landlord |
| M8 | Chat | L10 | Adds a pinned conversation with the landlord. Notice: "Conversations between you and a tenant are private. The landlord sees response times and your activity log, not message text." *Why:* privacy for tenants |
| M9 | Settings | L11 | Tabs: Account, Verification, Notifications (per property), Appearance, Privacy and data. **No** Rent rules, Fees and payouts or Invoice branding. *Why:* those belong to the landlord |
| M10 | Profile | L12 | Photo, name, Verified badge, number of properties managed. **No public track record.** The manager sees their own response time, resolution time and collection rate, labelled "Visible only to [landlord] for their properties". *Why:* a manager's numbers belong to the landlord who hired them |

**Indicators:** the same as the landlord's, filtered by scope and permission. Landlord-only indicators (manager recommendations, cost approvals, Managers) are not shown to managers.

---

## 8. Admin pages

**Sign-in:** `/login/admin` (not linked anywhere public). Two-factor sign-in is required. **Admins do not type a NIN.** Their accounts come from the first-admin command or from an invitation by a senior admin (A8 > Admin roles). **No Take a Tour. No contextual primary button.** My Profile is in the avatar menu.
**Sidebar order (flat list, no groups):** Overview, Users, Listings, Reviews, Support, Payments, Audit Log, Settings.
**Why flat and short:** an admin works through queues. Fewer items means nothing is missed. Pages that were separate (verification queue, property requests, recycle bin) are tabs inside the page they belong to.
**Admin rules:** every sensitive action needs a reason and writes an audit entry. An admin never edits a user's review or message text. An admin cannot suspend or delete themselves or the last admin.

---

### A1. Overview (`/admin/overview`)

**Why:** A calm start of day. Only what needs a human is shown.

**Looks like:** four stat cards; Needs Attention (left) and one chart (right). Nothing else.

**Contains**
- **Stat cards:** Total users (with the split by role in small text), Live listings, ID documents to review, Open support.
- **Needs Attention:** ID documents to review, flagged listings, flagged reviews, open support, disputes, setting changes awaiting a second admin. Each row links to its page with a count.
- **Chart:** sign-ups over time.
- **Red banner** (only when true): "NIN lookup service is down" or "Paystack is unreachable".

**Indicator:** none. **Empty state:** "All clear."

---

### A2. Users (`/admin/users`)

**Why:** Find any user and act on problems. Because the NIN check is automatic, the only identity work left is reviewing uploaded alternative documents, so it sits here instead of a separate page.

**Looks like:** header; one filter row (search, Role, Status); a chip **Needs ID review (n)**; a table (at most 6 columns).

**Contains**
- **Table:** user (avatar, name, email), role chip, verification chip (Verified, Pending document, Rejected; admin accounts show "Staff"), status chip, joined date, actions. Users with an uploaded alternative document show an amber "ID document" chip.
- **Drawer:** contact details, verification (name, date, last four digits of NIN), properties and tenancies, activity, reviews given and received, reports against the user.

**Actions**

| Button | Result | Other roles |
|---|---|---|
| Review document | Opens the document image and details | |
| Approve | User becomes Verified | User: notification, can list, apply, pay |
| Reject (reason) | User stays Pending | User told why |
| Suspend (reason, duration) | User cannot sign in; their listings pause | User told |
| Reactivate | Access restored | User told |
| Delete | Soft delete to the Recycle Bin. Blocked with an active tenancy or lease | |
| Send password reset link, Resend verification | Sends the message | User |

**Indicator:** ID document to review (Action).
**Empty state:** "No users match."

---

### A3. Listings (`/admin/listings`)

**Why:** Most listings go live automatically after the screening. Admin only decides on the suspicious ones, so the work stays small.

**Looks like:** tabs **All listings** and **Flagged for review (n)**; one filter row (search, Status, City); table.

**Contains**
- **Table:** thumbnail and property, landlord (real name), rent, status chip, listed date, report count, fraud-signal chips (reused photos, rent far below area average, address already listed, unverified landlord).
- **Drawer:** photo gallery, description, units and rents, amenities, address and map, landlord card, listing history, reports, the reasons it was flagged.

**Actions**

| Button | Result | Other roles |
|---|---|---|
| Approve (flagged) | Listing Live | Landlord: Properties indicator. Tenants see it in Search |
| Request changes (note) | Listing Changes requested | Landlord: Properties indicator |
| Reject (reason) | Listing Rejected | Landlord told |
| Pause / Take down (reason) | Removed from Search | Landlord told the reason |
| Feature | Highlights the listing | |
| Spot-check | Opens a random sample of auto-approved listings | |
| Pause auto-approval (switch) | Everything waits in Flagged | |

A landlord who is not ID-verified is never auto-approved.
**Indicator:** flagged listing (Action).
**Empty state:** "Nothing flagged."

---

### A4. Reviews (`/admin/reviews`)

**Why:** Ratings are Lodale's core promise. Admin protects them from abuse without editing what people wrote.

**Contains:** a queue of flagged reviews (reporter, reason, date). Drawer: review text and ratings, the completed lease it belongs to (proof it is genuine), both profiles, the report reason.

**Actions:** Keep (dismisses the flag); Hide (removes from public view and from the score; scores are recomputed); Request evidence (from either side); Warn author; Escalate. Both parties are told the outcome. Text is never edited.
**Indicator:** flagged review (Action). **Empty state:** "No flagged reviews."

---

### A5. Support (`/admin/support`)

**Why:** Users need a human when something goes wrong.

**Looks like:** two panes (list, thread). Mobile: separate screens. One filter row: search, Status (Open, Pending, Resolved), Priority.

**Contains:** sender and role, the thread, a saved-replies menu, an **Internal notes** tab (never visible to users), assignee, priority, a link to the user's profile.

**Actions:** reply, assign, set priority, resolve, reopen. Tickets about payments or safety are urgent automatically.
**Indicator:** new ticket, user reply (Action; urgent pulses red). **Empty state:** "No open tickets."

---

### A6. Payments (`/admin/payments`)

**Why:** The place to see the money that moves through Lodale and what Lodale earns, and to settle disputes safely.

**Looks like:** stat cards (payment volume, success rate, failed, pending, **platform income**: this month and total); tabs **Transactions**, **Payouts**, **Disputes and refunds**; one filter row (search, Status, date range).

**Contains**
- **Transactions table:** reference, payer, landlord, gross, Lodale fee, landlord net, method, status chip (Initiated, Pending, Successful, Failed, Needs review, Refunded), date. A chip **"fee below processing cost"** marks very small payments.
- **Platform income:** from the fee ledger: this month, total, by landlord.
- **Payouts:** amounts sent to landlords with status and date.
- **Disputes and refunds:** open disputes; refund requests.

**Actions**

| Button | Result | Other roles |
|---|---|---|
| Open transaction | Drawer with Paystack reference and breakdown (never card details) | |
| Flag dispute | Dispute opened | Tenant and landlord notified |
| Request refund | Needs a **second, different admin** to approve. The fee is reversed proportionally | Both parties notified |
| Reconcile | Compares with Paystack's report and marks mismatches | |
| Export CSV | Audited export | |

**Indicator:** dispute, refund awaiting second admin, payment needing review (Action). **Empty state:** "No payments yet."

---

### A7. Audit Log (`/admin/audit-log`)

**Why:** A permanent record of every sensitive action (who did what, to whom, and when). It protects Lodale and users in a dispute and proves nothing was changed afterwards.

**Looks like:** a one-line description under the title: "A permanent record of every sensitive action: who did what, to whom, and when. Entries cannot be edited or deleted." One filter row (search, Action, date range). A table.

**Contains:** time, who (admin, user or system), role, action, target, reason, device, outcome. Drawer with before and after values.
**Rules:** append-only; opening and exporting the log is itself logged; automatic decisions (for example auto-approved listings) appear as "System" with the rules that fired. Only senior admins can open it.
**Indicator:** none. **Empty state:** "No activity yet."

---

### A8. Settings (`/admin/settings`)

**Why:** The rules the whole platform runs on, in one place, with history and a second pair of eyes on risky changes.

**Tabs**
1. **Listing rules:** minimum photos, flag when rent is more than X% below the area average, require a verified landlord to auto-approve, pause auto-approval, banned words.
2. **Verification:** NIN lookups per day, accepted alternative documents (international passport, residence permit, other), review target in hours.
3. **Fees:** fee percentage (default 3%), which charge types carry the fee (default rent only), who bears Paystack's processing fee (default Lodale), version history, the current disclaimer text with a preview. A change **needs a second admin** and makes every landlord accept the disclaimer again.
4. **Payment partner:** Paystack mode (Test or Live), connection status, masked public key, webhook URL, currency.
5. **Templates and legal:** email, SMS and WhatsApp templates (rent reminder, invoice sent, application received, maintenance update) with variable chips; Terms and Privacy text with versions and Publish; lease template and notice templates; fee disclaimer text.
6. **Admin roles:** table of admins (name, role Senior or Support, last active) and **Invite admin** (name, email, role). The invited person opens `/invite/admin/:token`, sets a password and two-factor sign-in, and then signs in at `/login/admin`. No NIN. Every invitation, role change and removal is audited. The last senior admin cannot be removed.
7. **Recycle Bin:** deleted users, properties, listings and documents with who deleted them, when, and days left of 30. Restore, or Delete permanently (typed confirmation and a reason). Financial records are never purged.

Every tab has Save, a "Saved" confirmation, version history and rollback. Risky changes (fees, payment partner, auto-approval rules, legal text) need a second admin. Every change is audited.
**Indicator:** a setting change waiting for a second admin (Action).

---

### Admin My Profile (avatar menu)
Name, photo, email, password change, two-factor (required, cannot be turned off), active sessions with "Sign out other sessions", recent activity.

---

## 9. Shared and public pages

| Page | Route | What it contains | Why |
|---|---|---|---|
| **Login** | `/login` | Split screen: a slideshow of house photos on the left, the form on the right (email, password, show-password, forgot password), "New to Lodale? Create account" under the card | First impression, simple |
| **Admin login** | `/login/admin` | Plain secure form with two-factor. Accepts admin accounts only | Kept separate and unlinked |
| **Admin invite** | `/invite/admin/:token` | Who invited you, then set a password and set up two-factor. No NIN | Staff accounts are controlled by existing admins |
| **Sign-up** | `/signup` | The F1 steps with a progress bar, same split screen. For tenants and landlords only (managers and invited tenants arrive through their invitation) | Verified from the first minute |
| **Forgot / reset password** | `/forgot-password`, `/reset-password` | Request, "check your email", new password. The answer never reveals whether an email exists | Safe recovery |
| **Invite** | `/invite/:token` | Who invited you and the fixed role (manager or tenant), then the NIN sign-up steps. The link is single-use and valid for 7 days; the invited email and phone are pre-filled and locked. Managers see **Continue to sign up** and a small **Not interested** link; completing the sign-up accepts the invitation | A guided start for invited people |
| **Guarantor** | `/guarantor/:token` | Tenant and property summary, identity confirmation, consent, signature by typed name. Valid 5 days | Guarantors need no account |
| **Verify receipt or agreement** | `/verify/:code` | Receipt: "Genuine receipt", number, amount, date, property name. Agreement: number, status, execution date, property name. No personal data | Anyone can check a document is real |
| **Explore** | `/explore` | Public listings with price and address | Lets people browse before signing up |
| **Payment result** | `/payments/callback` | Success (with the receipt), Pending, or Failed (reason, Try again) | Clear outcome after Paystack |
| **Notifications page** | `/dashboard/{role}/notifications`, `/admin/notifications` | All, Unread, category chips, search, bulk mark read and delete, link to preferences | One place for everything the bell showed |
| **Access denied / 404** | | Plain page with a way back | No dead ends |
| **Reset this device** | `/reset` | "Erase local data on this device" | Clears stale browser data |

**The notification bell** (all roles): unread count (99+ cap), latest 8 grouped Today and Earlier with Mark all read and View all. On mobile it is a bottom sheet.

---

## 10. Status dictionaries

| Item | Statuses |
|---|---|
| **Application** | Draft, Submitted, Under review, Info requested, Shortlisted, Offer sent, Offer accepted, Lease in progress, Awaiting move-in payment, Ready for move-in, Active. Exits: Rejected, Withdrawn, Offer declined, Offer expired, Offer withdrawn, Closed (unit let) |
| **Viewing** | Requested, Confirmed, Rescheduled, Done, Cancelled |
| **Lease** | Draft, Sent, Changes requested, Revised, Signed by tenant, Fully signed, Active, Expired, Terminated |
| **Invoice** | Draft, Sent, Paid, Overdue, Void |
| **Payment** | Initiated, Pending, Successful, Failed, Needs review, Refunded |
| **Maintenance** | New, Acknowledged, Assigned, In progress, Resolved, Closed |
| **Listing / property** | Draft, In review, Live, Paused, Rejected, Rented, Archived |
| **Verification** | Verified, Pending document review, Rejected (tenants, landlords and managers only; admins are staff and have no NIN verification) |
| **Manager** | Invited, Active, Suspended, Removed |
| **Approval request** | Pending, Approved once, Granted, Declined |

---

## 11. Who can do what

| Action | Tenant | Landlord | Manager | Admin |
|---|---|---|---|---|
| Search and save homes, apply | Yes | No | No | View |
| Add or edit properties | No | Yes | Edit only (publish if granted) | No |
| Publish a listing | No | Yes (screened) | If granted | Reviews flagged ones |
| Review and shortlist applications | No | Yes | Yes | No |
| Approve or reject applications | No | Yes | If granted, else Recommend | No |
| Create and send leases | No | Yes | Yes | No |
| Countersign a lease | No | Yes | If granted | No |
| Sign a lease | Yes | Yes | If granted | No |
| Pay rent | Yes | No | No | No |
| Generate an invoice | No | Yes | Yes | No |
| Record cash or offline payment | No | **No** | **No** | **No** |
| Void an invoice | No | Yes | No | No |
| See income totals and fees | No | Yes | If granted | Platform income |
| Change payout account | No | Yes | **Never** | No |
| Report a maintenance issue | Yes | On behalf | On behalf | No |
| Manage maintenance | Follows | Yes | Yes (cost limit) | No |
| Add or remove managers | No | Yes | No | No |
| Read a manager and tenant chat | Own | **No** | Own | No |
| Leave a review | After tenancy | After tenancy | No | No |
| Hide or keep a review | No | No | No | Yes |
| Review alternative ID documents | No | No | No | Yes |
| Suspend or delete users | No | No | No | Yes |
| Approve a refund | No | No | No | Yes (a second admin) |
| Change fees and platform settings | No | No | No | Yes (a second admin approves risky ones) |

---

## 12. Not in the product (so nothing is built by mistake)

- Demo data, demo accounts, mock mode, "Demo tools".
- Cash or offline payment recording. Autopay. Partial online payments.
- Paid history checks (reviews and scores are free to see for the people entitled to them).
- Admin review of NIN lookups, name-correction queues, a Verifications page.
- Boards, grids and cards on Applications and Maintenance.
- Min and max price or bedroom filters on Search.
- A hidden address or price on listings.
- Landlord access to manager-and-tenant chats.
- A public manager track record.
- Rent-financing partners (maybe later).
- Take a Tour for admins.

---

## 13. Decisions still open (need a person outside the code)

| Item | Who |
|---|---|
| The fee wording, Terms, Privacy, lease template and notice templates are **pending legal review** by a Nigerian lawyer. Stamping and registration of leases depend on the state and term | Lawyer |
| Paystack: approval to collect rent and split it between Lodale and landlords (subaccounts), approval of dedicated virtual accounts, live keys and live settlement | Paystack and your business account |
| Paystack's own processing fee against the 3%: on very small payments the 3% may not cover it | You, after checking Paystack pricing |
| Credentials for the NIN lookup provider, and for email, SMS and WhatsApp providers. Until then they run on sandbox adapters | You |
| Hosting, HTTPS, backups and monitoring before real users | You |

---
