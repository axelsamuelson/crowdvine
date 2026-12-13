import { describe, expect, it } from "vitest";
import {
  computeV08PurchaseEventCheck,
  isExcludedPurchase,
  isExcludedReservationCompletedEvent,
  isInternalEventMetadata,
  reservationIdFromEventMetadata,
  type V08EventRow,
  type V08PurchaseRow,
} from "@/lib/analytics/v2/v08-purchase-event-check";

const EXCLUDED_USER = "11111111-1111-1111-1111-111111111111";
const CUSTOMER_USER = "22222222-2222-2222-2222-222222222222";
const INTERNAL_VISITOR = "vis-internal-1";

function purchase(
  partial: Partial<V08PurchaseRow> & { id: string },
): V08PurchaseRow {
  return {
    session_id: "sess-1",
    user_id: CUSTOMER_USER,
    is_test_purchase: false,
    ...partial,
  };
}

function event(
  partial: Partial<V08EventRow> & { id: string },
): V08EventRow {
  return {
    session_id: "sess-1",
    user_id: CUSTOMER_USER,
    visitor_id: "vis-1",
    event_metadata: {},
    ...partial,
  };
}

describe("v08-purchase-event-check helpers", () => {
  it("reads reservation_id from snake or camel metadata", () => {
    expect(
      reservationIdFromEventMetadata({ reservation_id: "r-a" }),
    ).toBe("r-a");
    expect(
      reservationIdFromEventMetadata({ reservationId: "r-b" }),
    ).toBe("r-b");
    expect(reservationIdFromEventMetadata({})).toBeNull();
  });

  it("detects internal metadata (bool or string, case-insensitive)", () => {
    expect(isInternalEventMetadata({ internal: true })).toBe(true);
    expect(isInternalEventMetadata({ internal: "true" })).toBe(true);
    expect(isInternalEventMetadata({ internal: "TRUE" })).toBe(true);
    expect(isInternalEventMetadata({ internal: false })).toBe(false);
    expect(isInternalEventMetadata({})).toBe(false);
  });

  it("flags test purchases and excluded profiles", () => {
    const excluded = new Set([EXCLUDED_USER]);
    expect(
      isExcludedPurchase(
        purchase({ id: "p1", is_test_purchase: true }),
        excluded,
      ),
    ).toBe(true);
    expect(
      isExcludedPurchase(
        purchase({ id: "p2", user_id: EXCLUDED_USER }),
        excluded,
      ),
    ).toBe(true);
    expect(
      isExcludedPurchase(purchase({ id: "p3" }), excluded),
    ).toBe(false);
  });

  it("drops events for test/excluded reservations; keeps counted-purchase events despite event-own flags", () => {
    const excluded = new Set([EXCLUDED_USER]);
    const internalVisitors = new Set([INTERNAL_VISITOR]);
    const reservationById = new Map<string, V08PurchaseRow>([
      [
        "test-res",
        purchase({ id: "test-res", is_test_purchase: true }),
      ],
      [
        "excl-res",
        purchase({ id: "excl-res", user_id: EXCLUDED_USER }),
      ],
      ["ok-res", purchase({ id: "ok-res" })],
    ]);
    const countedPurchaseIds = new Set(["ok-res"]);
    const opts = {
      excludedProfileIds: excluded,
      internalVisitorIds: internalVisitors,
      reservationById,
      countedPurchaseIds,
    };

    // Linked to counted purchase → keep even with event-own flags
    expect(
      isExcludedReservationCompletedEvent(
        event({
          id: "e1",
          event_metadata: { reservation_id: "ok-res", internal: true },
        }),
        opts,
      ),
    ).toBe(false);
    expect(
      isExcludedReservationCompletedEvent(
        event({
          id: "e2",
          user_id: EXCLUDED_USER,
          event_metadata: { reservation_id: "ok-res" },
        }),
        opts,
      ),
    ).toBe(false);
    expect(
      isExcludedReservationCompletedEvent(
        event({
          id: "e3",
          visitor_id: INTERNAL_VISITOR,
          event_metadata: { reservation_id: "ok-res" },
        }),
        opts,
      ),
    ).toBe(false);

    // Linked to test / excluded reservation → drop
    expect(
      isExcludedReservationCompletedEvent(
        event({
          id: "e4",
          event_metadata: { reservation_id: "test-res" },
        }),
        opts,
      ),
    ).toBe(true);
    expect(
      isExcludedReservationCompletedEvent(
        event({
          id: "e5",
          event_metadata: { reservation_id: "excl-res" },
        }),
        opts,
      ),
    ).toBe(true);

    // Not linked to counted purchase → event-own flags apply
    expect(
      isExcludedReservationCompletedEvent(
        event({
          id: "e6",
          event_metadata: { reservation_id: "ghost", internal: true },
        }),
        opts,
      ),
    ).toBe(true);
    expect(
      isExcludedReservationCompletedEvent(
        event({
          id: "e7",
          event_metadata: { reservation_id: "ghost" },
        }),
        opts,
      ),
    ).toBe(false);
  });
});

