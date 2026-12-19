import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "./payment-return.css";
import { db } from "./lib";

export function hosted(c) {
  const id = import.meta.env.VITE_LANDING_COURSE_ID?.trim();
  return c.price > 0 &&
    (id ? c.id === id : /3d printing millionaire/i.test(c.title));
}
function checkoutUrl() {
  const url = import.meta.env.VITE_RAZORPAY_PAYMENT_PAGE_URL?.trim();
  if (
    !import.meta.env.VITE_LANDING_COURSE_ID?.trim() ||
    !/^https:\/\/(?:pages\.razorpay\.com|rzp\.io|razorpay\.com)\/[^\s]+$/i.test(
      url || "",
    )
  ) {
    throw Error(
      "Enrollment is temporarily unavailable. Please contact support.",
    );
  }
  return url;
}

export function pay(c) {
  if (!c?.published || !hosted(c)) throw Error("Course unavailable.");
  location.assign(checkoutUrl());
}

export function PaymentStart() {
  const [error, setError] = useState("");
  useEffect(() => {
    if (window.parent !== window) {
      // Deftform may redirect just the embedded frame.
      window.parent.postMessage("enrollment:submitted", location.origin);
      return;
    }
    try { location.replace(checkoutUrl()); }
    catch (e) { setError(e.message); }
  }, []);
  return <main className="payment-return"><section>
    <h1 role="status">{error || "Opening Razorpay…"}</h1>
    {error && <Link to="/">Return home</Link>}
  </section></main>;
}

export function Confirmation({ failed = false }) {
  return <main className="payment-return"><section>
    <strong>3dmillionaire</strong>
    <h1>{failed ? "Payment incomplete" : "Thank you!"}</h1>
    <p>{failed
      ? "If you weren’t charged, you can try again without filling out the form. If money left your account, contact support before paying again."
      : "Once your payment is verified, we’ll email your course access details. Use the email you entered at checkout to sign in."}</p>
    <div>
      {failed ? <Link to="/payment/start" replace>Retry payment</Link>
        : <Link to="/login?next=/app/learning">Student login</Link>}
      <Link to="/">Return home</Link>
    </div>
    <Link to="/contact">Contact support</Link>
  </section></main>;
}
export function HostedAdmin() {
  const [rows, setRows] = useState([]),
    [message, set] = useState(""),
    [busy, lock] = useState(false);
  async function run(action = "list", id) {
    lock(true);
    try {
      const { data, error } = await db.functions.invoke("hosted-admin", {
        body: { action, id },
      });
      if (error) throw error;
      setRows(data.rows || []);
      set(data.message || "");
    } catch {
      set("Unable to complete this request. Refresh and check status.");
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    if (db) run();
  }, []);
  if (!db) return null;
  const tone = (s) =>
    s === "paid" || s === "accepted"
      ? "green"
      : s === "review" || s === "pending" || s === "retrying"
      ? "amber"
      : s === "failed" || s === "refunded" || s === "disputed" || s === "blocked"
      ? "red"
      : "";
  return (
    <section className="card adminpanel hosted-admin-card">
      <div className="admin-card-head">
        <div>
          <h2>Hosted payments</h2>
          <p className="muted">
            Reconcile Razorpay Payment Page transactions and resend welcome emails.
          </p>
        </div>
        <button
          type="button"
          className="btn secondary admin-compact-btn"
          disabled={busy}
          onClick={() => run()}
        >
          {busy ? "Refreshing…" : "Refresh"}
        </button>
      </div>
      <form
        className="inlineform hosted-reconcile-form"
        onSubmit={(e) => {
          e.preventDefault();
          run("reconcile", e.target.payment.value.trim());
        }}
      >
        <input
          name="payment"
          required
          pattern="pay_[a-zA-Z0-9]+"
          placeholder="Razorpay payment ID (e.g. pay_Q123abc)"
          aria-label="Payment ID"
        />
        <button className="btn" disabled={busy}>Reconcile payment</button>
      </form>
      {message && (
        <p className="admin-status-note" role="status">{message}</p>
      )}
      {rows.length === 0 ? (
        <div className="admin-inline-empty">
          No hosted payment records yet. Completed Razorpay Payment Page sales appear here automatically.
        </div>
      ) : (
        <div className="hosted-sales-list">
          {rows.map((r) => (
            <details className="hosted-sale-row" key={r.payment_id}>
              <summary>
                <span className="hosted-sale-id">{r.payment_id}</span>
                <span className="hosted-sale-meta">
                  <span className={"pill " + tone(r.state)}>{r.state}</span>
                  {r.mail && (
                    <span className={"pill " + tone(r.mail)}>mail: {r.mail}</span>
                  )}
                  {r.reason && (
                    <span className="hosted-sale-reason">{r.reason}</span>
                  )}
                </span>
              </summary>
              <div className="hosted-sale-body">
                <div className="hosted-sale-grid">
                  <div>
                    <small>Customer</small>
                    <b>{r.name || "—"}</b>
                    <span>{r.email || "—"}</span>
                  </div>
                  <div>
                    <small>Course &amp; order</small>
                    <b>{r.title || "—"}</b>
                    <span>{r.order_id || "—"}</span>
                  </div>
                  <div>
                    <small>Amount</small>
                    <b>
                      {typeof r.amount === "number"
                        ? `${(r.amount / 100).toLocaleString("en-IN")} ${r.currency || "INR"}`
                        : "—"}
                    </b>
                    <span>{r.paid_at ? new Date(r.paid_at).toLocaleString() : "—"}</span>
                  </div>
                  <div>
                    <small>Access &amp; email</small>
                    <b>Enrollment {r.enrolled ? "active" : "inactive"}</b>
                    <span>
                      {r.attempts || 0} attempt(s)
                      {r.mail_error ? ` · ${r.mail_error}` : ""}
                    </span>
                  </div>
                </div>
                {r.enrolled && ["accepted", "failed", "review"].includes(r.mail) && (
                  <div className="hosted-sale-actions">
                    <button
                      type="button"
                      className="btn secondary admin-compact-btn"
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(
                            "Send a new welcome email? Check SMTP logs first to avoid duplicates.",
                          )
                        ) run("resend", r.payment_id);
                      }}
                    >
                      Retry / resend welcome
                    </button>
                  </div>
                )}
              </div>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
