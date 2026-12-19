export function check(
  p: any,
  o: any,
  id: string,
  order: string,
  page: string,
  price: number,
) {
  if (!page || !Number.isSafeInteger(price) || price <= 0) {
    return "configuration";
  }
  if (p.id !== id || !order || p.order_id !== order || o.id !== order) {
    return "identity";
  }
  if (p.status !== "captured" || p.captured !== true || o.status !== "paid") {
    return "not captured";
  }
  if (p.amount_refunded !== 0 || p.refund_status != null) return "refund";
  if (p.amount !== price || o.amount !== price || o.amount_paid !== price) {
    return "amount";
  }
  if (p.currency !== "INR" || o.currency !== "INR") return "currency";
  const ids = [p.payment_page_id, o.payment_page_id].filter(Boolean);
  if (!ids.length) return "no provider page evidence";
  if (ids.some((v) => v !== page)) return "wrong page";
  if (
    typeof p.email !== "string" ||
    !/^[-a-zA-Z0-9._+%]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(p.email) ||
    p.email.length > 254
  ) return "email";
  return "";
}
