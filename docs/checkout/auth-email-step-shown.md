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

### How the client session id reaches completed (incl. magic link)

On OTP send (`handleSendLink`, next to `setAuthNextCookie`), checkout writes short-lived cookies (30 min, `Path=/`, `SameSite=Lax`, `Secure` on HTTPS, no PII):

- `cv_auth_analytics_sid` — client `analytics_session_id`
- `cv_auth_wall_reason` — same `wall_reason` as shown

Those cookies are readable when the magic link opens in a **new tab**. Paths that emit completed:

| Path | How pairing fields are supplied |
| --- | --- |
| Same-tab OTP (`CheckoutEmailAuth` / finalize body) | Body `analytics_session_id` + `wall_reason` (cookie as fallback) |
| `/auth/pkce` | Reads cookie → POST `/api/auth/finalize-signup` body (+ cookie) |
| `/auth/callback` `token_hash` | Server reads cookie → `finalizeSignupAfterAuth` |
| `/auth/auth-code-error` OTP | Reads cookie → finalize body (+ cookie) |

`/api/auth/finalize-signup` prefers body, falls back to cookies, then clears the analytics cookies. Avoid `server_*` session ids so `analytics_sessions_clean` keeps the row.

## Silent guest (not email-step)

Open-platform `ensure-session` auto-creates a session for **new** emails without showing the OTP wall. That emits **`auth_silent_guest_account_created`** with `source: checkout_silent_guest` — not `auth_email_step_completed`.

**Historical note:** before this change, silent guests were logged as `auth_email_step_completed` with `source: checkout_guest` (28 rows from 2026-11-20 in prod). Exclude those from email-step funnel analyses for the period before deployment.

## Related

- Catalog: `lib/analytics/tracked-events-catalog.ts`
- Cookies: `lib/auth/auth-flow-cookies.ts` (`setAuthAnalyticsCookies`)
- Finalize: `lib/auth/finalize-signup.ts` / `app/api/auth/finalize-signup`
- Ensure-session: `app/api/checkout/ensure-session/route.ts`
- Sibling: `auth_email_link_sent`, `auth_email_step_abandoned`, `checkout_login_wall_shown`
