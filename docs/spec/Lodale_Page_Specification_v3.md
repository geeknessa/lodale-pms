**Lodale Property Management System**

Page-by-page specification of every sidebar menu

Landlord, Tenant, Admin and Manager \| Draft 3, with your decisions applied \| 12 November 2026

Scope: this document describes what belongs on each page, what each button does, and the rules behind it. Colours, fonts and visual styling are deliberately left out for now.

Draft 3 applies the answers you wrote in the Draft 2 decision table and your note on NIN sign-up. Anything still marked \[Proposed\] is my recommendation that you have not confirmed yet; those are listed in the last section.

## What changed in Draft 3

- New section 3: sign-up starts with the NIN, which fetches the user's full name.

- Paid history checks removed everywhere. The revenue effect is explained in section 10.

- Tenant sidebar now includes Maintenance.

- Listings are approved automatically unless the system sees something suspicious. Admin only reviews flagged ones.

- Managers: conversations with tenants are private from the landlord, managers can work for several landlords without anyone seeing the others, and there is no public manager track record.

- Addresses and prices are always shown on listings.

- Saved searches with alerts are now a real feature, not a later idea.

- Landlords choose how rent is collected (annual, bi-annual, quarterly or monthly) with no forced default.

- Admin gains four full pages: Verifications, Payments and Revenue, Audit Log, Platform Settings.

- Rent-financing partners are not planned for now.

## Contents

- 1\. Roles and how they relate

- 2\. Competitor check: what others do and what Lodale does better

- 3\. Sign-up and onboarding (all roles)

- 4\. Part A: Landlord (11 sidebar items)

- 5\. Part B: Tenant (9 sidebar items)

- 6\. Part C: Admin (12 sidebar items)

- 7\. Part D: Manager (proposed sidebar, differences from landlord)

- 8\. Permission summary across roles

- 9\. Rules that apply everywhere

- 10\. Your decisions and how they were applied

# 1. Roles and how they relate

Lodale serves landlords with 1 to 10 units and their tenants in Nigeria. It does the everyday work of rent tracking, maintenance, documents and messaging, and adds one feature competitors lack: both sides can see each other's track record (a trust score) before they commit.

| **Role** | **Who they are**                                   | **What they mainly do**                                                                                      |
|----------|----------------------------------------------------|--------------------------------------------------------------------------------------------------------------|
| Landlord | Owns the property. Pays for the account.           | Lists properties, picks tenants, collects rent, handles maintenance, hires managers.                         |
| Tenant   | Rents a unit, or is searching for one.             | Searches homes, applies, signs the lease, pays rent, reports issues, reviews the landlord.                   |
| Manager  | Runs properties on behalf of a landlord. New role. | Does most landlord tasks, but only on properties the landlord assigns, within permissions the landlord sets. |
| Admin    | Lodale staff.                                      | Verifies identities, approves listings, moderates reviews, handles support, suspends bad actors.             |

The relationships that shape every page:

- A landlord owns properties. Each property has one or more units. Each unit has at most one active tenancy.

- A landlord can assign a property to a manager. The manager then sees that property, its units, tenants, applications, maintenance and money.

- A tenancy links one tenant to one unit under one lease. Rent invoices, receipts, maintenance requests and messages all hang off the tenancy.

- A manager may work for more than one landlord. Each landlord sees only their own properties and data, and never learns which other landlords the manager works for.

- When a tenancy ends, both sides review each other. These reviews feed the trust scores and pass through admin moderation if flagged.

# 2. Competitor check

I researched seven groups of products: Nigerian management apps (OurProperty NG, Porchplus, Dwellrs), tenant-feedback apps (NextTenant, Forems), rent-financing apps (Spleet, Kwaba, Rent Small Small, Moni, ShortRent), and global tools (Buildium, RentRedi, TenantCloud, Avail, TurboTenant). Each sidebar page below ends with a Competitor check note saying what others do and what Lodale does better. Bullets tagged \[From research\] were added or changed because of this work.

> *Limits: I read vendor pages, app store listings, review sites and news articles. I did not open the competitors' actual apps, so layouts are not compared screen by screen. I could not find reliable information on Property360. Some sources are competitor blogs and may be biased. Please try OurProperty NG and Porchplus yourself before locking the design.*

## Nigerian and African products

| **Product**                                                       | **Does well**                                                                                                                  | **Gaps I found**                                                                                                                                                                                                                        |
|-------------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| OurProperty NG                                                    | Automated SMS and email rent reminders, instant digital receipts, tenant and landlord apps, white-label sites, a free tier.    | Aimed at agencies, estates and larger operations. A review notes some tenants and older landlords resist leaving cash and paper, and small landlords may find advanced features costly or unnecessary. I found no two-way track record. |
| Porchplus                                                         | Home search, rent payment, shortlets, artisans, direct messaging with image sharing.                                           | Renter-focused; I found little on landlord back-office tools. Its own release notes admit new features once showed Coming Soon.                                                                                                         |
| Dwellrs                                                           | Verified receipts, quit notices, tenancy agreements. Pitch: eviction cases fail when landlords only have WhatsApp screenshots. | New and small, with very little public feedback yet.                                                                                                                                                                                    |
| NextTenant and Forems                                             | Tenant insights about landlords and properties, chat with verified users, feedback on landlords and listings.                  | Community-style feedback. I found no link to completed, ID-verified leases. NextTenant may charge to unlock contact details.                                                                                                            |
| Rent financing (Spleet, Kwaba, Rent Small Small, Moni, ShortRent) | Tenants pay monthly while landlords receive the year upfront, or by direct debit.                                              | Financing, not management. Reports say subsidising the gap is hard to sustain.                                                                                                                                                          |

## Global products

| **Product**           | **Does well**                                                                                                                  | **Gaps I found**                                                                                            |
|-----------------------|--------------------------------------------------------------------------------------------------------------------------------|-------------------------------------------------------------------------------------------------------------|
| Buildium              | Resident portal: balance, due dates, autopay, maintenance tracking, documents, separate resident app.                          | Built for professional managers; can feel heavy for very small landlords.                                   |
| RentRedi              | Pay Now and AutoPay on the rent due card, reminders before and after the due date, several languages, screening, tenant cards. | Pricing is above average according to one review site; a G2 reviewer wanted a more user-friendly dashboard. |
| TenantCloud           | Lease and notice templates, popular with small landlords.                                                                      | Some reviewers cite slow or complicated payment steps and an inconsistent experience.                       |
| Avail and TurboTenant | Free tiers, simple for do-it-yourself landlords.                                                                               | Avail has no mobile app. TurboTenant lacks accounting and offers email-only support.                        |

## What this means for Lodale

- Correction to the proposal: it says no competitor offers this kind of track record. That is no longer safe to claim. NextTenant and Forems collect feedback on landlords, and Rentrix describes a rating system. Lodale's real edge is narrower and stronger: scores are two-way, tied to a completed and tracked lease, ID-verified through the NIN, collected at the deposit-return step, and portable between landlords. Please update the pitch wording.

- Annual rent is the norm. HausRenta says over 95% of Nigerian landlords require rent upfront as a lump sum, and other sources agree annual payment is standard. So Lodale lets each landlord choose how rent is collected (annual, bi-annual, quarterly or monthly), charts rent both as cash received and as rent earned, and does not plan rent financing for now. It may be considered later.

- Cash and WhatsApp are the incumbent. Because some users resist leaving cash, recording a cash payment must be quick and the tenant must be able to confirm it. Receipts with codes and an Evidence Pack give users a reason to switch.

- Stay simple for 1 to 10 units. Several competitors are criticised as heavy or aimed at agencies, which is the gap your proposal already identified.

- Reliability beats feature count. Porchplus shipped features that said Coming Soon. Lodale should ship fewer features, with every button working.

## Suggested pitch wording

Old claim (no longer safe): no other app lets landlords and tenants check each other's track record.

New wording: On Lodale, every rating comes from a real, completed and ID-verified tenancy, so landlords and tenants can check each other's track record before they commit.

# 3. Sign-up and onboarding (all roles)

Lodale uses the NIN lookup service at the very start of sign-up. The user types their NIN first, and the system fetches only their full name. Everything after this depends on that one step, so every account on Lodale belongs to a real, traceable person.

## The sign-up screens, in order

- Screen 1, who are you: Landlord or Tenant tabs. Managers and invited tenants skip this because their invitation link already sets the role, and it shows who invited them. Admins are invited by an existing admin and also complete the NIN step. \[Proposed\]

- Screen 2, NIN: a single field for the 11-digit NIN and a Continue button. A short note says why: Lodale uses your NIN only to confirm your name, and keeps nothing else from it. The user ticks a consent box and confirms they are 18 or older. \[Proposed\]

- Screen 3, lookup: a loading state while the service is called, then a card showing the full name that came back with the question Is this you?

- Screen 4, confirm: Yes, this is me locks the name and moves on. This is not me stops the process and offers a support link.

- Screen 5, contact details: email, phone number (confirmed with a one-time code) and a password. The name is shown but cannot be edited.

