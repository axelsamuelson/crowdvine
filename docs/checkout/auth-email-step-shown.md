# `auth_email_step_shown` (checkout email / OTP wall)

Analytics event when the checkout **email / magic-link OTP** UI is shown. Legacy alias: `signup_started`.

## Where it fires

1. **Closed-platform checkout** (`platformOpen=false`): `CheckoutEmailAuth` with `wall_reason: login_required`.
2. **Open-platform existing account** (`platformOpen=true` + `guestRequiresLogin`): same component with `wall_reason: existing_account`. A stale browser session must not suppress this event.
3. **`/signup`**: direct signup page (`source: "direct"` — no wall_reason).

Helpers: `lib/analytics/auth-email-step-events.ts`. Component: `components/checkout/checkout-email-auth.tsx`.

No change to customer-visible checkout or auth logic.

## Payload

| Field | Notes |
| --- | --- |
| `source` | `checkout` \| `direct` |
| `wall_reason` | `existing_account` (open-platform OTP for taken email) \| `login_required` (closed-platform wall) |

## Dedup

- Once per **analytics session** (`analytics_session_id` + source + wall_reason) via sessionStorage `emitOnce` / `claimOnce`.
- Payment card collapse/reopen, delivery email change, or reload in the same session must **not** re-fire `auth_email_step_shown` or `checkout_login_wall_shown`.
- Strict Mode: deferred soft-clear of an in-memory mount flag only — sessionStorage claim is never cleared on unmount.

## Pairing with completed

Pair **`session_id` + `event_type`** (`auth_email_step_shown` → `auth_email_step_completed`). Do **not** require matching `source`: shown uses `source: checkout`, while completed uses `checkout` / `checkout_otp` / `checkout_magic_link` / `magic_link`.

Client session ids must match `^session_\d+_[a-z0-9]+$` (body and cookie); anything else is treated as null (avoids `server_*` and junk).

### How the client session id reaches completed (incl. magic link)

On OTP send (`handleSendLink`, next to `setAuthNextCookie`), **checkout only** writes short-lived cookies (30 min, `Path=/`, `SameSite=Lax`, `Secure` on HTTPS, no PII):

- `cv_auth_flow=checkout` — flow marker (only `CheckoutEmailAuth` sets this)
- `cv_auth_analytics_sid` — client `analytics_session_id`
- `cv_auth_wall_reason` — same `wall_reason` as shown when known (never invent; cleared if sid is rewritten without one)

**Keep two things separate:**

- **(a) Checkout pairing / analytics** — only from the link's raw query `?next` (`/checkout` | `/checkout/…` | `/checkout?…`) plus `cv_auth_flow=checkout` on callback/pkce (or, on auth-code-error, query `?next` + a valid sid cookie — without writing `cv_auth_flow` during render). Never invent pairing from `cv_auth_next`. Middleware auth landing on `/` forwards `next` only when it was already on the query. On auth-code-error resend, `emailRedirectTo` includes `next` only when the page had raw `?next` (omit the param otherwise).
- **(b) Post-login redirect UX** — if query `next` is missing, use `cv_auth_next` then `/` so customers are not dropped from checkout (`router.replace` / callback redirect). That redirect is **not** counted as checkout and must not be copied into `emailRedirectTo`.

`cv_auth_flow` is cleared when OTP send / magic-link verify / PKCE fails.

Those cookies are readable when the magic link opens in a **new tab**. Paths that emit completed:

| Path | How pairing fields are supplied |
| --- | --- |
| Same-tab OTP (`CheckoutEmailAuth` / finalize body) | Body `analytics_session_id` + `wall_reason` (cookie as fallback) |
| `/auth/pkce` | Only when checkout pairing decision is true: cookie → finalize body; then clear |
| `/auth/callback` `token_hash` | Only when checkout pairing decision is true: server reads cookie → finalize; then clear |
| `/auth/auth-code-error` OTP | Only when checkout pairing decision is true: prefer prior cookie sid on resend; then finalize; then clear |

`/api/auth/finalize-signup` uses cookies **only** for checkout sources (`checkout` / `checkout_otp` / `checkout_magic_link`), prefers validated body over cookie, then clears. Missing/unknown `source` becomes **`unknown`** (not `checkout_otp`) and does not read/clear cookies. Non-checkout sources (e.g. **`b2b_inquiry_otp`**) must not read or clear the checkout pairing cookies.

Avoid `server_*` / invalid session ids so `analytics_sessions_clean` keeps the row.

## Silent guest (not email-step)

Open-platform `ensure-session` auto-creates a session for **new** emails without showing the OTP wall. That emits **`auth_silent_guest_account_created`** with `source: checkout_silent_guest` — not `auth_email_step_completed`.

**Historical note:** before this change, silent guests were logged as `auth_email_step_completed` with `source: checkout_guest` (28 rows from 2026-11-20 in prod). Exclude those from email-step funnel analyses for the period before deployment.

## Related

- Catalog: `lib/analytics/tracked-events-catalog.ts`
- Cookies: `lib/auth/auth-flow-cookies.ts` (`setAuthAnalyticsCookies`)
- Finalize: `lib/auth/finalize-signup.ts` / `app/api/auth/finalize-signup`
- Ensure-session: `app/api/checkout/ensure-session/route.ts`
- Sibling: `auth_email_link_sent`, `auth_email_step_abandoned`, `checkout_login_wall_shown`
