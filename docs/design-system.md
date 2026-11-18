# Lodale Design System (`docs/design-system.md`)

> **Source of Truth:** `lodale-web/src/index.css` (`@theme`, `:root`, `body.dark`) and `lodale-web/index.html`

---

## 1. Semantic Colour Tokens

Colour is used **for meaning only**: green = paid or good, amber = due or pending, red = overdue or error, blue = informational.

| Token (`@theme` / CSS var) | Light Value | Dark Value | Usage |
|---|---|---|---|
| `--color-bg` (`--lodale-bg`) | `#FAF8F5` | `#07130D` | Page canvas background |
| `--color-surface` (`--lodale-surface`) | `#FFFFFF` | `#122219` | Cards, modals, drawers, tables |
| `--color-surface-muted` (`--lodale-surface-muted`) | `#F2F0EC` | `#192A1F` | Secondary panels, hover rows, table headers |
| `--color-border` (`--lodale-border`) | `rgba(28, 25, 23, 0.1)` | `rgba(229, 197, 131, 0.16)` | Card/table/input 1px borders |
| `--color-ink` (`--lodale-ink`) | `#1C1917` | `#FAF8F5` | Primary headings & body text |
| `--color-ink-muted` (`--lodale-ink-muted`) | `#57534E` | `#A3BCA7` | Secondary labels, captions, placeholders |
| `--color-primary` (`--lodale-primary`) | `#2C4633` | `#E5C583` | Primary buttons, active indicators |
| `--color-primary-hover` (`--lodale-primary-hover`) | `#3A5A40` | `#D8B672` | Primary hover state |
| `--color-accent` (`--lodale-accent`) | `#E5C583` | `#E5C583` | Gold highlight accent |
| `--color-sidebar-bg` (`--lodale-sidebar-bg`) | `#1C2D22` | `#0B1912` | Shared dashboard sidebar background |
| `--color-sidebar-active` (`--lodale-sidebar-active`) | `#2C4633` | `#192A1F` | Active sidebar navigation pill |
| `--color-sidebar-ink` (`--lodale-sidebar-ink`) | `#FAF8F5` | `#FAF8F5` | Sidebar text & icons |
| `--color-success` / `--color-success-soft` | `#15803D` / `#DCFCE7` | `#4ADE80` / `rgba(74,222,128,0.14)` | Paid, active, verified |
| `--color-warning` / `--color-warning-soft` | `#B45309` / `#FEF3C7` | `#FBBF24` / `rgba(251,191,36,0.14)` | Due soon, pending |
| `--color-danger` / `--color-danger-soft` | `#B91C1C` / `#FEE2E2` | `#F87171` / `rgba(248,113,113,0.14)` | Overdue, error, destructive |
| `--color-info` / `--color-info-soft` | `#1D4ED8` / `#DBEAFE` | `#60A5FA` / `rgba(96,165,250,0.14)` | Informational chips & alerts |
| `--color-neutral-soft` | `#F2F0EC` | `rgba(255,255,255,0.08)` | Neutral tags/chips |

---

## 2. Typography, Radius, Shadows & Rules

- **Fonts (loaded once in `lodale-web/index.html`):**
  - `Inter` (`--font-sans`, weights 400/500/600/700): all UI text, tables, forms, buttons.
  - `Inria Serif` (`--font-display`, weights 400/700): greetings and page titles only.
  - **Tabular figures:** All financial amounts and KPI numbers use `.tabular-nums` (`font-variant-numeric: tabular-nums`).
- **Radius Scale:** `12px` (`--radius-md`, buttons/inputs), `16px` (`--radius-lg`, inner cards/drawers), `24px` (`--radius-xl`, dashboard cards/modals).
- **Shadow Scale (3 levels):**
  - `--shadow-sm`: `0 2px 8px rgba(28, 25, 23, 0.05)`
  - `--shadow-md`: `0 8px 24px rgba(28, 25, 23, 0.08)`
  - `--shadow-lg`: `0 20px 48px rgba(28, 25, 23, 0.12)`
- **Accessibility & Rules:** No inline `style={{` attributes; Tailwind utility classes + tokens only. Every interactive element must have a visible focus ring (`focus-visible:ring-2`).

---

## 3. Legacy CSS Aliases (To Delete Later)

Kept temporarily so Tenant and Admin dashboards inherit the unified tokens until migrated:
- **In `LandlordDashboard.css`:** `--db-bg`, `--card-bg`, `--active-pill-bg`, `--active-btn-bg`, `--border-light`, `--text-primary`, `--text-secondary`, `--text-muted`, `--accent-green-light`.
- **In `TenantDashboard.css`:** `--tenant-canvas`, `--tenant-card-bg`, `--tenant-charcoal`, `--tenant-light-grey`, `--tenant-text-main`, `--tenant-text-sec`, `--tenant-border`, `--active-pill-bg`.
- **In `index.css`:** `--lodale-page-bg`, `--color-cream-50`, `--color-cream-100`, `--color-moss-*`, `--color-forest-*`, `--color-ink-*`.


---

## 4. UI Primitives (`src/components/ui/`)

Import from `../components/ui`:
- `Button`: `variant="primary|secondary|ghost|danger|outline"`, `size="sm|md|lg"`, `loading`.
- `Card`, `CardHeader`, `CardTitle`, `CardContent`: surface container with `24px` radius.
- `StatCard`: `icon`, `label`, `value`, `change`, `changeDirection="up|down"`, `action`, `state="neutral|success|warning|danger|info"`.
- `Badge`, `StatusChip`: `status="paid|due|overdue|pending|verified|info|neutral"`.
- `Modal` / `Drawer`: `isOpen`, `onClose`, `title`, `description`, `footer` (focus trap + Esc to close).
- `ConfirmDialog`: `isOpen`, `onClose`, `onConfirm`, `requireText="DELETE"` for destructive confirmation.
- `Table`: `columns`, `data`, `pageSize`, `onRowClick`, `rowActions` (collapses to stacked cards on `< md`).
- `Tabs`, `Switch`, `Select`, `Checkbox`, `Input`, `FilterBar`, `PageHeader`.
- `EmptyState`, `Skeleton`, `SkeletonCard`, `SkeletonTable`, `ProgressBar`, `ProgressRing`, `Stepper`, `Timeline`.
- `AreaChart`, `BarChart`, `DonutChart`: `recharts` wrappers using semantic tokens.
- `formatNaira(amount)`, `formatDate(value)`, `errorMessage(err, fallback)`.
- **Preview:** Visit `/dev/ui` in development (`import.meta.env.DEV`).
