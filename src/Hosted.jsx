import BrandLogo from './BrandLogo';
import { openCheckout, useMetaPage } from './metaPixel';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Box,
  CalendarDays,
  CheckCircle2,
  Clock,
  LifeBuoy,
  Copy,
  MessageCircle,
  Video,
} from 'lucide-react';
import './payment-return.css';
import { db } from './lib';
import { askConfirm } from './components/ConfirmDialog';

export function hosted(c) {
  const id = import.meta.env.VITE_LANDING_COURSE_ID?.trim();
  return c.price > 0 && (id ? c.id === id : /3d printing millionaire/i.test(c.title));
}
function checkoutUrl() {
  // Keep older deployments with the retired ₹1 page on the current course checkout.
  const configured = import.meta.env.VITE_RAZORPAY_PAYMENT_PAGE_URL?.trim();
  const url =
    !configured || /\/(8WAazRc|pl_UDrt3tauv6xOl0)(?:[/?#]|$)/.test(configured)
      ? 'https://rzp.io/rzp/ooMIroA'
      : configured;
  if (!/^https:\/\/(?:pages\.razorpay\.com|rzp\.io|razorpay\.com)\/[^\s]+$/i.test(url || '')) {
    throw Error('Enrollment is temporarily unavailable. Please contact support.');
  }
  return url;
}

export function pay(c) {
  if (!c?.published || !hosted(c)) throw Error('Course unavailable.');
  openCheckout(checkoutUrl());
}

export function PaymentStart() {
  const [error, setError] = useState('');
  const started = React.useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (window.parent !== window) {
      // Deftform may redirect just the embedded frame.
      window.parent.postMessage('enrollment:submitted', location.origin);
      return;
    }
    try {
      openCheckout(checkoutUrl(), true);
    } catch (e) {
      setError(e.message);
    }
  }, []);
  return (
    <main className="payment-return">
      <section>
        <h1 role="status">{error || 'Opening Razorpay…'}</h1>
        {error && <Link to="/">Return home</Link>}
      </section>
    </main>
  );
}

function Celebration() {
  return (
    <div aria-hidden="true" className="thanks-art">
      <svg viewBox="0 0 300 142" width="300" height="142" fill="none">
        <ellipse cx="150" cy="131" rx="54" ry="5" fill="#f3ecdc" />
        <g transform="rotate(-8 150 74)" stroke="#2a2318" strokeWidth="2.6" strokeLinejoin="round">
          <path
            d="M98 57 144 19Q150 14 156 19L202 57V111Q202 118 195 118H105Q98 118 98 111Z"
            fill="#f3a923"
          />
          <rect x="110" y="28" width="80" height="78" rx="7" fill="#fffdf7" />
          <path d="M125 43H158M125 51H173" strokeLinecap="round" stroke="#c9c4b9" strokeWidth="3" />
          <path d="M98 57 150 91 202 57V111Q202 118 195 118H105Q98 118 98 111Z" fill="#ffda64" />
          <path
            d="M100 115 144 83Q150 79 156 83L200 115Q198 118 194 118H106Q102 118 100 115Z"
            fill="#ffc539"
          />
        </g>
        <path
          fill="#ffbf24"
          d="M217 14Q217 29 232 29Q217 29 217 44Q217 29 202 29Q217 29 217 14M75 78Q75 89 86 89Q75 89 75 100Q75 89 64 89Q75 89 75 78"
        />
        <g strokeLinecap="round" strokeWidth="4">
          <path d="M76 30q-14 0-10 10t-13 8M233 90q12-8 15 2t14 0" stroke="#8461dc" />
          <path d="m91 11 4 9m129 92 7 6" stroke="#ff7858" />
          <path d="m45 73 6-1m197-15 8-5" stroke="#289e91" />
        </g>
      </svg>
      {Array.from({ length: 48 }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        return (
          <i
            key={i}
            style={{
              '--dx': side * (48 + ((i * 83) % 320)) + 'px',
              '--dy': -(76 + ((i * 37) % 184)) + 'px',
              '--spin': side * (210 + i * 19) + 'deg',
              animationDelay: (i % 7) * 35 + 'ms',
            }}
          />
        );
      })}
    </div>
  );
}