describe("computeV08PurchaseEventCheck", () => {
  it("counts a normal linked customer purchase as kopplade 1/0/0/0", () => {
    const purchases = [purchase({ id: "r-ok", session_id: "s-ok" })];
    const events = [
      event({
        id: "e-ok",
        session_id: "s-ok",
        event_metadata: { reservation_id: "r-ok" },
      }),
    ];
    expect(computeV08PurchaseEventCheck(purchases, events)).toEqual({
      kopplade: 1,
      saknar_event: 0,
      event_utan_kop: 0,
      utan_session: 0,
    });
  });

  it("counts purchase without event as saknar_event", () => {
    const purchases = [purchase({ id: "r-missing-ev" })];
    expect(computeV08PurchaseEventCheck(purchases, [])).toEqual({
      kopplade: 0,
      saknar_event: 1,
      event_utan_kop: 0,
      utan_session: 0,
    });
  });

  it("counts orphan customer event as event_utan_kop", () => {
    const events = [
      event({
        id: "e-orphan",
        event_metadata: { reservation_id: "does-not-exist" },
      }),
    ];
    expect(computeV08PurchaseEventCheck([], events)).toEqual({
      kopplade: 0,
      saknar_event: 0,
      event_utan_kop: 1,
      utan_session: 0,
    });
  });

  it("counts purchase without session_id as utan_session (still kopplade when linked)", () => {
    const purchases = [
      purchase({ id: "r-nosess", session_id: null }),
    ];
    const events = [
      event({
        id: "e-nosess",
        event_metadata: { reservation_id: "r-nosess" },
      }),
    ];
    expect(computeV08PurchaseEventCheck(purchases, events)).toEqual({
      kopplade: 1,
      saknar_event: 0,
      event_utan_kop: 0,
      utan_session: 1,
    });
  });

  it("does not count is_test_purchase reservation_completed as event_utan_kop", () => {
    const allReservations = [
      purchase({ id: "r-test", is_test_purchase: true }),
    ];
    const events = [
      event({
        id: "e-test",
        event_metadata: { reservation_id: "r-test" },
      }),
    ];
    expect(
      computeV08PurchaseEventCheck([], events, {
        allReservations,
      }),
    ).toEqual({
      kopplade: 0,
      saknar_event: 0,
      event_utan_kop: 0,
      utan_session: 0,
    });
  });

  it("does not count excluded-profile events as event_utan_kop", () => {
    const allReservations = [
      purchase({
        id: "r-excl",
        user_id: EXCLUDED_USER,
        is_test_purchase: false,
      }),
    ];
    const events = [
      event({
        id: "e-excl",
        user_id: EXCLUDED_USER,
        event_metadata: { reservation_id: "r-excl" },
      }),
    ];
    expect(
      computeV08PurchaseEventCheck([], events, {
        allReservations,
        excludedProfileIds: [EXCLUDED_USER],
      }),
    ).toEqual({
      kopplade: 0,
      saknar_event: 0,
      event_utan_kop: 0,
      utan_session: 0,
    });
  });

  it("does not count internal-tagged orphan events as event_utan_kop", () => {
    const events = [
      event({
        id: "e-int",
        event_metadata: {
          reservation_id: "ghost",
          internal: true,
        },
      }),
    ];
    expect(computeV08PurchaseEventCheck([], events)).toEqual({
      kopplade: 0,
      saknar_event: 0,
      event_utan_kop: 0,
      utan_session: 0,
    });
  });

  it("does not count internal-visitor orphan events as event_utan_kop", () => {
    const events = [
      event({
        id: "e-iv",
        visitor_id: INTERNAL_VISITOR,
        event_metadata: { reservation_id: "ghost" },
      }),
    ];
    expect(
      computeV08PurchaseEventCheck([], events, {
        internalVisitorIds: [INTERNAL_VISITOR],
      }),
    ).toEqual({
      kopplade: 0,
      saknar_event: 0,
      event_utan_kop: 0,
      utan_session: 0,
    });
  });

  it("keeps counted purchase as kopplade when its event has internal=true", () => {
    const purchases = [purchase({ id: "r-real" })];
    const events = [
      event({
        id: "e-internal-flag",
        event_metadata: { reservation_id: "r-real", internal: true },
      }),
    ];
    expect(computeV08PurchaseEventCheck(purchases, events)).toEqual({
      kopplade: 1,
      saknar_event: 0,
      event_utan_kop: 0,
      utan_session: 0,
    });
  });

  it("keeps counted purchase as kopplade when its event has excluded user_id", () => {
    const purchases = [purchase({ id: "r-real" })];
    const events = [
      event({
        id: "e-excl-user",
        user_id: EXCLUDED_USER,
        event_metadata: { reservation_id: "r-real" },
      }),
    ];
    expect(
      computeV08PurchaseEventCheck(purchases, events, {
        excludedProfileIds: [EXCLUDED_USER],
      }),
    ).toEqual({
      kopplade: 1,
      saknar_event: 0,
      event_utan_kop: 0,
      utan_session: 0,
    });
  });

  it("keeps counted purchase as kopplade when its event has internal visitor_id", () => {
    const purchases = [purchase({ id: "r-real" })];
    const events = [
      event({
        id: "e-int-vis",
        visitor_id: INTERNAL_VISITOR,
        event_metadata: { reservation_id: "r-real" },
      }),
    ];
    expect(
      computeV08PurchaseEventCheck(purchases, events, {
        internalVisitorIds: [INTERNAL_VISITOR],
      }),
    ).toEqual({
      kopplade: 1,
      saknar_event: 0,
      event_utan_kop: 0,
      utan_session: 0,
    });
  });

  it("does not count in-window event for out-of-window test reservation as event_utan_kop", () => {
    // Reservation created just before p_from (only in lookup pool); event inside window.
    const allReservations = [
      purchase({ id: "r-before-window", is_test_purchase: true }),
    ];
    const events = [
      event({
        id: "e-in-window",
        event_metadata: { reservation_id: "r-before-window" },
      }),
    ];
    expect(
      computeV08PurchaseEventCheck([], events, {
        allReservations,
      }),
    ).toEqual({
      kopplade: 0,
      saknar_event: 0,
      event_utan_kop: 0,
      utan_session: 0,
    });
  });

  it("does not count in-window event for out-of-window excluded reservation as event_utan_kop", () => {
    const allReservations = [
      purchase({
        id: "r-excl-before",
        user_id: EXCLUDED_USER,
        is_test_purchase: false,
      }),
    ];
    const events = [
      event({
        id: "e-in-window",
        event_metadata: { reservation_id: "r-excl-before" },
      }),
    ];
    expect(
      computeV08PurchaseEventCheck([], events, {
        allReservations,
        excludedProfileIds: [EXCLUDED_USER],
      }),
    ).toEqual({
      kopplade: 0,
      saknar_event: 0,
      event_utan_kop: 0,
      utan_session: 0,
    });
  });

  it("dedupes event_utan_kop per reservation_id when non-null", () => {
    const events = [
      event({
        id: "e1",
        event_metadata: { reservation_id: "orphan-same" },
      }),
      event({
        id: "e2",
        event_metadata: { reservation_id: "orphan-same" },
      }),
      event({
        id: "e3",
        event_metadata: { reservation_id: "orphan-other" },
      }),
      event({
        id: "e4",
        event_metadata: {},
      }),
      event({
        id: "e5",
        event_metadata: {},
      }),
    ];
    expect(computeV08PurchaseEventCheck([], events)).toEqual({
      kopplade: 0,
      saknar_event: 0,
      // 2 distinct non-null orphan ids + 2 null-id events
      event_utan_kop: 4,
      utan_session: 0,
    });
  });

  it("keeps a real customer event_utan_kop next to excluded noise", () => {
    const allReservations = [
      purchase({ id: "r-real" }),
      purchase({ id: "r-test", is_test_purchase: true }),
      purchase({ id: "r-excl", user_id: EXCLUDED_USER }),
    ];
    const purchases = [purchase({ id: "r-real" })];
    const events = [
      event({
        id: "e-orphan-real",
        event_metadata: { reservation_id: "missing-real" },
      }),
      event({
        id: "e-test",
        event_metadata: { reservation_id: "r-test" },
      }),
      event({
        id: "e-excl",
        user_id: EXCLUDED_USER,
        event_metadata: { reservation_id: "r-excl" },
      }),
      event({
        id: "e-linked",
        event_metadata: { reservation_id: "r-real" },
      }),
    ];
    expect(
      computeV08PurchaseEventCheck(purchases, events, {
        allReservations,
        excludedProfileIds: [EXCLUDED_USER],
      }),
    ).toEqual({
      kopplade: 1,
      saknar_event: 0,
      event_utan_kop: 1,
      utan_session: 0,
    });
  });
});
