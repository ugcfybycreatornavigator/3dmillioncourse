import assert from "node:assert/strict";

Deno.test("CRM opt-in through WhatsApp worker and provider responses", async () => {
  const originalServe = Deno.serve, originalFetch = globalThis.fetch;
  const config: Record<string, string> = {
    SUPABASE_URL: "https://db.invalid",
    SUPABASE_SERVICE_ROLE_KEY: "test",
    APP_ORIGIN: "https://app.invalid",
    AUTOMATION_WORKER_SECRET: "test",
    TURBODEV_WEBHOOK_URL: "https://provider.invalid/send",
    TURBODEV_PAYLOAD_CONFIRMED: "false",
  };
  const previous = Object.fromEntries(
    Object.keys(config).map((k) => [k, Deno.env.get(k)]),
  );
  for (const [k, v] of Object.entries(config)) Deno.env.set(k, v);
  let handler!: (r: Request) => Promise<Response>;
  Deno.serve = ((fn: typeof handler) => {
    handler = fn;
  }) as unknown as typeof Deno.serve;
  const phone = "+12025550123";
  let job: any,
    consent = true,
    claims = 0,
    calls = 0,
    logs = 0,
    status = "",
    accepted = true;
  globalThis.fetch = async (input, init) => {
    const r = new Request(input, init), path = new URL(r.url).pathname;
    const json = (x: unknown) => Response.json(x);
    if (path.endsWith("/crm_leads")) {
      if (r.method === "POST") return json({ id: "lead" });
      return json(
        r.url.includes("visitor_key")
          ? []
          : [{ phone, whatsapp_opt_in: consent }],
      );
    }
    if (path.endsWith("/communication_outbox")) {
      if (r.method === "POST") job = await r.json();
      else status = (await r.json()).status;
      return json([]);
    }
    if (path.endsWith("/claim_whatsapp_jobs")) {
      claims++;
      return json([{ ...job, id: "job", attempts: 1 }]);
    }
    if (path.endsWith("/orders")) return json([{ status: job.paymentStatus }]);
    if (path === "/send") {
      calls++;
      assert.equal(r.headers.get("authorization"), null);
      assert.equal(r.headers.get("idempotency-key"), "job");
      assert.deepEqual(await r.json(), {
        event: job.order_id ? "payment.verified" : "enquiry.submitted",
        event_id: "job",
        phone,
        message: job.body,
        brand: "3dmillionaire",
      });
      return json({ success: accepted });
    }
    if (path.endsWith("/crm_messages")) {
      logs++;
      return json([]);
    }
    throw Error(path);
  };
  try {
    await import("../supabase/functions/crm/index.ts");
    for (const opt of [false, true]) {
      const res = await handler(
        new Request("https://db.invalid/crm", {
          method: "POST",
          headers: { origin: config.APP_ORIGIN },
          body: JSON.stringify({
            action: "capture",
            visitor_key: crypto.randomUUID(),
            submitted: true,
            name: "Test",
            email: "test@example.org",
            phone,
            whatsapp_opt_in: opt,
          }),
        }),
      );
      assert.equal(res.status, 200, await res.text());
      assert.equal(!!job, opt);
    }
    assert.equal(job.channel, "whatsapp");
    await import("../supabase/functions/automation-worker/index.ts");
    const run = (key = "test") =>
      handler(
        new Request("https://db.invalid/worker?scope=whatsapp", {
          method: "POST",
          headers: { "x-worker-secret": key },
        }),
      );
    assert.equal((await run("wrong")).status, 401);
    assert.equal((await run()).status, 503);
    assert.equal(claims, 0);
    Deno.env.set("TURBODEV_PAYLOAD_CONFIRMED", "true");
    consent = false;
    await run();
    assert.equal(status, "dead");
    assert.equal(calls, 0);
    consent = true;
    accepted = false;
    await run();
    assert.equal(status, "queued");
    assert.equal(logs, 0);
    accepted = true;
    await run();
    assert.equal(status, "sent");
    assert.equal(logs, 1);
    assert.equal(calls, 2);
    job.order_id = "order";
    job.idempotency_key = "paid-whatsapp:order";
    job.paymentStatus = "refunded";
    await run();
    assert.equal(calls, 2);
    job.paymentStatus = "paid";
    await run();
    assert.equal(calls, 3);
    assert.equal(status, "sent");
  } finally {
    Deno.serve = originalServe;
    globalThis.fetch = originalFetch;
    for (const [k, v] of Object.entries(previous)) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
});

Deno.test("signed form captures explicit WhatsApp consent only", async () => {
  const { handle } = await import(
    "../supabase/functions/deftform-webhook/index.ts"
  );
  const form = crypto.randomUUID(),
    secret = crypto.randomUUID(),
    enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const prev = [
    Deno.env.get("DEFTFORM_FORM_ID"),
    Deno.env.get("DEFTFORM_WEBHOOK_SECRET"),
  ];
  Deno.env.set("DEFTFORM_FORM_ID", form);
  Deno.env.set("DEFTFORM_WEBHOOK_SECRET", secret);
  try {
    for (const response of ["yes", ["Yes"], false, "no", undefined]) {
      const body = JSON.stringify({
        id: crypto.randomUUID(),
        form_id: form,
        data: [
          { label: "Email", response: "test@example.org" },
          { custom_key: "phone", response: "99999 99999" },
          { custom_key: "whatsapp_opt_in", response },
        ],
      });
      const signature = Array.from(
        new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(body))),
        (b) => b.toString(16).padStart(2, "0"),
      ).join("");
      let saved: any;
      const db = () => ({
        from: () => ({
          upsert: (lead: unknown) => {
            saved = lead;
            return { error: null };
          },
        }),
      });
      const r = await handle(
        new Request("https://db.invalid", {
          method: "POST",
          body,
          headers: { "X-Deftform-Signature-256": "sha256=" + signature },
        }),
        db as any,
      );
      assert.equal(r.status, 200);
      assert.equal(saved.phone, "+919999999999");
      assert.equal(
        saved.whatsapp_opt_in,
        response === "yes" || Array.isArray(response),
      );
    }
  } finally {
    ["DEFTFORM_FORM_ID", "DEFTFORM_WEBHOOK_SECRET"].forEach((k, i) =>
      prev[i] === undefined ? Deno.env.delete(k) : Deno.env.set(k, prev[i]!)
    );
  }
});