- Screen 6, role details: landlords say roughly how many properties they own (optional). Managers see the landlord's name and the properties offered and press Accept. Tenants see nothing extra here.

- Screen 7, welcome: a Verified badge is shown, the guided tour is offered, and the user lands on their own dashboard.

## What happens when something goes wrong

| **Situation**                                    | **What Lodale does**                                                                                                                                    |
|--------------------------------------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------|
| NIN has the wrong number of digits               | Tell the user immediately on the field, without calling the service.                                                                                    |
| NIN not found                                    | Explain plainly, allow a retry. Count the attempt.                                                                                                      |
| Too many attempts                                | Allow 3 attempts a day, then show a support link. Each lookup costs money and the limit also blocks guessing. \[Proposed numbers\]                      |
| Lookup service is down                           | Save the user's progress, tell them it is a temporary problem on our side, and send an alert when it works again. Nobody gets in unverified.            |
| Name looks wrong                                 | The user taps This is not me and opens a correction request. It goes to the admin Verifications queue (C9).                                             |
| NIN already used for the same role               | Explain that an account already exists and offer sign-in or password recovery. No second account.                                                       |
| User has no NIN (for example a foreign resident) | Offer an alternative ID upload for manual review by admin. The user waits in a Pending state and cannot list, apply or pay until approved. \[Proposed\] |

## What Lodale keeps

- The verified full name, the date it was verified, and the Verified status.

- \[Proposed\] A protected (encrypted) copy of the NIN, used only to stop one person opening duplicate accounts. It is never shown to other users, and admins see only the last four digits.

- The lookup runs once per user. The result is saved and never fetched again, because every lookup costs money (the proposal estimated roughly ₦150 to ₦200).

## How this changes the rest of the product

- Every user shows as Verified from their first day. The label New, ID Verified on a profile now simply means no rental history yet.

- The chip ID Pending in admin User Management now means only awaiting manual review. It should be rare.

- Applications are no longer blocked by missing ID, because everyone has already been verified.

- Settings pages show the verification date and a Request Name Correction link instead of a Verify now button.

- Manager and tenant invitations lead into the same NIN screen, so the person invited is confirmed as a real individual before they can act on anyone's property.

> *Legal point: the NIN is personal data under the Nigeria Data Protection Act 2023, so the consent text and the storage choices above should be confirmed with a Nigerian lawyer before launch.*

# 4. Part A: Landlord

Sidebar order: Dashboard Home, Properties, Tenants, Applications, Maintenance, Finance (Performance Overview, Receipts), Documents, Managers, Chat, Settings, Profile.

Every landlord page shares the same top bar: a greeting or page title, a Take a Tour button (replays the guided walkthrough), a notification bell with an unread count, a messages icon that jumps to Chat, and a green Add New Property button.

## A1. Dashboard Home

**Purpose:** Give the landlord a 10-second answer to: how is my money, and what needs me today?

**What is on the page**

- Greeting with the landlord's first name and the line "Here's what's here..." (time-aware: Good morning, afternoon, evening).

- Four summary cards: Total Properties, Total Tenants, This Month's Rent Received, Total Collected Revenue. Each shows a growth arrow and the change against last month (for example up 12.5%).

- My Properties carousel: large photo of each property with name and a small dot indicator. Arrows or swipe move between properties. Tapping opens that property's detail page.

- Rental Income Overview chart: a solid line for rent collected and a dashed line for rent expected, month by month. A dropdown switches the period (This Year, Last Year, Last 6 Months, Custom).

- \[Proposed\] Needs Attention panel: overdue rent, new applications, open maintenance requests, leases ending in the next 60 days, tenants with ID still pending. Each row is a link straight to the right page.

- \[Proposed\] Recent Activity feed: the latest payments, applications, messages and maintenance updates. Actions taken by a manager show the manager's name.

- \[From research\] Chart toggle: Cash received (when money arrived, so an annual payment spikes one month) or Rent earned (the same rent spread evenly across the year). Shown whenever any unit is on an annual, bi-annual or quarterly plan, because a plain monthly chart would mislead there.

**What the user can do**

- Add New Property (opens the property wizard in A2).

- Switch the chart period, and hover or tap a month to see collected against expected as numbers.

- Tap any card to jump to its page (Total Properties to Properties, Total Tenants to Tenants, Rent Received to Receipts).

- Dismiss or snooze items in Needs Attention.

**Rules, states and edge cases**

- New landlord with nothing yet: show a Getting Started checklist (verify ID, add first property, add first unit, invite first tenant) in place of empty cards.

- Growth arrows are green when up and red when down. If last month was zero, show "New" instead of a percentage.

- All money is formatted in naira with thousands separators. Figures update when a payment is recorded, with no page refresh needed.

- The dashboard totals everything the landlord owns, including properties run by managers.

**Competitor check**

- **Others:** OurProperty NG and Buildium show cash flow and outstanding rent, but are aimed at agencies and professional managers.

- **Lodale:** One screen for 1 to 10 units, with a Needs Attention list and a chart that understands annual rent.

## A2. Properties

**Purpose:** Add, view and manage every property and unit the landlord owns.

**What is on the page**

- Header with the count, a search box (name or address), filters (status, type, city, manager) and a grid or list toggle.

- Property cards: cover photo, name, address, number of units, occupancy (for example 3 of 4 occupied), total monthly rent, assigned manager (if any), and a status chip (Occupied, Partly vacant, Vacant, Draft, Archived).

- Add Property wizard, five steps with a progress bar and Save as Draft at every step: 1) Basics: name, type (flat, duplex, bungalow, commercial), full address with state and LGA, description. 2) Units: for each unit give a name, type, bedrooms, bathrooms, rent amount, payment frequency (annual, bi-annual, quarterly, monthly), service charge and caution deposit. 3) Photos: upload several, drag to reorder, pick a cover. 4) Amenities: generator, borehole, prepaid meter, security, parking, water supply, furnished. 5) Review and submit.

- Property detail page with tabs: Overview, Units, Tenants, Finances, Maintenance, Documents, Listing, Manager.

**What the user can do**

- Edit property or unit details, add or remove units, reorder photos.

- List for Rent: publishes a unit to the Tenant search after an automatic check. Only a listing that looks suspicious waits for an admin (see C4).

- Assign or change a manager from the Manager tab.

- Archive a property (moves it to the Recycle Bin for 30 days). Blocked if any unit has an active tenancy.

- Duplicate a unit to save typing when a building has similar flats.

**Rules, states and edge cases**

- A property needs at least one unit before it can be listed.

- Rent and deposit amounts must be positive numbers. The listing price shown to tenants is the annual figure, with the instalment plan shown beneath.

- Drafts are kept for 30 days and show a Continue button.

- Unit status is automatic: it becomes Occupied when a lease is fully signed and Vacant when a tenancy ends.

- Listing accuracy matters: tenants rate whether the home matched its advertisement, and that rating affects the landlord's score.

- \[From research\] The landlord chooses how rent is collected for each unit: annual, bi-annual, quarterly or monthly. It is a required choice with no automatic default, because not every landlord collects a year upfront. Price and the full address are always shown on a listing.

**Competitor check**

- **Others:** Nigerian tools lean towards estates and agencies; most make you fill everything in before you can save.

- **Lodale:** Save as Draft at every step, unit duplication, and Nigerian amenities (generator, borehole, prepaid meter) as first-class fields.

## A3. Tenants

**Purpose:** One place to see who lives where, who has paid, and who is reliable.

**What is on the page**

- Search box and filters: property, unit, rent status (Paid, Due soon, Overdue, Part-paid), lease status (Active, Ending soon, Ended).

- Table: tenant name and photo, property and unit, lease start and end, rent status chip, balance owed, trust score (stars), verification chip (ID Verified or ID Pending), and a row menu.

- Tenant profile page with tabs: Overview, Payments (full ledger), Lease, Maintenance, Messages, Reviews.

- Summary strip above the table: total tenants, number overdue, total owed.

**What the user can do**

- Invite Tenant: enter name and phone or email, choose property and unit, set rent and lease dates. The tenant gets an invitation, creates an account (or links an existing one) and the lease is generated in Documents.

- Send Reminder to one tenant, or select several overdue tenants and send in bulk.

- All rent and tenancy fees are paid online through Lodale (Paystack checkout). Offline or cash payment recording is disabled; Lodale deducts a 3% platform fee from rent collected before payout to the landlord's bank account, and landlords must accept the session fee disclosure at `/fee-disclosure` upon sign-in.

- Message tenant (opens Chat), view lease, add a private note.

- End Tenancy: starts the move-out flow (inspection checklist, deposit calculation, deposit return, then the mutual review).

- \[From research\] Notices: generate notices from templates (rent increase, notice to quit) with the state's required wording. Needs legal review before launch.

- \[From research\] Export Evidence Pack: ledger, receipts, signed lease and messages in one PDF for disputes.

**Rules, states and edge cases**

- Landlord's private notes are never shown to the tenant or to other landlords.

- A tenant with a New, ID Verified label is shown as new, never as a warning.

- Ending a tenancy is blocked until outstanding invoices are settled or explicitly waived with a reason.

