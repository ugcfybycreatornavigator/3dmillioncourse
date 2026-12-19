import { cors, reply, service, userFor } from "../_shared/common.ts";
import { processHosted, read } from "../_shared/hosted.ts";
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = service();
  try {
    const user = await userFor(req);
    if (
      !await read(
        db.from("admins").select("user_id").eq("user_id", user.id)
          .maybeSingle(),
      )
    ) return reply({}, 403);
    const { action, id } = await req.json();
    let message = "";
    if (action !== "list") {
      if (
        !/^pay_[a-zA-Z0-9]+$/.test(id) ||
        !["reconcile", "resend"].includes(action)
      ) return reply({}, 400);
      await read(
        db.from("hosted_history").insert({
          payment_id: id,
          actor: user.id,
          action,
        }),
      );
      if (action === "reconcile") {
        await processHosted(id);
        message = "Payment checked. See status below.";
      } else {
        const now = new Date().toISOString();
        const result = await read(
          db.from("hosted_sales").update({
            mail: "pending",
            next_try: now,
            resent_at: now,
            tries: 0,
            updated_at: now,
          }).eq("payment_id", id).eq("state", "paid").in("mail", [
            "failed",
            "review",
            "accepted",
          ]).or(
            "resent_at.is.null,resent_at.lt." +
              new Date(Date.now() - 900000).toISOString(),
          ).select("payment_id"),
        );
        message = result.length
          ? "Queued"
          : "Unavailable or sent within 15 minutes.";
      }
    }
    const rows = await read(
      db.from("hosted_sales").select("*,courses(title)").order("updated_at", {
        ascending: false,
      }).limit(100),
    );
    const enrolled = await read(
      db.from("enrollments").select("user_id,course_id").in(
        "user_id",
        rows.map((r: any) => r.student).filter(Boolean),
      ),
    );
    for (const r of rows) {
      r.title = r.courses?.title;
      r.enrolled = enrolled.some((e: any) =>
        r.student === e.user_id && r.course_id === e.course_id
      );
    }
    return reply({ rows, message });
  } catch {
    return reply({ error: "Request failed" }, 400);
  }
});
