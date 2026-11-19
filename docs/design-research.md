# Lodale Design Research (`docs/design-research.md`)

> **Date:** 2026-11-18  
> **Sources Reviewed:** Dribbble & Kombai property-management/landlord dashboard patterns, Stripe, Linear, Airbnb Host, and Nigerian fintech dashboards (Paystack, Flutterwave).

---

## 10 Specific Patterns to Adopt in Lodale

| # | Pattern | Source Inspiration | Where It Applies in Lodale |
|---|---|---|---|
| 1 | **Macro-Metrics "Verdict Row" (KPI Strip with Delta Indicators)** | Paystack, Stripe, Dribbble PropTech | Top of Landlord Home, Tenant Home, and Admin Overview (`StatCard` row: Rent Collected, Occupancy %, Pending Maintenance, Overdue Rent with period-over-period change indicators). |
| 2 | **Exception-First "Needs Attention" Action List** | Airbnb Host, Paystack | Landlord & Tenant Home top-of-page action banner/list highlighting overdue invoices, pending applications, or unacknowledged repairs requiring immediate action. |
| 3 | **State-Only Colour & Semantic Status Chips** | Stripe, Paystack, Linear | Invoices, Leases, Applications, Maintenance, and Verification tables (`paid` green, `due`/`pending` amber, `overdue`/`rejected` red, `verified` emerald/forest, `info` blue). Reserve colour for meaning, never decorative row fills. |
| 4 | **Tabular Numerals (`tabular-nums`) for Financial Data** | Stripe, Paystack, Flutterwave | All Naira (`₦`) amounts, rent tables, invoice line items, and KPI values so columns align cleanly when scanning. |
| 5 | **Tables with Row Actions + Right Slide-Over Detail Drawer** | Linear, Stripe, Dribbble PropTech | Tenants, Properties, Applications, Receipts, and Admin Users tables: clicking a row opens a right `Drawer` instead of losing table context. |
| 6 | **Responsive Table-to-Stacked-Cards Pattern** | Stripe Mobile / Nigerian Fintech | All data tables (`Table` primitive) automatically collapse into scannable stacked cards below `768px` (`md:`) so mobile users never horizontally scroll. |
| 7 | **Occupancy & Collection Progress Bars / Rings** | Dribbble PropTech, Airbnb Host | Landlord Property cards, Portfolio overview, and Tenant payment streak indicators (`ProgressBar` and `ProgressRing` primitives). |
| 8 | **Skeleton Loaders Matching Final Layout** | Linear, Airbnb Host | Replacing generic centered spinners on dashboards, listings, and tables with layout-matched `Skeleton` blocks to reduce perceived latency. |
| 9 | **Empty States with One Clear Next Action** | Airbnb Host, Paystack | Every empty list/tab (no properties, no applications, no invoices, no repairs, and "coming soon" spec-complete routes) renders `EmptyState` with icon, concise copy, and a single primary CTA. |
| 10 | **Sticky Page Header with Primary Action & Role Switcher** | Linear, Airbnb Host | `PageHeader` + `DashboardLayout` top bar with page title/greeting, notification bell, theme toggle, avatar menu, one primary CTA per role (`Add New Property` / `Search Homes`), and `Managing for [landlord]` switcher for managers. |