- Review at the end is required to mark the deposit step complete, as in the proposal. The review prompt asks for payment reliability, property condition at move-out, a short written review, and a would-rent-again yes or no.

- \[From research\] Dwellrs argues that eviction cases fail when landlords only hold WhatsApp screenshots. Evidence Pack and receipt codes are our answer.

**Competitor check**

- **Others:** RentRedi has tenant cards and screening; TenantCloud users like its notice templates; Dwellrs is built around proof for eviction cases.

- **Lodale:** One tenant record joining ledger, lease, messages and score, plus an Evidence Pack and notice templates.

## A4. Applications

**Purpose:** Review who wants to rent each vacant unit and choose with confidence.

**What is on the page**

- A pipeline with columns or tabs: New, Under Review, Shortlisted, Approved, Rejected. A filter by property and unit.

- Application cards: applicant name and photo, unit applied for, date, ID status, and trust score or the label New, ID Verified.

- Application detail: applicant profile, employment and income details, guarantor details, uploaded documents, desired move-in date, the applicant's message, and the trust summary (stars plus a short summary).

- Full track record, free: the trust summary plus the written reviews from past landlords, so the landlord does not have to phone anyone.

**What the user can do**

- Approve: creates a draft lease for the unit and notifies the applicant. Other applicants for that unit are asked to wait.

- Reject: pick a reason (optional) and send a courteous template message.

- Request More Info, Shortlist, Message applicant, Schedule viewing (date and time proposal).

- Compare: tick up to three applicants to see them side by side.

- \[From research\] Request Guarantor Confirmation: the guarantor gets a link to confirm identity and consent.

**Rules, states and edge cases**

- Approving one applicant never silently rejects others. The landlord chooses when to close the rest.

- Written reviews of an applicant are visible only to a landlord who has received that applicant's application, and only reviews from completed leases appear. This limits misuse of personal data.

- Applicants with no history are labelled new. The landlord can still ask for the usual proof of employment or a guarantor.

- A manager can handle applications only if the landlord has given that permission.

**Competitor check**

- **Others:** RentRedi offers prequalification, tenant cards and paid screening reports. In Nigeria, checking an applicant usually means phoning a former landlord.

- **Lodale:** Applicants arrive ID-verified from sign-up through the NIN and, over time, with a portable score. The score and written reviews are free to see.

## A5. Maintenance

**Purpose:** Track every repair from report to resolution, and show tenants the landlord is responsive.

**What is on the page**

- Board view (New, Acknowledged, Assigned, In Progress, Resolved) and list view, with filters for property, category, priority and assignee.

- Request cards: title, unit, category (plumbing, electrical, generator, borehole, roofing, security, other), priority (Low, Normal, Urgent), photos, age of request.

- Request detail: description, photos or video, a status timeline, an internal-or-tenant-visible comment thread, cost field, assignee.

- Recurring Services tab: scheduled reminders for generator servicing, borehole maintenance and prepaid meter top-ups, with next-due dates.

