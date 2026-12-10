import { describe, expect, it } from "vitest";
import {
  isPaymentStatusPaid,
  isPaymentStatusRefunded,
  ORDER_RESERVATION_PAYMENT_STATUSES,
} from "@/lib/reservations/payment-status";

describe("order reservation payment_status helpers", () => {
  it("lists refunded statuses after migration 322", () => {
    expect(ORDER_RESERVATION_PAYMENT_STATUSES).toContain("refunded");
    expect(ORDER_RESERVATION_PAYMENT_STATUSES).toContain("partially_refunded");
  });

  it("counts only paid as revenue-paid", () => {
    expect(isPaymentStatusPaid("paid")).toBe(true);
    expect(isPaymentStatusPaid("refunded")).toBe(false);
    expect(isPaymentStatusPaid("partially_refunded")).toBe(false);
    expect(isPaymentStatusPaid("pending")).toBe(false);
  });

  it("detects refund outcomes", () => {
    expect(isPaymentStatusRefunded("refunded")).toBe(true);
    expect(isPaymentStatusRefunded("partially_refunded")).toBe(true);
    expect(isPaymentStatusRefunded("paid")).toBe(false);
  });
});
