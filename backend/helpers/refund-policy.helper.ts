export {};
const capturedAmount = order => order.paymentStatus === "paid"
  ? Math.max(0, Number(order.total) || 0)
  : Math.max(0, Number(order.paidAmount) || 0);
const assess = (order, now = new Date()) => {
  const departureTimes = (order.items || []).map(item => +new Date(item.departureDate)).filter(Number.isFinite);
  const earliestDepartureAt = departureTimes.length ? Math.min(...departureTimes) : NaN;
  const hoursRemaining = (earliestDepartureAt - +now) / 3600000;
  const captured = capturedAmount(order);
  const eligible = Number.isFinite(hoursRemaining) && hoursRemaining >= 24;
  const rate = hoursRemaining >= 48 ? 1 : 0.5;
  return {
    capturedAmount: captured,
    earliestDepartureAt: Number.isFinite(earliestDepartureAt) ? new Date(earliestDepartureAt) : null,
    hoursRemaining: Number.isFinite(hoursRemaining) ? hoursRemaining : null,
    eligible,
    rate: eligible ? rate : 0,
    refundAmount: eligible ? Math.floor(captured * rate) : 0
  };
};
module.exports = { capturedAmount, assess };