- Response metrics: average time to acknowledge and time to resolve (these feed the landlord's score).

**What the user can do**

- Acknowledge a request (starts the response clock), set priority, assign to a manager, caretaker or outside vendor, and add the cost.

- Update status and add comments. Tenants are notified of each change.

- Mark Resolved. The tenant is asked to confirm. If they do not respond within 7 days it closes automatically.

- Create a request on behalf of a tenant, and set up or pause a recurring service.

**Rules, states and edge cases**

- Urgent requests (no water, no power, security) show a red marker and trigger an immediate notification.

- A tenant can reopen a request within 7 days if the fix did not hold.

- Costs recorded here appear as expenses in Performance Overview.

**Competitor check**

- **Others:** Buildium and TenantCloud users find request tracking easy; Porchplus adds an artisan marketplace.

- **Lodale:** The same tracking, plus recurring Nigerian services (generator, borehole, meter) and a response-time record that feeds the landlord's score.

## A6. Finance: Performance Overview

**Purpose:** Answer: is this portfolio making money, and where is it leaking?

**What is on the page**

- Filters: period, property, manager.

- KPI row: rent collected, rent expected, collection rate, outstanding and overdue amount, occupancy rate, vacancy loss, maintenance expenses, net income.

- Charts: collected against expected by month; income by property (bars); overdue ageing (0 to 7, 8 to 30, over 30 days); occupancy trend.

- Property league table: each property with income, collection rate, occupancy and open issues.

**What the user can do**

- Change the period, drill into a property or a manager's portfolio.

- Export the report as PDF or CSV.

- Click an overdue bar to see which tenants make it up and send reminders.

**Rules, states and edge cases**

- Money figures only count confirmed payments. Pending bank transfers show separately.

- Managers see this page only for their own properties, and only if the landlord enables finance visibility.

**Competitor check**

- **Others:** OurProperty NG and Buildium report income and arrears; reviewers say advanced analytics trail enterprise tools.

- **Lodale:** Small-landlord reports that answer three questions: what came in, who owes, what is empty. Annual-rent aware.

## A7. Finance: Receipts

**Purpose:** Everything that was billed and everything that was paid, with proof.

**What is on the page**

- Two tabs: Invoices and Receipts. Filters for tenant, property, type (rent, service charge, deposit, other), status and date range.

- Invoice list: number, tenant, unit, amount, due date, status (Draft, Sent, Paid, Part-paid, Overdue, Void).

- Receipt list: number, tenant, amount, method (card, transfer, cash), date, and the person who recorded it.

- Generate Invoice form: choose tenant, add line items (description and amount), due date, a note, and preview.

- \[From research\] Every receipt carries a unique code and QR. Anyone can scan it to confirm the receipt is genuine.

**What the user can do**

- Generate Invoice, then Send by email, SMS or a shareable link.

- Record Payment against an invoice: partial or full, method, reference number, proof upload. A receipt is produced automatically.

- Download PDF, resend, print, and export a list as CSV.

- Void an invoice (reason required). Voided items stay visible, marked void, and are never deleted.

- \[From research\] Record cash payment: the tenant gets a request to confirm it. Cash is common, so the flow must take under 30 seconds.

**Rules, states and edge cases**

- Receipt numbers are sequential and cannot be edited, for audit purposes.

- When online payment is switched on, tenant payments through the gateway mark the invoice paid automatically.

- Part payments reduce the balance and keep the invoice open.

- \[From research\] Offline payments are labelled Confirmed by tenant or Recorded by landlord only.

**Competitor check**

- **Others:** OurProperty NG issues instant digital receipts; Dwellrs sells verified receipts as court evidence.

- **Lodale:** Receipts with a code anyone can verify, and cash payments that the tenant confirms.

## A8. Documents

**Purpose:** A safe, searchable home for leases and property paperwork.

**What is on the page**

- Tabs: Leases, Inspection Reports, Other Documents.

- Lease list: property and unit, tenant, status (Draft, Sent for Signature, Signed by Tenant, Fully Signed, Expired, Terminated), start and end dates, expiry flag if within 60 days.

- Lease viewer with the full text, signature trail (who signed, when, from which device) and download button.

- Upload area for other files such as tenant ID copies, tenancy agreements from before Lodale, and inspection photos.

**What the user can do**

- Create Lease from a template: unit, tenant, rent, deposit, dates and clauses are filled in automatically. Preview before sending.

- Send for e-signature to the tenant, and sign as landlord.

- Renew a lease (copies terms and lets the landlord change rent), and terminate with a reason.

- Upload, rename, share with a tenant, download, and delete (to Recycle Bin).

**Rules, states and edge cases**

- A fully signed lease is locked. Changes need an addendum that both sides sign.

- Move-in and move-out inspection reports are attached to the tenancy.

- The landlord receives an alert 90 and 30 days before a lease ends.

**Competitor check**

- **Others:** RentRedi stores leases with e-signature; TenantCloud users choose it partly for lease and notice templates.

- **Lodale:** Lease and notice templates (legal review needed before launch), a full signature trail, and automatic expiry alerts.

## A9. Managers

**Purpose:** Let the landlord delegate day-to-day work without losing control. \[Proposed\]

**What is on the page**

- List of managers: name, photo, phone and email, number of assigned properties, status (Invited, Active, Suspended), last active.

- Add Manager form: name, email or phone, properties to assign (multi-select), and a permission checklist.

- Manager detail page with tabs: Assigned Properties, Permissions, Activity Log, Performance.

**What the user can do**

- Add Manager sends an invitation. The manager signs up, verifies their ID, and accepts.

- Assign or unassign properties at any time.

- Edit permissions (see Part D for the list and defaults).

- Suspend or remove a manager. Their access ends immediately but their past activity stays in the log.

**Rules, states and edge cases**

- Landlord-only: managers cannot see this page or add other managers.

- Removing a manager with open maintenance requests prompts the landlord to reassign them.

- Every manager action on money, leases or tenants is written to the activity log. The log records actions, not message content.

- A manager may work for several landlords. A landlord never sees which other landlords a manager works for, and the Performance tab shows only data from this landlord's properties.

- \[Proposed\] Exclusive manager switch: a landlord who wants a manager to work only for them can turn it on. The manager then cannot accept other invitations while linked.

**Competitor check**

- **Others:** OurProperty NG lets companies assign landlords and managers; TenantCloud users value its owner and manager interaction.

- **Lodale:** Landlord-set permissions, approval requests and a visible activity log, so delegating does not mean losing control.

## A10. Chat

**Purpose:** All conversations in one place, replacing scattered WhatsApp threads.

**What is on the page**

- Two-pane layout. Left: conversation list grouped by Tenants, Applicants, Managers and Support, with search and unread badges. Right: the message thread.

- Each thread shows a context chip (for example Unit 2B, Rent invoice 0042) so everyone knows what the chat is about.

- Message box with text, attachments (image, PDF) and emoji. Delivery and read ticks.

**What the user can do**

- Start a new chat with any tenant, applicant or manager linked to the landlord.

- Attach a document from Documents or an invoice from Receipts.

- Mute a conversation, search within one, and report a message to admin.

**Rules, states and edge cases**

- Conversations between a manager and a tenant are private to those two. The landlord cannot read them. The landlord sees only response times and the manager's action log. A tenant can choose Add Landlord to this chat if they want the landlord included.

- Users can only message people they have a real link with (application, tenancy, or management).

- Notifications go through the bell and, if enabled, SMS or email.

- \[From research\] Every new message can also trigger a WhatsApp or SMS alert, because many users will not open the app to check.

**Competitor check**

- **Others:** Porchplus offers direct messaging with image sharing, but most Nigerians still coordinate on WhatsApp.

- **Lodale:** In-app chat tied to a unit or request, with WhatsApp or SMS alerts so messages are not missed.

## A11. Settings

**Purpose:** Control account, notifications, rent rules and payouts.

**What is on the page**

- Tabs: Account, Verification, Notifications, Rent Rules, Payouts, Invoice Branding, Appearance, Privacy and Data.

- Account: name, phone, email, password, two-factor sign-in.

- Verification: shows Verified through NIN with the date. The name came from the NIN lookup and is locked. A Request Name Correction link opens a support request.

- Notifications: choose in-app, email, SMS or WhatsApp for each event, and set reminder timing (for example 7 and 1 day before rent is due).

- Rent Rules: default due day, grace period, late fee (optional).

- Payouts: bank account where online rent payments are sent.

- Invoice Branding: logo, signature image, footer text.

**What the user can do**

- Edit and save each tab separately, with a clear Saved message.

- Switch light or dark appearance.

- Download my data, and delete my account.

**Rules, states and edge cases**

- Changing a bank account requires re-entering the password and sends a confirmation to the old contact details.

- Deleting an account is blocked while there are active tenancies.

- The NIN lookup happens once, at sign-up, and is not repeated, because each lookup costs money.

**Competitor check**

- **Others:** RentRedi offers several languages and reminder rules; OurProperty NG sends SMS and email alerts.

- **Lodale:** Reminder timing, grace period and late fee in one place, plus WhatsApp. Pidgin, Hausa, Yoruba or Igbo could follow later.

## A12. Profile (bottom of sidebar)

**Purpose:** The face other users see, including the landlord's track record.

**What is on the page**

- Photo, name, Verified badge, member since, number of properties.

- Landlord and Property Score: stars plus a short summary. Underlying categories: maintenance responsiveness, deposit fairness, listing accuracy.

- Reviews from past tenants, newest first, each with a date and a Respond button.

- Preview as tenant sees it.

**What the user can do**

- Edit photo, display name and short bio.

- Reply once, publicly, to a review. Flag a review to admin Review Moderation.

**Rules, states and edge cases**

- A landlord with no completed leases shows New, ID Verified, never an empty or negative score.

- A review can only exist for a lease that was tracked in Lodale and has ended. One review per side per lease.

**Competitor check**

- **Others:** NextTenant and Forems gather tenant feedback on landlords. I found no sign that reviews are tied to completed, ID-verified leases.

- **Lodale:** A score built only from completed, ID-verified leases, with a right to reply.

# 5. Part B: Tenant

Sidebar order: Dashboard, Search, Applications, Documents, Maintenance, Chat, Receipts, Settings, Profile. The sidebar uses the same design as the landlord's. The top bar shows today's date, notification bell, messages icon and profile icon.

> *Decided: Maintenance is now part of the tenant sidebar, between Documents and Chat.*

## B1. Dashboard

**Purpose:** Show the tenant, at a glance, what they owe, when, and how their home is doing.

**What is on the page**

- Greeting with first name, and the line "Here's a quick summary of your tenancy and payments."

- Four cards: Balance, Next Rent Due, Recent Payments, My Lease. Each is explained below.

- Balance card: changes colour and message by state (all caught up, due in 5 days, overdue by 3 days) and carries a Pay Now button. Tapping opens a breakdown (rent, service charge, other).

- Next Rent Due card: amount, due date, and a countdown (in 23 days). Shows the instalment schedule when rent is paid in parts.

- Recent Payments card: last amount, date, status chip (Confirmed, Pending, Failed), a Download Receipt link and a small trend line.

- My Lease card: days left, a progress bar, and a Renew button that appears about 90 days before the end.

- My Tenancy panel: property photo, name, Active badge, address, unit, type, lease start and end, and View All.

- Need to make a payment? panel with a large Make Payment button.

- Quick Actions: Report an Issue, View Lease, Download Latest Receipt, Message Landlord, Request Move-Out.

- \[Proposed\] A small chip by the greeting showing the tenant's own reliability score, or New, ID Verified.

**What the user can do**

- Pay now or Make Payment (opens the payment flow in B7).

- View upcoming rent schedule and set payment reminders.

- Open any card to jump to the relevant page.

**Rules, states and edge cases**

- Tenant with no tenancy yet: replace the cards with a friendly Find your next home panel and a Search button.

- A tenant with several tenancies sees a switcher on the tenancy panel.

- The balance shown must equal the sum of unpaid invoices exactly. Any mismatch is a bug, not a display choice.

- If a payment fails, show the reason in plain language and a Try Again button, never a database message.

**Competitor check**

- **Others:** RentRedi puts Pay Now and AutoPay on the rent card; Buildium shows balance and due dates.

- **Lodale:** The same actions, plus lease days left, a trust chip, and awareness of annual rent.

## B2. Search

**Purpose:** Find a home, filter it sensibly, and save the ones worth a second look.

**What is on the page**

- Search bar (area, street or landmark), then filters: state and LGA, price range, bedrooms, property type, and amenities (generator, borehole, security, prepaid meter, furnished). Sort by newest, price low to high, price high to low.

- Three tabs: Results, Saved and Saved Searches.

- Result cards: photo carousel, price per year with instalment option, location, bedrooms and bathrooms, landlord Verified badge and score, and a heart icon to save.

- Listing detail page: full gallery, description, amenities, price breakdown (rent, service charge, caution deposit), map area, landlord card with score and recent reviews, similar listings.

- Saved tab: all favourite homes as cards with a note field, a price-change alert, and compare (up to three side by side).

- Saved Searches tab: each saved search shows its name, a summary of its filters, the number of new matches, an alerts on or off switch, and Edit, Pause and Delete buttons.

**What the user can do**

- Tap the heart to save or unsave. Saved homes sync across devices.

- Apply (starts the application form), Message Landlord, Request Viewing, Share the listing, Report listing.

- Save Search: after setting filters, tap Save Search, name it, and choose how to be alerted (in-app, email, SMS or WhatsApp) and how often (instantly or a daily digest).

**Rules, states and edge cases**

- Only approved listings that are not yet rented are shown. Approval is automatic unless a listing looks suspicious (see C4).

- If a saved home is rented or taken down, it stays in Saved with a Not available label.

- Landlord scores shown here are the same ones landlords see about themselves.

- Price and the full address are always shown on a listing, because they drive a tenant's decision. The map pin is exact.

- An alert fires only for newly approved listings that match every filter of that saved search. Each alert shows photo, price and address with Save and Apply buttons. \[Proposed limits: up to 10 saved searches per tenant, and a search with no activity for 60 days is paused with a reminder.\]

- \[From research\] Messaging a landlord is free. No paywall on contact details.

**Competitor check**

- **Others:** Porchplus and Forems offer search (Forems adds AI search and virtual tours). NextTenant offers tenant insights, with some features behind in-app purchases.

- **Lodale:** Every listing shows a verified landlord badge and score, and messaging a landlord stays free.

## B3. Applications

**Purpose:** Track every home the tenant has applied for, and finish the journey to a signed lease.

**What is on the page**

- Tabs: Drafts, Submitted, Approved, Rejected.

- Application cards: home photo, address, rent, date, and a status timeline (Submitted, Viewed, Under Review, Decision).

- Application form, five steps with autosave: personal details (prefilled from Profile), employment and income, guarantor, documents upload, move-in date and message.

**What the user can do**

- Continue a draft, withdraw a submitted application, message the landlord.

- On approval: Accept and Sign Lease, which opens the lease in Documents, then Pay Deposit.

- Re-use details from an earlier application.

**Rules, states and edge cases**

- Every tenant is already ID-verified at sign-up, so only an incomplete form can block an application. A tenant under manual ID review (see C9) cannot apply until approved.

- Rejections show the landlord's reason only if the landlord chose to give one.

- An approved offer expires after a set period (default 72 hours) if not accepted. \[Proposed\]

**Competitor check**

- **Others:** I found little on application tracking in Nigerian apps; most focus on search and payment.

- **Lodale:** A clear status timeline from submitted to signed lease.

## B4. Documents

**Purpose:** Everything the tenant needs to prove their tenancy, in one place.

**What is on the page**

- Sections: Lease, Inspection Reports, My Uploads.

- Lease card showing status, dates, and a Sign button if the tenant's signature is pending.

- Move-in and move-out inspection reports with photos.

- Uploaded items: ID, proof of employment, guarantor forms.

**What the user can do**

- View, download and sign.

- Upload a document and choose whether it can be reused in applications.

**Rules, states and edge cases**

- The tenant cannot edit or delete a signed lease.

- Uploaded files are visible only to the tenant and to landlords the tenant has applied to.

**Competitor check**

- **Others:** Buildium and RentRedi keep leases and documents in the portal.

- **Lodale:** The same, plus uploads the tenant can reuse in future applications.

## B5. Maintenance

**Purpose:** Let tenants report and follow repairs.

**What is on the page**

- List of the tenant's requests with status chips, and a New Request button.

- New request form: category, description, photos or video, urgency.

- Request detail: status timeline, comments, and a Confirm Resolved button.

**What the user can do**

- Submit, comment, add photos, confirm resolved, reopen within 7 days.

**Rules, states and edge cases**

- Response time feeds the landlord's score, so every status change is time-stamped.

**Competitor check**

- **Others:** Buildium users find maintenance tracking easy; Porchplus lists artisans.

- **Lodale:** Photos, a timeline, and tenant confirmation, with timing that feeds the landlord's score.

## B6. Chat

**Purpose:** Talk to landlords, managers and support without leaving the app.

**What is on the page**

- Same two-pane layout as the landlord's Chat, grouped by Landlords, Managers and Support.

- Each thread carries a context chip, such as the listing or maintenance request it concerns.

**What the user can do**

- Start a chat from a listing, an application or a tenancy, attach photos and files, mute a thread, report a message.

**Rules, states and edge cases**

- Tenants can only start a chat with a landlord after viewing or applying for a listing, to prevent spam.

**Competitor check**

- **Others:** Porchplus has direct messaging with image sharing.

- **Lodale:** Context chips and WhatsApp or SMS alerts.

## B7. Receipts

**Purpose:** Pay what is due and keep proof of everything paid.

**What is on the page**

- Summary strip: total outstanding and next due date.

- Two tabs: To Pay (open invoices, each with a Pay Now button) and Paid (receipts).

- Receipt rows: number, description, amount, method, date, Download.

- Payment flow: select invoices, review amount, choose method (card, bank transfer, USSD via the payment partner), confirm, then a success screen with the receipt.

- \[From research\] Bank transfer shows a dedicated account number for the tenancy, so the transfer matches the invoice automatically. \[Proposed\]

**What the user can do**

- Pay one or several invoices, download or share a receipt, and dispute an invoice with a reason.

**Rules, states and edge cases**

- Receipts are generated automatically on confirmed payment.

- Failed or pending payments show clearly, with the next step. Money is never shown as paid until confirmed.

- Invoices are marked paid only after verified payment confirmation.

**Competitor check**

- **Others:** RentRedi accepts bank, card and cash; OurProperty NG issues instant digital receipts. Some reviewers of other tools call payment steps slow or complicated.

- **Lodale:** Pay in a few taps, bank transfers matched automatically, receipts instantly.

## B8. Settings

**Purpose:** Account, notifications, and payment preferences.

**What is on the page**

- Tabs: Account, Verification, Notifications, Payment methods, Appearance, Privacy and Data.

- Verification: shows Verified through NIN with the date. The name is locked, and Request Name Correction opens a support request.

- Notifications: choose channels and rent reminder timing.

**What the user can do**

- Edit details, change password, enable two-factor sign-in, add or remove saved payment methods, toggle dark mode, download data, delete account.

**Rules, states and edge cases**

- Deleting an account is blocked while a tenancy is active.

- Card details are never stored by Lodale; the payment partner holds them.

**Competitor check**

- **Others:** RentRedi shows its tenant app in other languages to help people pay correctly.

- **Lodale:** Keep settings short; languages beyond English can follow later.

## B9. Profile (bottom of sidebar)

**Purpose:** The tenant's rental passport.

**What is on the page**

- Photo, name, Verified badge, member since.

- Tenant Reliability Score: stars plus summary, built from on-time payments, property condition at move-out, past-landlord reviews and would-rent-again.

- Rental history with dates and landlords, and written reviews received.

- Saved employment and guarantor details for one-tap reuse in applications.

**What the user can do**

- Edit details and photo, preview how landlords see the profile, reply to a review once, flag a review.

**Rules, states and edge cases**

- A tenant with no history shows New, ID Verified.

- Scores are shown to landlords only when the tenant has applied to them.

**Competitor check**

- **Others:** I found nothing that gives a tenant a portable rental record built from verified leases. Rent-financing apps do build payment history on their own platforms.

- **Lodale:** A rental passport any landlord can read once the tenant applies.

# 6. Part C: Admin

Sidebar order: Dashboard Overview. Group Safety and Management: User Management, Verifications, Listings, Property Requests, Review Moderation, Support Messages, Recycle Bin / Trash. Group Business and System: Payments and Revenue, Audit Log, Platform Settings. Then My Profile. The footer holds the admin's name and role, a dark mode toggle, Return to Public Site and Sign Out.

Admin rules that apply to every page: every action is recorded in an audit log with who, what, when and the reason. Destructive actions need a reason and a confirmation. Admins never edit the text of a user's review or message.

## C1. Dashboard Overview

**Purpose:** A daily command centre for the people running Lodale.

**What is on the page**

- KPI cards: total users split by role, new sign-ups this week, pending ID verifications, live listings, pending property requests, flagged reviews, open support messages.

- Charts: sign-ups over time, listings by city, verification approvals against rejections.

- Money cards: payment volume and failed payments, plus platform income once a revenue stream is live.

- Health strip: status of the identity verification service and the payment partner.

- To-Do queue with counts that link to the right page.

**What the user can do**

- Click any card or queue item to jump to its page. Filter charts by period.

**Rules, states and edge cases**

- Numbers with a red badge are items waiting on an admin.

- If the verification or payment partner is down, show a banner so admins know why users are stuck.

**Competitor check**

- **Others:** Admin panels are internal, so competitors' versions are not visible in public sources.

- **Lodale:** This part comes from experience, not a competitor comparison. Treat it as a proposal.

## C2. User Management

**Purpose:** Find any user, inspect them, and act on problems.

**What is on the page**

- Heading "User Management" with the line "View all registered users, inspect profiles, suspend/activate, or delete accounts." (Remove the stray "1." in front of the title.)

- Search by name or email, and filters for role (Landlord, Tenant, Manager, Admin) and status (Active, Suspended, Deactivated). \[Proposed\] add a verification filter.

- Table with dark header: User (name and email), Role chip, Verifications chips (ID Pending or ID Verified, Email Verified), Status dot, and Actions (View Profile, Suspend, trash icon).

- View Profile opens a side panel: contact details, verification documents, properties and tenancies, activity, reviews given and received, and reports against the user.

**What the user can do**

- Open the user's verification case (see C9) when they are under manual review.

- Suspend: pick a reason and duration, and the user is told. Reactivate later.

- Delete: sends the account to the Recycle Bin (soft delete) after a confirmation that names the user.

- Reset a user's password link, and resend the verification email.

- \[Proposed\] Pagination, sortable columns, and bulk actions.

**Rules, states and edge cases**

- A user with an active tenancy or lease cannot be deleted. Suspend instead.

- Admins cannot suspend or delete themselves or the last remaining admin.

- Suspended users cannot sign in, and their listings are paused.

- \[From research\] Because the NIN is checked at sign-up, the chip ID Pending now means only awaiting manual review (a lookup failure, a name correction or a foreign ID). It should be rare.

## C3. Listings

**Purpose:** Oversee every home on the public site.

**What is on the page**

- Table: cover thumbnail, property and unit, landlord, city, rent, status (Pending, Live, Paused, Rejected, Rented), date listed, number of reports.

- Filters: status, city, landlord, reported only.

- Listing detail with the public view and an admin side panel.

**What the user can do**

- Pause or take down a listing with a reason shown to the landlord.

- Feature a listing \[Proposed\]. Open the landlord's profile. Review reports.

**Rules, states and edge cases**

- Taking down a listing does not cancel tenancies already in progress.

- Repeated takedowns against one landlord raise a flag for review.

- \[From research\] Each listing carries fraud signals (reused photos, rent far below the area average, address already listed, unverified landlord). The same signals decide whether it is auto-approved or sent to Property Requests.

## C4. Property Requests

**Purpose:** Review only the listings that the automatic check flags as suspicious. Everything else is approved automatically.

**What is on the page**

- A strip at the top: approved automatically today, flagged for review, approved after review, rejected.

- Queue of flagged requests only, oldest first. Each has a Why Flagged chip: unverified landlord, rent far below area average, reused photos, address already listed by someone else, banned words, or past takedowns on that landlord.

- Request detail: property information, photos, ownership proof if supplied, landlord verification status, takedown history, and the full list of reasons it was flagged.

- Rules tab: the thresholds that decide auto-approval, shown read-only here and edited in Platform Settings (C12).

**What the user can do**

- Approve (publishes), Request Changes (with notes the landlord sees), or Reject (with a reason).

- Mark a flag as a false alarm, which feeds back into improving the rules.

- \[Proposed\] Spot-check: open a random sample of auto-approved listings to confirm the rules are working.

- \[Proposed\] Pause auto-approval with one click if a wave of scam listings appears. Everything then waits in the queue.

**Rules, states and edge cases**

- A listing from a landlord who is not ID-verified is never auto-approved.

- The landlord sees Live straight away when auto-approved, and Under Review when flagged, with an estimated wait.

- Every automatic decision is written to the Audit Log (C11) with the rules that fired.

- Target response time for flagged items is shown, and overdue ones are highlighted.

**Competitor check**

- **Others:** ShortRent says every property and landlord is vetted before going live.

- **Lodale:** Same promise, kept fast: automatic approval, with a human look only at suspicious listings.

## C5. Recycle Bin / Trash

**Purpose:** A safety net for deletions.

**What is on the page**

- Tabs: Users, Properties, Listings, Documents.

- Rows show what was deleted, who deleted it, when, and days left before it is purged (30 by default).

**What the user can do**

- Restore an item with everything linked to it.

- Delete Permanently, which needs the admin to type DELETE and give a reason.

**Rules, states and edge cases**

- Items purge automatically after the retention period.

- Financial records (invoices, receipts) are never purged from the system, even if the user is.

## C6. Review Moderation

**Purpose:** Protect the trust score from fake or abusive reviews.

**What is on the page**

- Queue of flagged reviews with reporter, reason, date and severity.

- Review detail: the review text and ratings, the lease it belongs to as proof it is genuine, both parties' profiles, and the report reason.

**What the user can do**

- Keep (dismiss the flag), Hide (remove from public view and from the score), Request Evidence from either side, Warn the author, or Escalate.

**Rules, states and edge cases**

- Admins never edit review text. They keep or hide it.

- Both parties are told the outcome. Decisions are logged and can be appealed once.

- Only reviews tied to a completed lease can exist, so any review without one is hidden automatically.

**Competitor check**

- **Others:** NextTenant and Forems feedback is community-style.

- **Lodale:** Moderation is easier for us because every review is tied to a completed lease.

## C7. Support Messages

**Purpose:** Handle questions and problems from all roles.

**What is on the page**

- Inbox with filters: status (Open, Pending, Resolved), role of sender, priority, assignee.

- Thread view with the sender's role and account snapshot on the side.

- Reply box with saved replies and an internal note tab.

**What the user can do**

- Reply, assign to another admin, set priority, resolve, reopen, and jump to the user's profile.

**Rules, states and edge cases**

- Internal notes are never visible to users.

- Tickets about payments or safety are marked urgent automatically.

## C8. My Profile

**Purpose:** The admin's own account and security.

**What is on the page**

- Name, photo, role, email, password change, two-factor sign-in (required), active sessions, and recent activity.

**What the user can do**

- Update details, sign out other sessions, and manage notification preferences.

**Rules, states and edge cases**

- Two-factor sign-in cannot be turned off for admins.

## C9. Verifications

**Purpose:** Settle the few identity cases the NIN lookup could not.

**What is on the page**

- Tabs: Lookup Failed, Name Corrections, Alternative ID, Rejected.

- Each case shows the user, role, reason, attempts used, and date opened.

- Case detail: the name the NIN service returned, what the user says is wrong, any uploaded alternative ID, and the history of the case. The NIN appears as the last four digits only.

**What the user can do**

- Approve (the user becomes Verified), Reject with a reason the user sees, Request More Information, or Allow One More Lookup Attempt.

- Escalate to a senior admin.

**Rules, states and edge cases**

- Admins can never read a full NIN, and can change a verified name only by approving a correction case.

- \[Proposed\] Target of 48 hours for each case, with overdue cases highlighted.

- A manually approved user shows as Verified to everyone else. Only admins can see that it was a manual approval.

## C10. Payments and Revenue

**Purpose:** See the money that moves through Lodale, and any income Lodale earns.

**What is on the page**

- Cards: payment volume, success rate, failed payments, pending bank transfers, refunds, disputes.

- Transactions table: reference, payer, landlord, amount, method, status, date, and the payment partner's reference.

- Payouts: money sent on to landlords, with status and date.

- Platform income: shows zero until a revenue stream is switched on (see the revenue decision in section 10).

**What the user can do**

- Open a transaction, flag a dispute, request a refund with a reason, and export to CSV.

- Reconcile against the payment partner's report and mark mismatches.

**Rules, states and edge cases**

- Admins see amounts and references, never card details.

- \[Proposed\] A refund needs a second admin to approve.

- Failed payments show a plain reason so support can help the user quickly.

## C11. Audit Log

**Purpose:** A permanent record of every sensitive action on the platform.

**What is on the page**

- Table: time, who (admin, user or system), role, action, target, reason, device and place, outcome.

- Filters for who, action type, date range and target. A detail panel shows the value before and after the change.

**What the user can do**

- Search, filter and export. Jump from an entry to the user, listing or payment it concerns.

**Rules, states and edge cases**

- Entries cannot be edited or deleted by anyone.

- Automatic decisions (for example auto-approved listings) are logged as System, with the rules that fired.

- Opening and exporting the audit log is itself logged. \[Proposed\] Only senior admins can see it.

## C12. Platform Settings

**Purpose:** Control the rules the whole platform runs on.

**What is on the page**

- Tabs: Auto-Approval Rules, Verification, Payment Partner, Fees and Plans, Notification Templates (email, SMS, WhatsApp wording), Legal Text (terms, privacy policy, notice templates), Admin Roles and Permissions, Site Notices.

- Verification tab: NIN lookup attempts per day and the alternative ID policy.

- Fees and Plans: empty until the revenue model is chosen.

**What the user can do**

- Edit a setting, preview, add a reason, and publish. Every setting keeps its version history and can be rolled back.

- Post a site-wide notice, such as planned downtime.

**Rules, states and edge cases**

- Every change is written to the Audit Log.

- \[Proposed\] Risky changes (payment partner, auto-approval rules, legal text) need a second admin to approve.

- Changes to legal text notify users and may ask for fresh consent.

# 7. Part D: Manager

> *You have not designed the manager screens yet, so this part is my proposal. A manager works like a landlord but only for the properties a landlord assigns, within permissions the landlord sets. Please confirm the sidebar and the permission defaults.*

## D0. How a manager works

- Onboarding: the landlord adds the manager on the Managers page, chooses properties and permissions, and the manager gets an invitation. The manager follows the link, enters their NIN first like every user, and accepts.

- Scope: everything the manager sees is limited to assigned properties. If assigned by more than one landlord, a landlord switcher at the top lets them change context, and nothing mixes between landlords.

- A banner under the title always says whose properties they are working on, for example "Managing for Mr. Adeyemi".

- Locked actions: anything the landlord has not permitted shows a lock icon and a Request Approval button. The landlord gets the request and can approve once or grant it permanently.

- Transparency: every manager action on money, leases, tenants and requests is recorded and visible to the landlord in the manager's Activity Log. Message content is not part of that log.

- Privacy between landlords: a landlord never sees which other landlords a manager works for. Data from different landlords never mixes.

- Privacy with tenants: conversations between a manager and a tenant are private to those two (see D8).

## Proposed manager sidebar

Dashboard, Properties, Tenants, Applications, Maintenance, Finance (Performance Overview, Receipts), Documents, Chat, Settings, Profile. It is the landlord sidebar without Managers.

## Default permissions the landlord can toggle

A manager can do only what the landlord has granted. The defaults below are a starting point that the landlord can change before sending the invitation or at any time after.

| **Permission**                              | **Default** | **Notes**                  |
|---------------------------------------------|-------------|----------------------------|
| View assigned properties, units and tenants | On          | Always on                  |
| Edit property and unit details              | On          | Cannot delete a property   |
| Create and publish listings                 | Off         | Landlord enables           |
| Review and shortlist applications           | On          | Cannot approve             |
| Approve or reject applications              | Off         | Landlord enables           |
| Handle maintenance and assign vendors       | On          | Cost limit set by landlord |
| Generate invoices and record payments       | On          | Cannot void receipts       |
| See income totals and Performance Overview  | Off         | Landlord enables           |
| Create and send leases                      | On          | Cannot sign as landlord    |
| Sign leases on landlord's behalf            | Off         | Needs written permission   |
| Start or end tenancies                      | Off         | Landlord enables           |
| Add other managers, see bank details        | Never       | Landlord only              |

## D1. Dashboard

**Purpose:** What needs the manager's attention today across their assigned properties.

**What is on the page**

- Same layout as the landlord dashboard, scoped to assigned properties: Total Properties, Total Tenants, and the two money cards only if finance visibility is on.

- Needs Attention panel is the main feature: overdue rent, new applications, open maintenance, leases ending, approvals waiting on the landlord.

- Chart of collected against expected, if permitted.

**What the user can do**

- Add a property only if permitted. Jump to any item in the attention list.

**Rules, states and edge cases**

- If finance is off, the money cards are replaced with Open Tasks and Maintenance Due.

**Competitor check**

- **Others:** OurProperty NG supports assigning managers; TenantCloud users value manager and owner interaction.

- **Lodale:** Permissions plus approval requests, so the landlord stays in control.

## D2. Properties

**Purpose:** Run assigned properties day to day.

**What is on the page**

- Same as A2, limited to assigned properties, with the landlord's name on each card.

**What the user can do**

- Edit details, manage units, upload photos, request a listing.

**Rules, states and edge cases**

- No archive or delete. The Manager tab shows who else manages the property and cannot be edited.

## D3. Tenants

**Purpose:** Look after the people living in assigned properties.

**What is on the page**

- Same as A3 for assigned properties.

**What the user can do**

- Invite tenants, send reminders, record payments, message tenants.

**Rules, states and edge cases**

- Ending a tenancy needs approval from the landlord if the permission is off.

## D4. Applications

**Purpose:** Screen applicants for the landlord.

**What is on the page**

- Same as A4.

**What the user can do**

- Review, shortlist, request info, schedule viewings, recommend an applicant.

**Rules, states and edge cases**

- Without approval rights the Approve button becomes Recommend, which sends the landlord a one-tap decision.

- A manager sees an applicant's score and reviews only for properties assigned to them, and only while the application is open.

## D5. Maintenance

**Purpose:** Fix things fast.

**What is on the page**

- Same as A5.

**What the user can do**

- Acknowledge, assign, update, record costs, close requests.

**Rules, states and edge cases**

- Costs above the landlord's limit need approval before the vendor is confirmed.

## D6. Finance: Performance Overview and Receipts

**Purpose:** Handle billing, and see performance if permitted.

**What is on the page**

- Receipts is the same as A7. Performance Overview is the same as A6 but only for assigned properties and only if enabled.

**What the user can do**

- Generate invoices, record payments, download receipts.

**Rules, states and edge cases**

- Online payments always go to the landlord's payout account, never to the manager.

- Voiding a receipt or invoice is not available to managers.

## D7. Documents

**Purpose:** Prepare and store paperwork.

**What is on the page**

- Same as A8 for assigned properties.

**What the user can do**

- Create leases from templates, send for signature, upload documents.

**Rules, states and edge cases**

- Signing as landlord is off unless the landlord grants it. Terminating a lease needs the landlord.

## D8. Chat

**Purpose:** Talk to tenants and the landlord.

**What is on the page**

- Same as A10, with an extra pinned conversation with the landlord.

**What the user can do**

- Message tenants, applicants and the landlord.

**Rules, states and edge cases**

- Conversations between a manager and a tenant are private to them. The landlord sees response times and the activity log, but not message text. A tenant can invite the landlord into a chat.

## D9. Settings

**Purpose:** Manager account and notifications.

**What is on the page**

- Account, Verification, Notifications (per property), Appearance, Privacy and Data. No payouts, no rent rules, no invoice branding.

**What the user can do**

- Edit personal details and notification routes.

**Rules, states and edge cases**

- Notification settings are per property, so a manager covering several properties can choose what to be alerted about.

## D10. Profile

**Purpose:** The manager's own profile and sign-in details.

**What is on the page**

- Photo, name, Verified badge (from the NIN lookup), and number of properties managed.

- No public track record. A manager's performance numbers (response time, resolution time, collection rate) are shown only to the landlord they work for, and only for that landlord's properties.

**What the user can do**

- Edit details and photo.

**Rules, states and edge cases**

- A manager's other landlords are never shown to anyone.

# 8. Permission summary across roles

| **Action**                             | **Landlord**      | **Manager**  | **Tenant**       | **Admin**            |
|----------------------------------------|-------------------|--------------|------------------|----------------------|
| Add or edit properties                 | Yes               | Edit only    | No               | No                   |
| Publish a listing                      | Yes, auto-checked | If permitted | No               | Reviews flagged ones |
| Search and save homes                  | No                | No           | Yes              | View                 |
| Apply for a home                       | No                | No           | Yes              | No                   |
| Approve an applicant                   | Yes               | If permitted | No               | No                   |
| Generate invoice, record payment       | Yes               | Yes          | No               | No                   |
| Pay rent                               | No                | No           | Yes              | No                   |
| Void receipt or invoice                | Yes               | No           | No               | No                   |
| See income reports                     | Yes               | If permitted | No               | Platform only        |
| Create and send leases                 | Yes               | Yes          | No               | No                   |
| Sign lease                             | Yes               | If permitted | Yes              | No                   |
| Report maintenance issue               | On behalf         | On behalf    | Yes              | No                   |
| Manage maintenance                     | Yes               | Yes          | Follows          | No                   |
| Add managers                           | Yes               | No           | No               | No                   |
| Read a manager and tenant conversation | No                | Own only     | Own only         | No                   |
| Leave a review                         | After lease ends  | No           | After lease ends | No                   |
| Hide or keep a review                  | No                | No           | No               | Yes                  |
| Verify or reject IDs                   | No                | No           | No               | Yes                  |
| Suspend or delete users                | No                | No           | No               | Yes                  |

# 9. Rules that apply everywhere

## Notifications

- The bell icon lists notifications newest first, grouped Today and Earlier, with Mark All Read and a link into the right page for each.

- Channels are in-app, email, SMS and WhatsApp, chosen in Settings. Critical items (payment received, urgent maintenance, security events) cannot be fully switched off.

- Rent reminders go out before the due date and again when overdue. Default timing: 7 days, 1 day, and on the day.

## Empty, loading and error states

- Every list has a friendly empty state with one clear next action, for example "No tenants yet. Invite your first tenant."

- Lists and cards show placeholder shapes while loading, not blank screens.

- Errors say what happened and what to do in plain language. Raw system or database messages must never reach the user. (Your earlier screenshot showed one about a missing payment column; that is exactly what this rule prevents.)

- Failed saves keep the user's input so nothing is lost.

## Trust score rules

- No one starts with a bad score. New users are shown as New, ID Verified.

- Reviews exist only for completed, tracked leases, one per side per lease.

- The review is built into the deposit-return step so it actually gets completed.

- A landlord profile shows its stars, summary and written reviews to tenants. A tenant's score and reviews are shown to a landlord only once the tenant has applied to them. There is no paid history check.

## Data and safety

- Deletions are soft (Recycle Bin) with a 30-day window. Financial records are never purged.

- Every sensitive action is logged: who, what, when, from where.

- The NIN is entered once at sign-up and only the full name is kept from the lookup. Bank and card details stay with the payment partner.

- Private conversations stay private to those in them. Section 37 of the 1999 Constitution protects citizens' correspondence, and the Nigeria Data Protection Act 2023 governs personal data. A Nigerian lawyer should confirm the final terms.

- Every page works on a phone. Tables turn into stacked cards on small screens.

# 10. Your decisions and how they were applied

## Your answers to the Draft 2 questions

| **\#** | **Question**                                                           | **Your answer**                                                                             | **What I did**                                                                         |
|--------|------------------------------------------------------------------------|---------------------------------------------------------------------------------------------|----------------------------------------------------------------------------------------|
| 1      | Add Maintenance to the tenant sidebar?                                 | Yes                                                                                         | Added as B5, between Documents and Chat.                                               |
| 2      | Admin approves every new listing?                                      | Yes, but add auto-approval that asks for manual review only when something looks suspicious | Redesigned C4 as a flagged-only queue, and added the rules to Platform Settings.       |
| 3      | Landlord can see manager and tenant chats?                             | No, it goes against privacy rights                                                          | Reversed. Chats are private. The landlord sees only response times and the action log. |
| 4      | Manager default permissions                                            | Yes, if permissions are granted                                                             | Kept the table. Added that a manager can do only what is granted.                      |
| 5      | Manager for more than one landlord?                                    | Yes                                                                                         | Kept the landlord switcher. Landlords never see the manager's other landlords.         |
| 6      | Hide the exact address until viewing is approved?                      | No, address and price drive the decision                                                    | Removed. Price and full address are always shown.                                      |
| 7      | Add Verifications, Payments and Revenue, Audit Log, Platform Settings? | Yes                                                                                         | Written up in full as C9 to C12.                                                       |
| 8      | Who pays for manager history checks?                                   | Scrap history checks                                                                        | Removed everywhere. See the history check note below.                                  |
| 9      | Saved searches with alerts?                                            | Yes, implement it                                                                           | Now a full feature in B2, with a Saved Searches tab.                                   |
| 10     | Public manager track record?                                           | No, landlords will not like it                                                              | Removed. Performance numbers are visible only to the landlord concerned.               |
| 11     | Annual rent as the default plan?                                       | Yes, but the landlord decides                                                               | A required choice per unit, with no default.                                           |
| 12     | Rent-financing partner?                                                | No for now, maybe later                                                                     | Removed from the tenant pages. Kept as a later possibility.                            |
| 13     | Notice templates?                                                      | Yes                                                                                         | Kept in A3 and Platform Settings, after legal review.                                  |
| 14     | Reword the pitch?                                                      | Yes                                                                                         | New wording added in section 2.                                                        |

## Your note on sign-up

Every role enters its NIN first and the NIN service returns only the full name. This is now section 3 and it changes verification everywhere else (profiles, settings, admin).

## History checks: removed, and what it changes

You said you do not see the need for paid history checks and asked me to check whether removing them works. My assessment: removing them is right for the product, but it takes out the revenue the proposal relied on, so a replacement is needed.

- Why removing works: the point of Lodale is that people can check each other before they commit. A paywall on that information slows the scores from filling up, which weakens the network effect. It also keeps the product simple for landlords with 1 to 10 units.

- What it costs: the proposal's Year 1 estimate had about ₦1.1 million from checks and ₦3 million from subscriptions, roughly ₦4.1 million in all. The subscriptions were justified as a cheaper way to pay for checks, so removing checks removes both. Modelled Year 1 revenue falls to almost nothing until something replaces it.

- Costs that remain: each NIN lookup costs money (the proposal estimated about ₦150 to ₦200), and so do SMS and WhatsApp alerts. With the NIN now at sign-up, every new user has a cost from day one.

- Options to replace the revenue (I have not built any into the pages yet): paid plans for landlords with more units or more managers; a small fee on online rent payments once payments launch; featured listings; commission on a contractor marketplace; paid white-label for agencies.

- What I changed in the pages: the paid check is gone from Applications, the manager fee rule, the admin revenue card and the trust-score rules. Score and reviews are free to see, with the access limits in A4 and Section 9.

## Still open

| **\#** | **Decision**                                                                                 | **My recommendation**                                                  |
|--------|----------------------------------------------------------------------------------------------|------------------------------------------------------------------------|
| A      | Which revenue option do you want to plan first, now that history checks are gone?            | Paid plans for larger landlords, plus a small online-payment fee later |
| B      | Exclusive manager switch, so a landlord can stop a manager working for others?               | Yes, off by default                                                    |
| C      | People with no NIN (for example foreign residents): allow alternative ID with manual review? | Yes                                                                    |
| D      | Require an 18 or over confirmation at sign-up, since only the name is fetched?               | Yes                                                                    |
| E      | Saved search limits: up to 10 per tenant, paused after 60 days of no activity?               | Yes                                                                    |
| F      | Refunds and risky platform settings need a second admin to approve?                          | Yes                                                                    |

When you have answered these, the next step would be turning each page into a screen-by-screen walkthrough with the exact wording of every button and message.


---

## Demo-Ready Updates (`polish/demo-ready`)

- **A4. Applications:** Replaced Kanban board & per-card `"Move:"` dropdowns with a single-row `FilterBar` (search + Property), segmented status chips (`All`, `New`, `Under review`, `Shortlisted`, `Approved`, `Rejected`), 6-column `Table`, sticky `"Compare (n)"` bar, and row-click `Drawer`.
- **A5. Maintenance:** Replaced Kanban board with an Urgent-first `Table`, segmented status chips, single-row `FilterBar` (search + Priority), and a plain-list `"Recurring Services"` second tab.
- **B1. Tenant Dashboard:** 12-column hierarchy with greeting + verification chip, slim overdue banner, 3 equal `StatCard`s (Balance with breakdown Drawer, Next rent due, My Lease with `ProgressBar` & Renew CTA), 8-col My Tenancy + 4-col Recent payments & 2x2 quick actions. Removed charts and Autopay.
- **B2. Tenant Search:** Single-row `FilterBar` with 4 primary controls (`search`, `State`, `Property type`, `Sort`) and `"More"` popover (`LGA / Area` + amenities); removed min/max price and bedrooms filters.
- **B7. Tenant Receipts & B8. Tenant Settings:** Removed Autopay toggles, state, and endpoints; renamed Settings billing tab to `"Payment methods"`.
- **C2. Admin Users & C9. Verifications:** Merged `alternative_id` document reviews into Admin Users (`"ID document"` amber chip, `"Needs ID review (n)"` filter chip, `"Review document"` Drawer with Approve/Reject + audit log) and removed the separate Verification queue tab.
- **C3. Listings & C4. Property Requests:** Single `<Tabs>` row (`All listings`, `Flagged for review`), single-row `FilterBar`, and full-height row-click `Drawer` with gallery, units/rents, amenities, landlord card, fraud signals, and Approve/Reject/Pause/Feature actions.
- **C11. Audit Log:** Updated subtitle (`"A permanent record of every sensitive action: who did what, to whom, and when. Entries cannot be edited or deleted."`) with single-row `FilterBar` + `DateRangeFilter` and before/after `Drawer`.
- **C12. Platform Settings:** Interactive controls for all 6 tabs (`Listing rules` incl. banned words tags, `Verification`, `Payment partner` masked Paystack config + Test Connection, `Templates and legal` edit modals, `Admin roles` roster + Invite Admin, `Recycle Bin`) with unsaved-changes confirmation guard.
- **Global & Tour:** Hidden `"Take a Tour"` on Admin; upgraded `DashboardTour` to spotlight steps (`src/config/tours.js`) + mobile bottom sheet + `"Restart tours"` in avatar menu; fixed `Modal`/`Drawer` focus-loss on keystrokes; standardized card titles to `font-sans`.


## Notifications, Preferences, Outbox & Demo Tools (v3 Addendum)

- **Bell Dropdown / Mobile Bottom Sheet:** Displays unread badge (capped at `99+`), `document.title` prefix `(N) Lodale`, latest 8 grouped `Today` / `Earlier` with relative timestamps (`5 min ago`) and `19 Nov 2026` dates, `"Mark all read"`, and `"View all"`. Under 640px renders as a bottom sheet.
- **Notifications Page (`/dashboard/{role}/notifications` & `/admin/notifications`):** All/Unread tabs, category chips, search, bulk select/mark-read/delete, `"You're all caught up"` empty state, pagination (`Load more`), and deep links (`?open=<id>`).
- **Settings > Notifications:** `categories x channels` matrix (`In-App`, `Email`, `SMS`, `WhatsApp`), quiet hours (`21:00–07:00`), chat digest toggle, locked `payments`/`security`/`receipts` In-App rows, and `"Send me a test notification"`.
- **Mock-Only Developer Surfaces:** `/dev/outbox` (simulated Email/SMS/WhatsApp delivery log with Clear & filters) and **Demo Tools** in the account menu (`+1h`, `+1d`, `+48h`, `+72h`, Jump to date, Run scheduled jobs now, Open outbox, Reset demo data).


---

## Runtime Modes, Reset, Pulsing Attention & Typed Receipt Deep Links (Update)

- **Explicit Data Modes (`VITE_DATA_MODE=mock|live`):**
  - Mock mode displays a dev-only `MOCK data` chip and enables the Demo Accounts panel + `/dev/outbox`.
  - Live mode checks `GET /api/health` on startup (`LiveServerGate`), shows a full-page retry screen if unreachable (no silent fallback to mock), hides Demo Accounts and `/dev/outbox`, and initializes real Paystack checkout via `POST /api/payments/initialize` when `VITE_PAYMENTS_PROVIDER=paystack`.
- **Browser & Database Reset:**
  - Public route `/reset` and avatar menu `"Sign out and clear this device"` clear `localStorage`, `sessionStorage`, IndexedDB, caches, service workers, and cookies, then return to `/login`.
  - Backend dev-only CLI `npm run db:reset:dev -- --confirm=<dbName>` (backs up via `pg_dump`, archives `uploads/`, truncates all public tables except `schema_migrations`) and `npm run admin:create`.
- **Pulsing Attention Indicators & Optional Sound:**
  - Unread counts beside sidebar items (including collapsed icons, Finance parent/child, mobile hamburger, and tenant mobile bottom tabs) render a pulsing ring dot (`lodale-pulse-dot`, urgent in danger red) honoring `prefers-reduced-motion: reduce`.
  - Notification bell pulses for 10 seconds on new alerts, announces via `aria-live="polite"`, and supports an opt-in Web Audio sound toggle in Settings (`NotificationPreferencesPanel`).
- **Receipt Detail Drawer & Typed Deep Links:**
  - `ReceiptDetailDrawer` displays receipt number, `PAID`/`PART PAID` badge, amount in figures & words (`amountInWords`), date/time, parties, property/unit, invoice lines, period, real payment channel (`DEV` chip only for dev channels), reference, balance after payment, actions (`Download PDF`, `Print`, `Copy code`, `Verify link`), and QR code below details.
  - Typed deep links `?open=invoice:<id>` and `?open=receipt:<id>` route cleanly to pay modal or receipt drawer, or show `"This item is no longer available"` for unknown IDs.
