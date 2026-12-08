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

OTP / magic-link success calls `/api/auth/finalize-signup` with:

- `analytics_session_id` — same client session as `shown` (so `analytics_sessions_clean` keeps the row; avoid `server_*`)
- `wall_reason` — same as `shown`
- `source` — e.g. `checkout` / `checkout_otp` / `checkout_magic_link`

→ `auth_email_step_completed`

## Silent guest (not email-step)

Open-platform `ensure-session` auto-creates a session for **new** emails without showing the OTP wall. That emits **`auth_silent_guest_account_created`** with `source: checkout_silent_guest` — not `auth_email_step_completed`.

## Related

- Catalog: `lib/analytics/tracked-events-catalog.ts`
- Finalize: `lib/auth/finalize-signup.ts` / `app/api/auth/finalize-signup`
- Ensure-session: `app/api/checkout/ensure-session/route.ts`
- Sibling: `auth_email_link_sent`, `auth_email_step_abandoned`, `checkout_login_wall_shown`
