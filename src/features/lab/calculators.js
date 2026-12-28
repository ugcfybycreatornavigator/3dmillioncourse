export const money = (n) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number.isFinite(n) ? n : 0);
export function businessMetrics({
  investment = 0,
  fixedMonthly = 0,
  price = 0,
  variable = 0,
  orders = 0,
  months = 12,
}) {
  const revenue = Number(price) * Number(orders),
    contribution = Number(price) - Number(variable);
  const profit = revenue - Number(orders) * Number(variable) - Number(fixedMonthly);
  const breakEven = contribution > 0 ? Math.ceil(Number(fixedMonthly) / contribution) : null;
  const payback = profit > 0 ? Number(investment) / profit : null;
  const roi =
    Number(investment) > 0
      ? ((profit * Number(months) - Number(investment)) / Number(investment)) * 100
      : null;
  return { revenue, profit, breakEven, payback, roi, contribution };
}