const WORKSHOP_WHATSAPP_COMMUNITY_URL = 'https://chat.whatsapp.com/H3MZ8GxUQ7PALFxbR5AuIi';
const COURSE_WHATSAPP_COMMUNITY_URL =
  'https://chat.whatsapp.com/GbRwmsTVwR80W3Rx6k7moL?s=cl&p=a&iam=2';

function WhatsappCommunityCard({ workshop = false }) {
  const inviteUrl = workshop ? WORKSHOP_WHATSAPP_COMMUNITY_URL : COURSE_WHATSAPP_COMMUNITY_URL;
  const [status, setStatus] = useState('idle');
  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setStatus('copied');
      window.setTimeout(() => setStatus('idle'), 2600);
    } catch {
      setStatus('manual');
    }
  }
  return (
    <div className="thanks-whatsapp-card" role="region" aria-label="WhatsApp Community">
      <div className="thanks-whatsapp-head">
        <span className="thanks-whatsapp-badge" aria-hidden="true">
          <MessageCircle size={20} />
        </span>
        <div className="thanks-whatsapp-copy">
          <span className="thanks-whatsapp-eyebrow">WHATSAPP COMMUNITY</span>
          <strong>Join the 3dmillionaire Community</strong>
          <p>
            {workshop
              ? 'Get workshop reminders, live session links, and connect with fellow makers.'
              : 'Get live updates, maker discussions, and connect with fellow students.'}
          </p>
        </div>
      </div>
      <div className="thanks-whatsapp-actions">
        <a className="workshop-join" href={inviteUrl} target="_blank" rel="noopener noreferrer">
          <MessageCircle size={19} aria-hidden="true" />
          <span>Join WhatsApp Community</span>
          <ArrowRight size={17} aria-hidden="true" />
        </a>
        <button type="button" className="workshop-copy" onClick={copyInvite}>
          {status === 'copied' ? (
            <CheckCircle2 size={15} aria-hidden="true" />
          ) : (
            <Copy size={15} aria-hidden="true" />
          )}
          <span aria-live="polite">
            {status === 'copied' ? 'Invite link copied!' : 'Copy invite link'}
          </span>
        </button>
      </div>
      {status === 'manual' && (
        <input
          className="thanks-whatsapp-fallback"
          aria-label="WhatsApp community invite link"
          readOnly
          autoFocus
          onFocus={(e) => e.target.select()}
          value={inviteUrl}
        />
      )}
    </div>
  );
}

