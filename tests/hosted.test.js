import test from "node:test";
import assert from "node:assert/strict";
import { check } from "../supabase/functions/_shared/check.ts";
import { welcome } from "../supabase/functions/_shared/welcome.ts";
const payment = {
  status: "captured",
  captured: true,
  id: "pay_A",
  amount: 100,
  currency: "INR",
  order_id: "order_A",
  email: "a@example.invalid",
  payment_page_id: "page_A",
  amount_refunded: 0,
};
const order = {
  id: "order_A",
  amount: 100,
  amount_paid: 100,
  status: "paid",
  currency: "INR",
};
for (
  const [reason, change] of Object.entries({
    "": {},
    identity: { id: "other" },
    amount: { amount: 99 },
    currency: { currency: "USD" },
    email: { email: "" },
    refund: { amount_refunded: 1 },
    "wrong page": { payment_page_id: "other" },
    "no provider page evidence": {
      payment_page_id: null,
      notes: { payment_page_id: "page_A" },
    },
    "not captured": { status: "authorized" },
  })
) {
  test(
    "hosted verification " + (reason || "valid fixture"),
    () =>
      assert.equal(
        check(
          { ...payment, ...change },
          order,
          "pay_A",
          "order_A",
          "page_A",
          100,
        ),
        reason,
      ),
  );
}
test("failed payment", () =>
  assert.ok(
    check(
      { ...payment, status: "failed" },
      order,
      "pay_A",
      "order_A",
      "page_A",
      100,
    ),
  ));
for (const setup of [undefined, "https://example.invalid/setup"]) {
  test("welcome " + !!setup, () => {
    const mail = welcome(
      "<b> Student",
      payment.email,
      "https://example.invalid/course",
      setup,
    );
    assert.ok(
      mail.html.includes(setup ? "SET YOUR PASSWORD" : "ACCESS MY COURSE"),
    );
    assert.ok(mail.html.includes("&lt;b&gt;"));
    assert.ok(!mail.text.includes("[Password]"));
  });
}
