# `auth_email_step_shown` (checkout email / OTP wall)

Analytics event when the checkout (or `/signup`) **email / magic-link OTP** UI is shown. Legacy alias: `signup_started`.

## Where it fires

1. **Closed-platform checkout** (`platformOpen=false`): `CheckoutEmailAuth` when the shopper is not authenticated (`is_guest: false`).
2. **Guest / open-platform checkout** (`platformOpen=true` + `guestRequiresLogin`): same `CheckoutEmailAuth` after ensure-session returns `requiresLogin` (`is_guest: true`). A stale browser session must not suppress this event on the guest path.
3. **`/signup`**: direct signup page (`source: "direct"`, `is_guest: false`).

Helpers: `lib/analytics/auth-email-step-events.ts` (`trackAuthEmailStepShown` / `releaseAuthEmailStepShownOnUnmount`). Component: `components/checkout/checkout-email-auth.tsx`.

No change to customer-visible checkout or auth logic.

## Payload

| Field | Notes |
| --- | --- |
| `source` | `checkout` \| `direct` |
| `is_guest` | `true` on open-platform guest OTP wall; `false` otherwise |

## Dedup

- Once per **display** (in-memory claim).
- React Strict Mode remount: deferred unmount release is cancelled so the event does not double-fire.
- Leaving the step (real unmount) releases the claim so a later show can fire again.

Also claims `SIGNUP_STARTED_CHECKOUT_KEY` for signup_completed pairing (cleared on unmount release or successful signup).

## Related

- Catalog: `lib/analytics/tracked-events-catalog.ts` → `auth_email_step_shown`
- Guest ensure-session: `lib/checkout/guest-ensure-session-client.ts` / `app/api/checkout/ensure-session`
- Sibling events: `auth_email_link_sent`, `auth_email_step_completed`, `auth_email_step_abandoned`, `checkout_login_wall_shown`
