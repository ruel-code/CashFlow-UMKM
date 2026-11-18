# AGENTS.md

CashFlow UMKM is an Indonesian-language cash-flow PWA: React 18 + Vite 6 + Tailwind 3 + Supabase (Postgres/Auth/RLS). Plain JavaScript/JSX, no TypeScript, ESM (`"type": "module"`). Static hosting target is Cloudflare Pages.

## Commands

- `npm install`, `npm run dev` (Vite, default port 5173), `npm run preview`.
- `npm run build` builds for production. `npm test` runs Vitest + React Testing Library; `npm run test:watch` is available for development. No linter, formatter, or typecheck script is configured; do not invent or claim checks that were not run.
- Needs `.env.local` with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (copy `.env.example`). Only `VITE_*` vars reach the client. Never use or commit a Supabase service-role key.

## Architecture

- `src/main.jsx` renders `src/App.jsx`, which holds the entire route table. Guard routes with `src/components/layout/ProtectedRoute.jsx` (`requireAuth`, `requireBusiness`, `publicOnly`).
- `AuthContext` (session/profile) wraps `BusinessContext` (memberships, `activeBusiness`, `activeRole`, `isOwner`/`isAdmin`/`isCashier`/`isStaff`). Active business id persists in localStorage key `cashflow_active_business_id`.
- Data access belongs in `src/services/*` (service objects, RPC-first with direct-query fallbacks). Do not add raw Supabase queries to pages.
- `src/lib/supabase.js` is the client singleton and exports `isSupabaseConfigured`; with invalid env the app still renders but auth actions throw "Supabase belum dikonfigurasi".
- Role flags and route guards are UX only. The security boundary is Supabase RLS (`auth.uid()` + `business_members` membership); never weaken or bypass it.

## Database

- SQL in `supabase/migrations/` is applied manually in the Supabase SQL Editor. There is no Supabase CLI config; do not run `supabase db push`.
- Apply in timestamp order: `20260101000000_initial_schema.sql`, `20260102000000_team_management_rbac.sql`, `20260103000000_transaction_update_delete.sql`, `20260104000000_debts_receivables.sql`, `20260105000000_dashboard_aggregates.sql`, `20260106000000_categories_accounts.sql`, `20260107000000_reports.sql`, `20260108000000_settings_profile.sql`, `20260109000000_team_invitation_preview.sql`, then `20260110000000_team_rls_hardening.sql`. Add new schema changes as new timestamped migration files.
- Every business-scoped row carries `business_id` and is filtered by RLS. Multi-step writes use DB RPCs (`create_business_with_defaults`, team RPCs in the RBAC migration). Money changes must use `record_cash_transaction`, `update_cash_transaction`, `delete_cash_transaction`, or `record_debt_payment`; never update `cash_accounts.balance` directly from the client.
- Tables: `profiles`, `businesses`, `business_members` (owner/admin/cashier/staff), `invitations`, `cash_accounts`, `categories`, `transactions`, `debts`, `receivables`, `debt_payments`, `activity_logs`. Schema details: `docs/04-DATABASE.md`.

## Current state

- Implemented: login/register, business onboarding, dashboard (`/`), transactions (`/transactions`), Utang & Piutang (`/debts`), Categories (`/categories`), cash accounts (`/accounts`), reports (`/reports`, owner/admin), team (`/team`) and invitation acceptance (`/invite/:token`), plus settings (`/settings`: profile/avatar, business profile/logo, currency/timezone, password). Transactions use RPCs from `20260103000000_transaction_update_delete.sql`; debts/receivables and payments use `20260104000000_debts_receivables.sql`; dashboard aggregates use `20260105000000_dashboard_aggregates.sql`; category/account CRUD and inter-account transfers use RPCs from `20260106000000_categories_accounts.sql`; report summary/detail use `get_report_summary` and `get_report_transactions` from `20260107000000_reports.sql`; business settings use `update_business_settings` and public `avatars`/`business-logos` storage buckets from `20260108000000_settings_profile.sql`; invite preview uses `get_invitation_preview` from `20260109000000_team_invitation_preview.sql` because invitation/business RLS hides those rows from non-members. Team membership changes use RPCs and an insert trigger from `20260110000000_team_rls_hardening.sql` to prevent owner-role escalation. Apply migrations 03–10 before testing these flows. `AppLayout` provides the desktop sidebar and mobile bottom navigation. Login/register preserve a safe internal `?redirect=` for invitation links. Direct table writes for categories, cash accounts, debts/receivables, debt payments, and team invites/roles are revoked in favor of RPCs. `ProtectedRoute` accepts `requiredRoles` for UX-level route guards; DB RPCs remain the security boundary. Business currency drives `formatCurrency`; business timezone drives dashboard/report day boundaries.
- `docs/` is the full target spec, not the current code. Some documented components/pages may not exist yet; verify against `src/` before importing. Team management and invitation acceptance are wired in `App.jsx`; invite links are generated as `/invite/:token`.
- `dist/` is generated build output; never edit it.

## Conventions

- User-facing copy, validation/error messages, and code comments are Indonesian; keep new UI strings Indonesian.
- Use Tailwind utilities and reuse `src/components/ui/` primitives (Button, Input, Card, Badge, Modal, Alert, PasswordStrength). Brand palette `brand-*` (primary emerald-600 `#059669`) and neutrals `navy-*`/slate; Inter font; `rounded-xl` for inputs/buttons, `rounded-2xl` for cards. See `docs/05-UI-UX-DESIGN-SYSTEM.md`.
- Use `formatCurrency` / `parseCurrencyInput` from `src/utils/formatCurrency.js` and `formatDate` / `formatDateTime` from `src/utils/formatDate.js` (date-fns `id` locale) instead of ad-hoc formatting.
- Services translate Supabase errors into readable Indonesian messages; keep that pattern.

## Gotchas

- PWA icons (`favicon.ico`, `pwa-192x192.png`, `pwa-512x512.png`, `apple-touch-icon.png`, `masked-icon.svg`) are present in `public/`. Workbox precaches only static app assets and Google Fonts; never cache Supabase API responses. `PwaPrompts` handles install/update/offline-ready prompts; registration is prompt-based with `injectRegister: false`.
- There is no README. `docs/` is the spec; trust config and code when docs disagree.
