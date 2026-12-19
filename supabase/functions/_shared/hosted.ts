import { gateway, service } from "./common.ts";
import { check } from "./check.ts";
export async function read(q: any) {
  const { data, error } = await q;
  if (error) throw Error("Database operation failed");
  return data;
}
export async function processHosted(id: string, expected?: string) {
  if (!/^pay_[a-zA-Z0-9]+$/.test(id)) throw Error("Invalid ID");
  const db = service(), p = await gateway("payments/" + id), order = p.order_id;
  const course = Deno.env.get("COURSE_ID"),
    page = Deno.env.get("RAZORPAY_PAYMENT_PAGE_ID") || "";
  const c = course
    ? await read(
      db.from("courses").select("price").eq("id", course).eq("published", true)
        .maybeSingle(),
    )
    : null;
  const o = /^order_[a-zA-Z0-9]+$/.test(order || "")
    ? await gateway("orders/" + order)
    : {};
  const reason = check(p, o, id, expected ?? order, page, c?.price);
  const email = String(p.email || "").trim().toLowerCase();
  const name = String(
    p.notes?.name || p.notes?.full_name || p.notes?.["Full Name"] || "",
  ).replace(/[\r\n<>]/g, "").trim().slice(0, 100);
  const record = {
    payment_id: id,
    order_id: order,
    email,
    name,
    phone: p.contact,
    amount: p.amount,
    currency: p.currency,
    paid_at: p.created_at ? new Date(p.created_at * 1000).toISOString() : null,
  };
  const review = (reason: string) =>
    read(
      db.rpc("hosted_commit", {
        x: {
          ...record,
          reason,
          state: p.status === "failed" ? "failed" : "review",
        },
      }),
    );
  if (reason) return review(reason);
  if (Deno.env.get("HOSTED_PAGE_EVIDENCE_VERIFIED") !== "true") {
    return review("Test mode association not verified");
  }
  const old = await read(
    db.from("orders").select("gateway_payment_id").eq("gateway_order_id", order)
      .maybeSingle(),
  );
  if (old) {
    return old.gateway_payment_id === id ? undefined : review("order conflict");
  }
  const lookup = () =>
    read(db.rpc("hosted_user", { address: email }).maybeSingle());
  let user = await lookup();
  if (!user) {
    if (!name) return review("missing customer name");
    const { error } = await db.auth.admin.createUser({
      email,
      email_confirm: false,
      password: crypto.randomUUID() + crypto.randomUUID(),
      app_metadata: { hosted_student: true },
      user_metadata: { name },
    });
    user = await lookup();
    if (!user || error && !user.uid) throw Error("Account creation failed");
  }
  if (!user.confirmed && !user.managed) {
    return review("unverified existing account");
  }
  const profile = await read(
    db.from("profiles").select("name").eq("id", user.uid).maybeSingle(),
  );
  if (!name && !profile?.name) return review("missing customer name");
  await read(
    db.rpc("hosted_commit", {
      x: {
        ...record,
        name: name || profile.name,
        course_id: course,
        student: user.uid,
        state: "paid",
      },
    }),
  );
}
