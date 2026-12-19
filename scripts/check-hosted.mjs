const e = process.env;
const problems = [];
for (
  const key of [
    "VITE_SUPABASE_URL",
    "VITE_SUPABASE_ANON_KEY",
    "VITE_LANDING_COURSE_ID",
    "VITE_RAZORPAY_PAYMENT_PAGE_URL",
    "RAZORPAY_PAYMENT_PAGE_ID",
    "RAZORPAY_KEY_ID",
    "RAZORPAY_KEY_SECRET",
    "RAZORPAY_WEBHOOK_SECRET",
    "COURSE_ID",
    "SMTP_HOST",
    "SMTP_FROM_EMAIL",
    "AUTOMATION_WORKER_SECRET",
  ]
) {
  if (!e[key]?.trim()) problems.push(key);
}
if (!e.SMTP_PASS && !e.SMTP_PASSWORD) problems.push("SMTP_PASSWORD");
if (e.SMTP_PORT !== "465" || e.SMTP_SECURE === "false") {
  problems.push("SMTP_PORT / SMTP_SECURE");
}
if (!/^https:\/\/[^/]+\/?$/.test(e.APP_URL || e.APP_ORIGIN || "")) {
  problems.push("APP_URL (HTTPS origin)");
}
if (e.COURSE_ID && e.COURSE_ID !== e.VITE_LANDING_COURSE_ID) {
  problems.push("COURSE_ID mismatch");
}
if (e.VITE_DEMO_MODE !== "false") problems.push("VITE_DEMO_MODE");
if (e.HOSTED_PAGE_EVIDENCE_VERIFIED !== "true") {
  problems.push("HOSTED_PAGE_EVIDENCE_VERIFIED (requires test evidence)");
}
console.log(
  problems.length
    ? "Missing or invalid: " + problems.join(", ")
    : "Local settings present. Remote secrets not inspected.",
);
process.exitCode = Number(!!problems.length);