export function Confirmation({ failed = false, workshop = false }) {
  const embeddedWorkshop = workshop && window.parent !== window;
  useMetaPage(failed || embeddedWorkshop ? null : workshop ? 'workshop-thanks' : 'thanks');
  useEffect(() => {
    if (embeddedWorkshop) window.parent.postMessage('enrollment:submitted', location.origin);
  }, [embeddedWorkshop]);
  if (!failed && workshop)
    return (
      <main className="thanks-page thanks-workshop">
        <Link className="thanks-brand" to="/workshop" aria-label="3dmillionaire workshop">
          <BrandLogo />
        </Link>
        <section aria-labelledby="thanks-title">
          <div className="thanks-desktop-grid">
            <div className="thanks-col-main">
              <Celebration />
              <div className="thanks-kicker">
                <CheckCircle2 size={14} aria-hidden="true" />
                <span>REGISTRATION CONFIRMED</span>
              </div>
              <h1 id="thanks-title">You’re registered!</h1>
              <p className="thanks-lead">
                Your seat is reserved. Join our WhatsApp community for session reminders and
                updates.
              </p>

              <div className="thanks-workshop-card">
                <div className="thanks-workshop-head">
                  <span className="thanks-icon-tile" aria-hidden="true">
                    <Video size={19} />
                  </span>
                  <div>
                    <small>LIVE ONLINE SESSION</small>
                    <strong>Start Your Own 3D Printing Business From Home</strong>
                  </div>
                </div>
                <div className="thanks-workshop-meta">
                  <span>
                    <CalendarDays size={15} aria-hidden="true" />
                    <time dateTime="2026-12-27">Sunday, 27 Dec 2026</time>
                  </span>
                  <span>
                    <Clock size={15} aria-hidden="true" />
                    <time dateTime="11:00">11:00 AM IST</time>
                  </span>
                </div>
              </div>
            </div>
            <div className="thanks-col-side">
              <ol className="thanks-steps-list" aria-label="Next steps">
                <li>
                  <span className="thanks-step-num" aria-hidden="true">
                    1
                  </span>
                  <div>
                    <strong>Save the session time</strong>
                    <span>Join 10 minutes early on Sunday, 27 Dec 2026 at 11:00 AM IST.</span>
                  </div>
                </li>
                <li>
                  <span className="thanks-step-num" aria-hidden="true">
                    2
                  </span>
                  <div>
                    <strong>Join the WhatsApp group</strong>
                    <span>We’ll share the live joining link and workshop updates there.</span>
                  </div>
                </li>
              </ol>
              <WhatsappCommunityCard workshop />
            </div>
          </div>
        </section>
        <footer>
          <Link to="/contact">
            <LifeBuoy size={15} />
            Contact support
          </Link>
          <span />
          <Link to="/workshop">Back to workshop</Link>
        </footer>
      </main>
    );
  if (!failed)
    return (
      <main className="thanks-page">
        <Link className="thanks-brand" to="/" aria-label="3dmillionaire home">
          <BrandLogo />
        </Link>
        <section aria-labelledby="thanks-title">
          <div className="thanks-desktop-grid">
            <div className="thanks-col-main">
              <Celebration />
              <div className="thanks-kicker">
                <CheckCircle2 size={14} aria-hidden="true" />
                <span>ENROLLMENT CONFIRMED</span>
              </div>
              <h1 id="thanks-title">Thank you!</h1>
              <p className="thanks-lead">
                Once we verify your payment, we’ll send your course access link to the email you
                used at checkout.
              </p>

              <div className="thanks-course">
                <span className="thanks-icon-tile" aria-hidden="true">
                  <Box size={20} />
                </span>
                <div className="thanks-course-info">
                  <small>YOUR COURSE</small>
                  <strong>3D Printing Millionaire</strong>
                </div>
                <span className="thanks-status-pill">Confirmed</span>
              </div>

              <Link className="thanks-login" to="/login?next=/app/learning">
                Sign in to my courses <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>

            <div className="thanks-col-side">
              <ol className="thanks-steps-list" aria-label="Next steps">
                <li>
                  <span className="thanks-step-num" aria-hidden="true">
                    1
                  </span>
                  <div>
                    <strong>Check your inbox</strong>
                    <span>Look for your access email (check Spam or Promotions if needed).</span>
                  </div>
                </li>
                <li>
                  <span className="thanks-step-num" aria-hidden="true">
                    2
                  </span>
                  <div>
                    <strong>Join the community</strong>
                    <span>Connect with fellow makers and get live updates on WhatsApp.</span>
                  </div>
                </li>
              </ol>

              <WhatsappCommunityCard />
            </div>
          </div>
        </section>
        <footer>
          <Link to="/contact">
            <LifeBuoy size={15} />
            Contact support
          </Link>
          <span />
          <Link to="/">Back home</Link>
        </footer>
      </main>
    );
  return (
    <main className="payment-return">
      <section>
        <BrandLogo />
        <h1>Payment incomplete</h1>
        <p>
          If you weren’t charged, you can try again without filling out the form. If money left your
          account, contact support before paying again.
        </p>
        <div>
          <Link to="/payment/start" replace>
            Retry payment
          </Link>
          <Link to="/">Return home</Link>
        </div>
        <Link to="/contact">Contact support</Link>
      </section>
    </main>
  );
}
export function HostedAdmin() {
  const [rows, setRows] = useState([]),
    [message, set] = useState(''),
    [busy, lock] = useState(false);
  async function run(action = 'list', id) {
    lock(true);
    try {
      const { data, error } = await db.functions.invoke('hosted-admin', {
        body: { action, id },
      });
      if (error) throw error;
      setRows(data.rows || []);
      set(data.message || '');
    } catch {
      set('Unable to complete this request. Refresh and check status.');
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    if (db) run();
  }, []);
  if (!db) return null;
  const tone = (s) =>
    s === 'paid' || s === 'accepted'
      ? 'green'
      : s === 'review' || s === 'pending' || s === 'retrying'
        ? 'amber'
        : s === 'failed' || s === 'refunded' || s === 'disputed' || s === 'blocked'
          ? 'red'
          : '';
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
          {busy ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      <form
        className="inlineform hosted-reconcile-form"
        onSubmit={(e) => {
          e.preventDefault();
          run('reconcile', e.target.payment.value.trim());
        }}
      >
        <input
          name="payment"
          required
          pattern="pay_[a-zA-Z0-9]+"
          placeholder="Razorpay payment ID (e.g. pay_Q123abc)"
          aria-label="Payment ID"
        />
        <button className="btn" disabled={busy}>
          Reconcile payment
        </button>
      </form>
      {message && (
        <p className="admin-status-note" role="status">
          {message}
        </p>
      )}
      {rows.length === 0 ? (
        <div className="admin-inline-empty">
          No hosted payment records yet. Completed Razorpay Payment Page sales appear here
          automatically.
        </div>
      ) : (
        <div className="hosted-sales-list">
          {rows.map((r) => (
            <details className="hosted-sale-row" key={r.payment_id}>
              <summary>
                <span className="hosted-sale-id">{r.payment_id}</span>
                <span className="hosted-sale-meta">
                  <span className={'pill ' + tone(r.state)}>{r.state}</span>
                  {r.mail && <span className={'pill ' + tone(r.mail)}>mail: {r.mail}</span>}
                  {r.reason && <span className="hosted-sale-reason">{r.reason}</span>}
                </span>
              </summary>
              <div className="hosted-sale-body">
                <div className="hosted-sale-grid">
                  <div>
                    <small>Customer</small>
                    <b>{r.name || '—'}</b>
                    <span>{r.email || '—'}</span>
                  </div>
                  <div>
                    <small>Course &amp; order</small>
                    <b>{r.title || '—'}</b>
                    <span>{r.order_id || '—'}</span>
                  </div>
                  <div>
                    <small>Amount</small>
                    <b>
                      {typeof r.amount === 'number'
                        ? `${(r.amount / 100).toLocaleString('en-IN')} ${r.currency || 'INR'}`
                        : '—'}
                    </b>
                    <span>{r.paid_at ? new Date(r.paid_at).toLocaleString() : '—'}</span>
                  </div>
                  <div>
                    <small>Access &amp; email</small>
                    <b>Enrollment {r.enrolled ? 'active' : 'inactive'}</b>
                    <span>
                      {r.attempts || 0} attempt(s)
                      {r.mail_error ? ` · ${r.mail_error}` : ''}
                    </span>
                  </div>
                </div>
                {r.enrolled && ['accepted', 'failed', 'review'].includes(r.mail) && (
                  <div className="hosted-sale-actions">
                    <button
                      type="button"
                      className="btn secondary admin-compact-btn"
                      disabled={busy}
                      onClick={async () => {
                        const ok = await askConfirm({
                          title: 'Send welcome email?',
                          message:
                            'Send a new welcome email? Check SMTP logs first to avoid duplicates.',
                          confirmLabel: 'Send email',
                          tone: 'warning',
                        });
                        if (ok) run('resend', r.payment_id);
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
