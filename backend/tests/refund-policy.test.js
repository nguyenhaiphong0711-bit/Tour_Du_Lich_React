const { test } = require("node:test");
const assert = require("node:assert/strict");
const { assess } = require("../helpers/refund-policy.helper");
const now = new Date("2027-01-01T00:00:00.000Z");
const orderAt = hours => ({
  paymentStatus: "unpaid",
  paidAmount: 101,
  total: 500,
  items: [{ departureDate: new Date(+now + hours * 3600000) }]
});
test("Chính sách hoàn dùng số thực thu và các mốc 24/48 giờ", () => {
  assert.deepEqual(assess(orderAt(48), now), {
    capturedAmount: 101,
    earliestDepartureAt: new Date(+now + 48 * 3600000),
    hoursRemaining: 48,
    eligible: true,
    rate: 1,
    refundAmount: 101
  });
  assert.equal(assess(orderAt(47.99), now).refundAmount, 50);
  assert.equal(assess(orderAt(24), now).refundAmount, 50);
  assert.equal(assess(orderAt(23.99), now).refundAmount, 0);
  assert.equal(assess({ paymentStatus: "paid", total: 900, items: orderAt(72).items }, now).refundAmount, 900);
  assert.equal(assess({ paymentStatus: "unpaid", paidAmount: 0, items: [] }, now).eligible, false);
});
