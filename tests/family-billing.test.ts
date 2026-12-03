import { describe, it, expect } from "vitest";
import { buildMonthlyDrafts } from "../src/lib/fees";
import { buildFeeWaMessage } from "../src/lib/whatsapp";
describe("family billing", () => {
  it("keeps the student discount in the monthly draft exactly once after prorating", () => {
    const result = buildMonthlyDrafts([{ id: "s", name: "Ani", fee_amount: 310000, fee_type: "MONTHLY", pricing_plan_id: null, start_date: "2026-12-16", discount_amount: 10000 }], [], new Map(), new Set(), { period: "2026-12", prorate: true });
    expect(result.drafts[0].amount).toBe(150000);
  });
  it("names family invoices in WhatsApp when no single student is attached", () => {
    expect(buildFeeWaMessage({ period: "2026-12", amount: 150000, due_date: "2026-12-10", description: "Ani dan Budi", students: null }, {})).toContain("Ani dan Budi");
  });
});
