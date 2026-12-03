import { describe, it, expect } from "vitest";
import { computeDueDate, getMonthIsoBounds, resolvePerSessionUnit } from "../src/lib/attendanceBilling";

describe("attendanceBilling", () => {
  it("resolves PER_SESSION from pricing plan over student fallback", () => {
    expect(
      resolvePerSessionUnit(
        { fee_type: "MONTHLY", fee_amount: 300000 },
        { billing_type: "PER_SESSION", amount: 50000 }
      )
    ).toEqual({ isPerSession: true, unitAmount: 50000 });
  });

  it("skips MONTHLY students for per-session auto-billing", () => {
    expect(
      resolvePerSessionUnit(
        { fee_type: "MONTHLY", fee_amount: 300000 },
        null
      )
    ).toEqual({ isPerSession: false, unitAmount: 0 });
  });

  it("computes Jakarta month bounds", () => {
    const { startIso, endIso } = getMonthIsoBounds("2026-12");
    expect(startIso).toBe("2026-11-30T17:00:00.000Z");
    expect(endIso).toBe("2026-12-31T17:00:00.000Z");
  });

  it("clamps due_date day to 1..28", () => {
    const due = computeDueDate("2099-05", 31);
    expect(due).toBe("2099-05-28");
  });
});
