import Support, { SupportPopup } from './features/support/Support';
import { EmailMarketingPanel } from './features/marketing/email/EmailMarketingPanel';
import UniversalSearch from './features/search/UniversalSearch';
import { DialogHost, askConfirm } from './components/ConfirmDialog';
import { Headphones, Mail } from 'lucide-react';
import LessonVideo, { preloadLessonVideo, clearLessonVideoCache } from './LessonVideo';
import AccountSettings from './features/auth/AccountSettings';
import LearningCard from './LearningCard';
import BrandLogo from './BrandLogo';
import WorkspaceLoader from './components/WorkspaceLoader';
import { ToolAccessProvider, ToolAdmin, ToolGate, ToolStatus } from './features/lab/ToolAccess';
import PrivacyPolicyPage from './features/marketing/privacy-policy';
import TermsPage from './features/marketing/terms-and-conditions';
import RefundPolicyPage from './features/marketing/refund-policy';
import ContactPage from './features/marketing/contact';
import { CourseLandingPage } from './features/marketing/CourseLandingPage';
import FreeTools from './features/free/FreeTools';
import CommunityV2 from './features/community/Community';
import OtpInput, { emptyOtp } from './features/auth/OtpInput';
import AdminAuth, { AdminAccessDenied, syncAdminAccess } from './features/auth/AdminAuth';
import { DeviceLimitGate, ActiveDevicesCard } from './features/auth/DeviceLimitGate';
import {
  registerDevice,
  heartbeatDevice,
  replaceDevice,
  unregisterDevice,
} from './features/auth/devices';
import { Builder, MediaField } from './Builder';
import { orderedLessons } from './hierarchy';
import { playbackFor, inlineFrameLesson } from './media';
import { LabOverview, TOOL_NAV, LAUNCH_NAV } from './features/lab/Lab';
import Lab from './features/lab/Lab';
import React, { useState, useEffect, useContext, createContext } from 'react';
import { createRoot } from 'react-dom/client';
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  NavLink,
  useNavigate,
  useParams,
  useLocation,
  Navigate,
} from 'react-router-dom';
import {
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  Play,
  LayoutDashboard,
  Users,
  Megaphone,
  Settings,
  LogOut,
  Menu,
  X,
  CheckCircle2,
  Lock,
  MessageCircle,
  Heart,
  Plus,
  Search,
  GraduationCap,
  Layers,
  ChevronRight,
  ChevronLeft,
  BarChart3,
  Video,
  ShieldCheck,
  Clock,
  Globe,
  Trash2,
  Edit3,
  Upload,
  Check,
  ExternalLink,
  Wallet,
  FileQuestion,
  Compass,
  Sparkles,
  Box,
  Rocket,
} from 'lucide-react';
import { db, demo, defaults, list, save, remove, rpc, checkout, uid, money } from './lib';
import { lessonState, percent } from './logic';
import { captureUtmParams, getUtmParams } from './utm';
import './style.css';
const Ctx = createContext();
const BentoPage = React.lazy(() => import('./bento/BentoPage'));
const useApp = () => useContext(Ctx);
const msg = (e) => e?.message || String(e);
const initial = (s) => (s || 'Learner').slice(0, 2).toUpperCase();
const sort = (arr) =>
  [...arr].sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
function useLoad(fn, deps = []) {
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    Promise.resolve()
      .then(fn)
      .then((x) => {
        if (alive) setData(x);
      })
      .catch((e) => {
        if (alive) setError(msg(e));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [...deps, revision]);
  return { data, error, loading, reload: () => setRevision((x) => x + 1) };
}
async function crmInvoke(body) {
  if (!db) throw Error('Connect Supabase to use CRM.');
  const { data, error } = await db.functions.invoke('crm', { body });
  if (error || data?.error) throw Error(data?.error || error?.message || 'CRM request failed');
  return data;
}
function LeadCapture({ courseId }) {
  const [form, setForm] = useState({
      name: '',
      email: '',
      phone: '',
      whatsapp_opt_in: false,
      email_opt_in: false,
    }),
    [status, setStatus] = useState(''),
    [submitted, setSubmitted] = useState(false);
  const [sending, setSending] = useState(false);
  const visitor = React.useRef(null);
  const storageKey = 'cf-enquiry-' + courseId;
  useEffect(() => {
    try {
      visitor.current = sessionStorage.getItem(storageKey) || crypto.randomUUID();
      sessionStorage.setItem(storageKey, visitor.current);
    } catch {
      visitor.current = crypto.randomUUID();
    }
  }, [storageKey]);
  useEffect(() => {
    if (
      !db ||
      sending ||
      submitted ||
      (!form.name && !form.email && !form.phone) ||
      !visitor.current
    )
      return;
    const timer = setTimeout(() => {
      crmInvoke({
        ...getUtmParams(),
        ...form,
        action: 'capture',
        course_id: courseId,
        visitor_key: visitor.current,
      }).catch(() => {});
    }, 1200);
    return () => clearTimeout(timer);
  }, [form, courseId, submitted, sending]);
  const upd = (key, value) => setForm((x) => ({ ...x, [key]: value }));
  const flush = () => {
    if (db && visitor.current && (form.name || form.email || form.phone))
      crmInvoke({
        ...getUtmParams(),
        ...form,
        action: 'capture',
        course_id: courseId,
        visitor_key: visitor.current,
      }).catch(() => {});
  };
  return (
    <section className="leadcapture">
      <div>
        <span className="kicker">COURSE ENQUIRY</span>
        <h2>Have a question about this course?</h2>
        <p>
          Submit your details to receive an email confirmation. Our team will follow up about the
          course.
        </p>
      </div>
      {submitted ? (
        <div className="enquiry-success" role="status">
          <CheckCircle2 />
          <strong>Enquiry received</strong>
          <p>Check {form.email} for your confirmation, including your spam folder.</p>
        </div>
      ) : (
        <form
          aria-busy={sending}
          onSubmit={async (e) => {
            e.preventDefault();
            if (sending) return;
            if (
              !form.name.trim() ||
              !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(form.email.trim())
            )
              return setStatus('Enter your name and a valid email address.');
            if (form.phone.trim() && !/^\+?\d{10,15}$/.test(form.phone.replace(/[\s()-]/g, '')))
              return setStatus('Enter 10–15 digits or leave the phone field empty.');
            setSending(true);
            setStatus('');
            try {
              await crmInvoke({
                ...getUtmParams(),
                ...form,
                action: 'capture',
                visitor_key: visitor.current,
                course_id: courseId,
                submitted: true,
              });
              setSubmitted(true);
              try {
                sessionStorage.removeItem(storageKey);
              } catch {}
            } catch {
              setStatus('We couldn’t confirm your submission. Please try again.');
            } finally {
              setSending(false);
            }
          }}
        >
          <div className="leadfields" onBlur={flush}>
            <input
              disabled={sending}
              aria-label="Your name"
              placeholder="Your name"
              value={form.name}
              onChange={(e) => upd('name', e.target.value)}
              required
              maxLength={120}
            />
            <input
              disabled={sending}
              aria-label="Email address"
              type="email"
              placeholder="Email address"
              value={form.email}
              onChange={(e) => upd('email', e.target.value)}
              required
              maxLength={200}
            />
            <input
              disabled={sending}
              aria-label="Mobile number"
              type="tel"
              placeholder="Mobile number (optional)"
              value={form.phone}
              onChange={(e) => upd('phone', e.target.value)}
              maxLength={20}
            />
          </div>
          <label className="consent">
            <input
              disabled={sending}
              type="checkbox"
              checked={form.whatsapp_opt_in}
              onChange={(e) => upd('whatsapp_opt_in', e.target.checked)}
            />{' '}
            I agree to receive WhatsApp messages about my enquiry.
          </label>
          <label className="consent">
            <input
              disabled={sending}
              type="checkbox"
              checked={form.email_opt_in}
              onChange={(e) => upd('email_opt_in', e.target.checked)}
            />{' '}
            I agree to receive non-essential email updates.
          </label>
          <button className="btn" type="submit" disabled={sending}>
            {sending ? 'Submitting…' : 'Submit enquiry'}
          </button>
          <span role="status">{status}</span>
        </form>
      )}
    </section>
  );
}
function CRMPanel() {
  const { notify } = useApp();
  const [revision, reload] = useState(0),
    [selected, setSelected] = useState(null),
    [channel, setChannel] = useState('email'),
    [subject, setSubject] = useState('About your course enquiry'),
    [body, setBody] = useState(''),
    [sending, setSending] = useState(false),
    [search, setSearch] = useState('');
  const leads = useLoad(() => list('crm_leads'), [revision]);
  const messages = useLoad(() => list('communication_outbox'), [revision]);
  async function send() {
    setSending(true);
    try {
      await crmInvoke({ action: 'send', lead_id: selected.id, channel, subject, body });
      notify('Message queued for delivery.');
      setBody('');
      reload((x) => x + 1);
    } catch (e) {
      notify(e.message);
    } finally {
      setSending(false);
    }
  }
  const stageTone = (s) =>
    s === 'converted' ? 'green' : s === 'contacted' ? 'blue' : s === 'closed' ? '' : 'amber';
  return (
    <>
      <Head
        eyebrow="LEAD MANAGEMENT"
        title="Lead CRM"
        description="Track captured enquiries, update pipeline stages, and follow up by email or WhatsApp."
      />
      <div className="crmbar">
        <label className="admin-search">
          <Search size={16} aria-hidden="true" />
          <input
            aria-label="Search leads"
            placeholder="Search name, email or phone"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <button className="btn secondary admin-compact-btn" onClick={() => reload((x) => x + 1)}>
          Refresh leads
        </button>
      </div>
      <div className="crmgrid">
        <div className="card crmleads">
          <Loading state={leads}>
            {(rows) => {
              const filtered = sort(rows).filter((x) =>
                [x.name, x.email, x.phone].some((v) =>
                  String(v || '')
                    .toLowerCase()
                    .includes(search.toLowerCase()),
                ),
              );
              return (
                <>
                  {!filtered.length && (
                    <div className="admin-inline-empty">
                      {rows.length ? 'No leads match your search.' : 'No captured enquiries yet.'}
                    </div>
                  )}
                  {filtered.map((lead) => (
                    <button
                      type="button"
                      className={'crmlead ' + (selected?.id === lead.id ? 'active' : '')}
                      key={lead.id}
                      onClick={() => setSelected(lead)}
                    >
                      <div className="crmlead-top">
                        <strong>{lead.name || 'Unnamed lead'}</strong>
                        <span className={'pill ' + stageTone(lead.stage)}>{lead.stage}</span>
                      </div>
                      <small>{lead.email || lead.phone || 'Details in progress'}</small>
                      <span className="crmlead-date">
                        Updated {new Date(lead.last_seen_at).toLocaleDateString()}
                      </span>
                    </button>
                  ))}
                </>
              );
            }}
          </Loading>
        </div>
        <div className="card crmdetail">
          {selected ? (
            <>
              <div className="crmdetail-head">
                <div>
                  <h2>{selected.name || 'Unnamed lead'}</h2>
                  <p className="muted">
                    {selected.email || 'No email'} · {selected.phone || 'No mobile'}
                  </p>
                </div>
                <span className={'pill ' + (selected.whatsapp_opt_in ? 'green' : '')}>
                  WhatsApp: {selected.whatsapp_opt_in ? 'Opted in' : 'No consent'}
                </span>
              </div>
              <label className="field">
                <span>Pipeline stage</span>
                <select
                  value={selected.stage}
                  onChange={async (e) => {
                    const stage = e.target.value;
                    try {
                      await crmInvoke({ action: 'stage', lead_id: selected.id, stage });
                      setSelected({ ...selected, stage });
                      reload((x) => x + 1);
                    } catch (err) {
                      notify(err.message);
                    }
                  }}
                >
                  {['partial', 'submitted', 'contacted', 'converted', 'closed'].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <div className="crmcompose">
                <h3>Contact this lead</h3>
                <div className="tabs">
                  <button
                    type="button"
                    className={channel === 'email' ? 'active' : ''}
                    onClick={() => setChannel('email')}
                  >
                    Email via SMTP
                  </button>
                  <button
                    type="button"
                    className={channel === 'whatsapp' ? 'active' : ''}
                    onClick={() => setChannel('whatsapp')}
                  >
                    WhatsApp
                  </button>
                </div>
                {channel === 'email' && (
                  <input
                    aria-label="Email subject"
                    placeholder="Subject"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                  />
                )}
                <textarea
                  aria-label="Message"
                  placeholder="Write a message…"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={4}
                />
                <button
                  type="button"
                  className="btn"
                  disabled={
                    sending || !body.trim() || (channel === 'whatsapp' && !selected.whatsapp_opt_in)
                  }
                  onClick={send}
                >
                  {sending ? 'Sending…' : 'Send ' + (channel === 'email' ? 'email' : 'WhatsApp')}
                </button>
              </div>
              <h3 className="crmhistory-title">Communication history</h3>
              <Loading state={messages}>
                {(rows) => {
                  const listRows = sort(rows.filter((x) => x.lead_id === selected.id)).slice(0, 25);
                  return (
                    <div className="crmhistory">
                      {listRows.map((x) => (
                        <div className="crmhistory-item" key={x.id}>
                          <div className="crmhistory-meta">
                            <strong>{x.channel}</strong>
                            <span
                              className={
                                'pill ' +
                                (x.status === 'sent'
                                  ? 'green'
                                  : x.status === 'dead'
                                    ? 'red'
                                    : 'amber')
                              }
                            >
                              {x.status}
                            </span>
                            <small>{new Date(x.created_at).toLocaleString()}</small>
                          </div>
                          <p>{x.body}</p>
                        </div>
                      ))}
                      {!listRows.length && (
                        <div className="admin-inline-empty">No messages sent to this lead yet.</div>
                      )}
                    </div>
                  );
                }}
              </Loading>
            </>
          ) : (
            <div className="admin-inline-empty crmdetail-empty">
              <Users size={22} />
              <strong>Select a lead</strong>
              <p>Choose an enquiry from the left to update its stage or send a message.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
function App() {
  const loc = useLocation();
  useEffect(() => {
    captureUtmParams(loc.search);
  }, [loc.search]);
  const [user, setUser] = useState(null),
    [ready, setReady] = useState(!db),
    [admin, setAdmin] = useState(false),
    [roleReady, setRoleReady] = useState(null),
    [roleRetry, setRoleRetry] = useState(0),
    [profile, setProfile] = useState(null),
    [notice, setNotice] = useState('');
  const [deviceStatus, setDeviceStatus] = useState('idle'),
    [activeDevices, setActiveDevices] = useState([]),
    [deviceBusyId, setDeviceBusyId] = useState(''),
    [deviceError, setDeviceError] = useState(''),
    [deviceRetry, setDeviceRetry] = useState(0);
  const heartbeatInFlight = React.useRef(false),
    lastHeartbeatAt = React.useRef(0),
    registeredUserRef = React.useRef(null);
  const conf = useLoad(() => list('settings'), []);
  const savedSettings = conf.data?.[0];
  const settings = React.useMemo(() => {
    if (!savedSettings) return defaults;
    // Existing installations stored the original blue default in the settings row.
    const accent = /^#2458e8$/i.test(savedSettings.accent) ? defaults.accent : savedSettings.accent;
    const brand = /^courseflow$/i.test(savedSettings.brand?.trim())
      ? defaults.brand
      : savedSettings.brand;
    return { ...savedSettings, brand, accent };
  }, [savedSettings]);
  const notify = (t) => setNotice(t);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 4500);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    if (!db) {
      if (demo) {
        const id = localStorage.getItem('cf-session');
        if (id) setUser({ id, email: id + '@demo.local' });
      }
      return;
    }
    db.auth.getSession().then(({ data }) => {
      setUser(data.session?.user || null);
      setReady(true);
    });
    const { data } = db.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    let alive = true;
    setRoleReady(null);
    setAdmin(false);
    setProfile(null);
    if (user)
      Promise.all([list('admins', { user_id: user.id }), list('profiles', { id: user.id })])
        .then(([a, p]) => {
          if (alive) {
            setAdmin(a.length > 0);
            setProfile(p[0]);
            setRoleReady(user.id);
          }
        })
        .catch((e) => {
          notify(msg(e));
          if (alive) setRoleReady(user.id);
        });
    return () => {
      alive = false;
    };
  }, [user?.id, roleRetry]);
  useEffect(() => {
    if (!user?.id || !db) {
      registeredUserRef.current = null;
      setDeviceStatus(user ? 'allowed' : 'idle');
      setActiveDevices([]);
      setDeviceBusyId('');
      setDeviceError('');
      return;
    }
    let alive = true;
    if (registeredUserRef.current !== user.id || deviceRetry > 0) {
      setDeviceStatus('checking');
      setDeviceError('');
    }
    registerDevice(db)
      .then((res) => {
        if (!alive) return;
        registeredUserRef.current = user.id;
        if (res.allowed) {
          lastHeartbeatAt.current = Date.now();
          setDeviceStatus('allowed');
          setActiveDevices([]);
          setDeviceError('');
        } else {
          setDeviceStatus('limit');
          setActiveDevices(res.active_devices || []);
          setDeviceError('');
        }
      })
      .catch((e) => {
        if (!alive) return;
        setDeviceStatus('error');
        setDeviceError(msg(e) || 'Could not verify device limit.');
      });
    return () => {
      alive = false;
    };
  }, [user?.id, deviceRetry]);
  useEffect(() => {
    if (!user?.id || !db || deviceStatus !== 'allowed') return;
    let alive = true;
    const check = async (force = false) => {
      if (!alive || heartbeatInFlight.current) return;
      if (!force && Date.now() - lastHeartbeatAt.current < 15000) return;
      heartbeatInFlight.current = true;
      try {
        const res = await heartbeatDevice(db);
        lastHeartbeatAt.current = Date.now();
        if (alive && !res.active) {
          await db.auth.signOut({ scope: 'local' }).catch(() => {});
          if (alive) {
            registeredUserRef.current = null;
            setUser(null);
            setDeviceStatus('idle');
            setActiveDevices([]);
            notify('You were signed out because this device was removed or replaced.');
          }
        }
      } catch {
      } finally {
        heartbeatInFlight.current = false;
      }
    };
    const timer = setInterval(() => check(true), 5 * 60 * 1000);
    const onFocus = () => check(false);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') check(false);
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [user?.id, deviceStatus]);
  useEffect(() => {
    if (
      ![
        '/payment-success',
        '/thank-you',
        '/thankyou-workshop',
        '/payment/start',
        '/payment-failed',
      ].includes(location.pathname) &&
      user?.email_confirmed_at &&
      db &&
      deviceStatus === 'allowed'
    )
      db.functions.invoke('claim-purchases', { body: {} }).catch(() => {});
  }, [user?.id, user?.email_confirmed_at, deviceStatus]);
  useEffect(() => {
    document.documentElement.style.setProperty(
      '--accent',
      /^#[0-9a-f]{6}$/i.test(settings.accent) ? settings.accent : defaults.accent,
    );
  }, [settings.accent]);
  const signout = async () => {
    if (db) {
      if (deviceStatus === 'allowed') await unregisterDevice(db).catch(() => {});
      await db.auth.signOut({ scope: 'local' });
    } else localStorage.removeItem('cf-session');
    registeredUserRef.current = null;
    setUser(null);
    setDeviceStatus('idle');
    setActiveDevices([]);
    setDeviceBusyId('');
    setDeviceError('');
  };
  const replaceActiveDevice = async (oldDeviceId) => {
    if (!db || !oldDeviceId || deviceBusyId) return;
    setDeviceBusyId(oldDeviceId);
    setDeviceError('');
    try {
      const res = await replaceDevice(db, oldDeviceId);
      if (res.allowed) {
        registeredUserRef.current = user?.id || null;
        lastHeartbeatAt.current = Date.now();
        setDeviceStatus('allowed');
        setActiveDevices([]);
        setDeviceError('');
        notify('Signed in on this device.');
      } else {
        setActiveDevices(res.active_devices || []);
        setDeviceError('Could not free a device slot. Please choose another device.');
      }
    } catch (e) {
      setDeviceError(msg(e) || 'Could not switch devices.');
    } finally {
      setDeviceBusyId('');
    }
  };
  const retryDeviceCheck = () => setDeviceRetry((n) => n + 1);
  const refreshRole = () => setRoleRetry((n) => n + 1);
  const loginDemo = (id) => {
    localStorage.setItem('cf-session', id);
    setUser({ id, email: id + '@demo.local' });
  };
  const publicUser = deviceStatus === 'allowed' ? user : null;
  return (
    <Ctx.Provider
      value={{
        user,
        ready,
        admin,
        roleReady,
        refreshRole,
        profile,
        setProfile,
        settings,
        notify,
        signout,
        loginDemo,
        reloadSettings: conf.reload,
        deviceStatus,
        activeDevices,
        deviceBusyId,
        deviceError,
        replaceActiveDevice,
        retryDeviceCheck,
      }}
    >
      <Routes>
        <Route path="/payment/start" element={<PaymentStart />} />
        <Route path="/thank-you" element={<Confirmation />} />
        <Route path="/thankyou-workshop" element={<Confirmation workshop />} />
        <Route path="/payment-failed" element={<Confirmation failed />} />
        <Route path="/payment-success" element={<Confirmation />} />
        <Route path="/" element={<CourseLandingPage heroOnly />} />
        <Route path="/workshop" element={<CourseLandingPage heroOnly workshop />} />
        <Route path="/vsl" element={<CourseLandingPage heroOnly hiddenFromSearch />} />
        <Route path="/lp1" element={<CourseLandingPage hiddenFromSearch />} />
        <Route path="/academy" element={<Home />} />
        <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
        <Route path="/terms-and-conditions" element={<TermsPage />} />
        <Route path="/refund-policy" element={<RefundPolicyPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/future-prod" element={<Navigate to="/" replace />} />
        <Route path="/programs/learning-journey" element={<Navigate to="/courses" replace />} />
        <Route path="/resources/material-guide" element={<Navigate to="/tools" replace />} />
        <Route path="/courses" element={<Catalog />} />
        <Route path="/checkout/success" element={<CheckoutSuccess />} />
        <Route path="/course/:id" element={<Course />} />
        <Route path="/login" element={<Auth />} />
        <Route path="/reset" element={<Reset />} />
        <Route path="/tools" element={<FreeTools />} />
        <Route path="/tools/:tool" element={<FreeTools />} />
        <Route
          path="/community"
          element={
            <CommunityV2
              user={publicUser}
              admin={admin}
              profile={profile}
              notify={notify}
              scope="public"
              key="public-community"
            />
          }
        />
        <Route
          path="/admin/login"
          element={
            <AdminAuth
              Brand={Brand}
              user={user}
              admin={admin}
              roleReady={roleReady}
              notify={notify}
              loginDemo={loginDemo}
              refreshRole={refreshRole}
              deviceStatus={deviceStatus}
              activeDevices={activeDevices}
              deviceBusyId={deviceBusyId}
              deviceError={deviceError}
              replaceActiveDevice={replaceActiveDevice}
              retryDeviceCheck={retryDeviceCheck}
              signout={signout}
            />
          }
        />
        <Route
          path="/admin/*"
          element={
            <Protected loginPath="/admin/login">
              <AdminShell />
            </Protected>
          }
        />
        <Route
          path="/app/*"
          element={
            <Protected>
              <Shell />
            </Protected>
          }
        />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
      {notice && (
        <div className="toast" role="status">
          {notice}
          <button onClick={() => setNotice('')} aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}
    </Ctx.Provider>
  );
}
function Brand() {
  const { settings } = useApp();
  return (
    <Link className="brand" to="/">
      <BrandLogo label={settings.brand} />
    </Link>
  );
}
function Btn({ children, to, variant = '', ...props }) {
  return to ? (
    <Link className={'btn ' + variant} to={to}>
      {children}
    </Link>
  ) : (
    <button className={'btn ' + variant} {...props}>
      {children}
    </button>
  );
}
function PublicNav() {
  const { user } = useApp();
  const [open, setOpen] = useState(false);
  return (
    <header className="publicnav">
      <div className="wrap navinner">
        <Brand />
        <nav className={open ? 'navlinks open' : 'navlinks'}>
          <Link to="/courses">Explore courses</Link>
          <Link to="/community">Community</Link>
          <Link to="/tools">Free 3D Tools</Link>
          <Link to={user ? '/app' : '/login'}>{user ? 'My learning' : 'Sign in'}</Link>
          <Btn to={user ? '/app' : '/login'}>
            Get started <ArrowUpRight size={16} />
          </Btn>
        </nav>
        <button
          className="mobilemenu iconbtn"
          onClick={() => setOpen(!open)}
          aria-label="Toggle menu"
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}
function Footer() {
  const { settings } = useApp();
  return (
    <footer className="wrap footer">
      <Brand />
      <span>
        {settings.tagline} © {new Date().getFullYear()}
      </span>
      <Link to="/courses">
        Explore courses <ArrowUpRight size={15} />
      </Link>
    </footer>
  );
}
function Cover({ course, index = 0 }) {
  return (
    <div className={'cover cover' + (index % 3)}>
      {course.cover ? (
        <img src={course.cover} alt="" />
      ) : (
        <>
          <div className="covergrid" />
          <div className="covericon">
            {index % 3 === 0 ? (
              <Layers size={44} />
            ) : index % 3 === 1 ? (
              <BarChart3 size={44} />
            ) : (
              <Compass size={44} />
            )}
          </div>
          <span>{course.category.toUpperCase()} / COURSE</span>
          <i />
        </>
      )}
    </div>
  );
}
function CourseCard({ course, index = 0, to }) {
  return (
    <Link className="coursecard" to={to || '/course/' + course.id}>
      <Cover course={course} index={index} />
      <div className="coursebody">
        <div className="eyeline">
          <span>{course.category}</span>
          <span>
            <BookOpen size={14} /> Self-paced
          </span>
        </div>
        <h3>{course.title}</h3>
        <p>{course.description}</p>
        <div className="coursefoot">
          <b>{money(course.price)}</b>
          <span className="roundarrow">
            <ArrowUpRight size={19} />
          </span>
        </div>
      </div>
    </Link>
  );
}
function Loading({ state, children }) {
  if (state.loading && !state.data)
    return (
      <div className="empty cf-inline-loader" role="status">
        <span className="cf-spinner" aria-hidden="true" />
        <span>Loading…</span>
      </div>
    );
  if (state.error)
    return (
      <div className="empty error">
        {state.error}
        <Btn variant="secondary" onClick={state.reload}>
          Try again
        </Btn>
      </div>
    );
  return children(state.data);
}
function Home() {
  const { settings, user } = useApp();
  const state = useLoad(() => list('courses', { published: true }), []);
  return (
    <>
      <PublicNav />
      <main>
        <section className="wrap hero">
          <div className="herocopy">
            <div className="kicker">
              <span className="statusdot" /> YOUR NEXT CHAPTER STARTS HERE
            </div>
            <h1>
              {settings.hero_title.replace(/[.]$/, '')}
              <span className="blueperiod">.</span>
            </h1>
            <p>{settings.hero_text}</p>
            <div className="actions">
              <Btn to="/courses">
                Explore courses <ArrowRight size={18} />
              </Btn>
              <Btn to={user ? '/app' : '/login'} variant="secondary">
                <Play size={17} /> Start learning
              </Btn>
            </div>
            <div className="heroproof">
              <span>
                <ShieldCheck size={17} /> Secure learning
              </span>
              <span>
                <Clock size={17} /> Learn at your pace
              </span>
            </div>
          </div>
          <div className="heroart">
            <div className="artgrid" />
            <div className="artlabel">
              <span className="statusdot" /> THE LEARNING EXPERIENCE <span>01 / 03</span>
            </div>
            <div className="artmain">
              <div className="articon">
                <Play fill="currentColor" size={40} />
              </div>
              <div className="artcaption">
                Make progress.
                <br />
                Make it yours.
              </div>
              <div className="artbar">
                <i />
                <i />
                <i />
                <i />
                <i />
                <i />
                <i />
                <i />
              </div>
            </div>
            <div className="artcard">
              <div className="smallblue">
                <CheckCircle2 />
              </div>
              <div>
                <b>Milestone unlocked</b>
                <span>One step closer to your goal</span>
              </div>
              <span className="tiny">+1</span>
            </div>
          </div>
        </section>
        <section className="benefitstrip">
          <div className="wrap benefitrow">
            {[
              [Video, 'On-demand video', 'Learn anywhere'],
              [FileQuestion, 'Knowledge checks', 'Put skills into practice'],
              [Users, 'Active community', 'Grow together'],
            ].map(([I, t, s]) => (
              <div key={t}>
                <I size={23} />
                <section>
                  <b>{t}</b>
                  <span>{s}</span>
                </section>
              </div>
            ))}
          </div>
        </section>
        <section className="wrap section">
          <div className="sectionhead">
            <div>
              <div className="kicker">THE COURSE LIBRARY</div>
              <h2>Invest in what comes next.</h2>
              <p>Build practical skills with structured, actionable lessons.</p>
            </div>
            <Btn to="/courses" variant="secondary">
              View all courses <ArrowRight size={16} />
            </Btn>
          </div>
          <Loading state={state}>
            {(courses) => (
              <div className="coursegrid">
                {courses.slice(0, 3).map((c, i) => (
                  <CourseCard key={c.id} course={c} index={i} />
                ))}
                {!courses.length && <div className="empty">New courses are coming soon.</div>}
              </div>
            )}
          </Loading>
        </section>
        <section className="wrap section">
          <div className="cta">
            <div>
              <div className="kicker">BETTER TOGETHER</div>
              <h2>Learning is a team sport.</h2>
              <p>Ask questions, exchange ideas and celebrate the wins with your community.</p>
            </div>
            <Btn to="/community" variant="white">
              Join the community <ArrowRight size={17} />
            </Btn>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
function Catalog() {
  const [q, setQ] = useState(''),
    [cat, setCat] = useState('All');
  const state = useLoad(() => list('courses', { published: true }), []);
  return (
    <>
      <PublicNav />
      <main className="wrap section">
        <div className="kicker">COURSE LIBRARY</div>
        <h1 className="pagehero">
          Learn something
          <br />
          worth doing.
        </h1>
        <p className="muted">Find the right course for your next goal.</p>
        <Loading state={state}>
          {(courses) => (
            <>
              <div className="filterbar">
                <div className="tabs">
                  {['All', ...new Set(courses.map((c) => c.category))].map((x) => (
                    <button key={x} className={cat === x ? 'active' : ''} onClick={() => setCat(x)}>
                      {x}
                    </button>
                  ))}
                </div>
                <label className="search">
                  <Search size={18} />
                  <input
                    placeholder="Search courses"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                  />
                </label>
              </div>
              <div className="coursegrid">
                {courses
                  .filter(
                    (c) =>
                      (cat === 'All' || cat === c.category) &&
                      `${c.title} ${c.description}`.toLowerCase().includes(q.toLowerCase()),
                  )
                  .map((c, i) => (
                    <CourseCard key={c.id} course={c} index={i} />
                  ))}
              </div>
            </>
          )}
        </Loading>
      </main>
      <Footer />
    </>
  );
}
function CheckoutSuccess() {
  const nav = useNavigate(),
    loc = useLocation();
  const data = loc.state || {};
  return (
    <div className="checkout-success-shell">
      <main className="checkout-success-card">
        <div className="checkout-success-mark">{data.verified ? '✓' : '!'}</div>
        <div className="kicker">3dmillionaire · CHECKOUT</div>
        <h1>{data.verified ? 'Your payment is verified.' : 'Check your payment status.'}</h1>
        {data.verified ? (
          <>
            <p>
              Thank you for enrolling in <strong>{data.courseTitle || 'your course'}</strong>.
            </p>
            <p>
              Sign in or create an account using{' '}
              <strong>{data.email || 'your checkout email'}</strong>. Course access is linked only
              after account verification.
            </p>
          </>
        ) : (
          <p>
            A verified payment receipt is not available on this page. Sign in using your checkout
            email to recover a paid purchase. Do not repay before checking your payment status.
          </p>
        )}
        <div className="checkout-success-actions">
          <Link
            className="btn"
            to={'/login?mode=signup&next=' + encodeURIComponent('/app/learning')}
          >
            Create account
          </Link>
          <Link className="btn secondary" to={'/login?next=' + encodeURIComponent('/app/learning')}>
            Sign in
          </Link>
        </div>
        <Link to="/courses" className="muted">
          Browse courses
        </Link>
      </main>
    </div>
  );
}
function Course() {
  const { id } = useParams(),
    { user, notify } = useApp(),
    nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [buyer, setBuyer] = useState({ name: '', email: '', phone: '' });
  const checkoutVisitor = React.useRef(null);
  useEffect(() => {
    try {
      checkoutVisitor.current =
        sessionStorage.getItem('cf-checkout-visitor') || crypto.randomUUID();
      sessionStorage.setItem('cf-checkout-visitor', checkoutVisitor.current);
    } catch {
      checkoutVisitor.current = crypto.randomUUID();
    }
  }, []);
  useEffect(() => {
    if (!db || !checkoutVisitor.current || (!buyer.name && !buyer.email && !buyer.phone)) return;
    const timer = setTimeout(
      () =>
        crmInvoke({
          action: 'capture',
          visitor_key: checkoutVisitor.current,
          source: 'checkout',
          course_id: id,
          name: buyer.name,
          email: buyer.email,
          phone: buyer.phone,
        }).catch(() => {}),
      1000,
    );
    return () => clearTimeout(timer);
  }, [buyer.name, buyer.email, buyer.phone, id]);
  const state = useLoad(
    async () => ({
      course: (await list('courses', { id }))[0],
      outline: await rpc('public_outline', { cid: id }, user?.id),
      enrolled: user
        ? (await list('enrollments', { user_id: user.id, course_id: id })).length > 0
        : false,
    }),
    [id, user?.id],
  );
  async function enroll(c) {
    if (hosted(c)) {
      try {
        pay(c);
      } catch (e) {
        notify(e.message);
      }
      return;
    }
    if (!user && (c.price === 0 || demo)) {
      nav('/login?next=' + encodeURIComponent('/course/' + id));
      return;
    }
    if (!user && (!buyer.name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyer.email))) {
      notify('Enter your name and valid email to continue checkout.');
      return;
    }
    setBusy(true);
    try {
      if (c.price === 0) await rpc('enroll_free', { cid: id }, user.id);
      else if (demo) {
        await save('enrollments', { user_id: user.id, course_id: id }, ['user_id', 'course_id']);
        notify('Demo enrollment — no payment collected.');
      } else {
        const verified = await checkout(
          c,
          user ? { name: user.user_metadata?.name || '', email: user.email || '' } : buyer,
        );
        if (!verified?.paid)
          throw Error(
            'Payment is awaiting verification. Please check your orders before retrying.',
          );
        if (!user) {
          nav('/checkout/success', {
            state: { verified: true, courseTitle: c.title, email: buyer.email, courseId: id },
          });
          return;
        }
      }
      if (!user) {
        nav('/login?next=' + encodeURIComponent('/app/learning'));
      } else nav('/app/learn/' + id);
    } catch (e) {
      notify(msg(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="course-detail">
      <PublicNav />
      <main className="wrap section">
        <Link className="back" to="/courses">
          <ChevronLeft size={17} /> All courses
        </Link>
        <Loading state={state}>
          {({ course: c, enrolled, outline }) =>
            c ? (
              <>
                <div className="detailgrid">
                  <div>
                    <div className="kicker">{c.category} / SELF-PACED COURSE</div>
                    <h1 className="pagehero">{c.title}</h1>
                    <p className="lead">{c.description}</p>
                    <div className="metarow">
                      <span>
                        <GraduationCap /> {c.instructor}
                      </span>
                      <span>
                        <Globe /> Online
                      </span>
                    </div>
                    <h2>What you'll get</h2>
                    <div className="featurelist">
                      {[
                        'On-demand video lessons',
                        'Knowledge checks and assessments',
                        'Community discussions',
                        'Personal learning progress',
                      ].map((x) => (
                        <div key={x}>
                          <CheckCircle2 size={20} />
                          {x}
                        </div>
                      ))}
                    </div>
                    <h2>Course curriculum</h2>
                    <div className="publicoutline">
                      {[...new Set(outline.map((l) => l.chapter_title))].map((ch) => (
                        <details key={ch}>
                          <summary>{ch}</summary>
                          {outline
                            .filter((l) => l.chapter_title === ch)
                            .map((l, i) => (
                              <div key={i}>
                                <Video size={16} />
                                <span>
                                  {l.subtopic_title} · {l.lesson_title}
                                  {l.has_assessment ? ' · Assessment' : ''}
                                </span>
                                <small>{l.duration} min</small>
                              </div>
                            ))}
                        </details>
                      ))}
                    </div>
                  </div>
                  <aside className="purchase card">
                    <Cover course={c} />
                    <div className="purchasebody">
                      <span className="muted">Course access</span>
                      <h2>{money(c.price)}</h2>
                      {!hosted(c) && !user && c.price > 0 && !enrolled && (
                        <div className="guestcheckout">
                          <p className="muted small">
                            Pay first, then create your learning account. Use this email when
                            signing up to claim access.
                          </p>
                          <input
                            required
                            aria-label="Your full name for payment"
                            placeholder="Full name"
                            value={buyer.name}
                            maxLength={100}
                            onChange={(e) => setBuyer({ ...buyer, name: e.target.value })}
                          />
                          <input
                            required
                            type="email"
                            aria-label="Your payment email"
                            placeholder="Email address"
                            value={buyer.email}
                            maxLength={200}
                            onChange={(e) => setBuyer({ ...buyer, email: e.target.value })}
                          />
                          <input
                            type="tel"
                            aria-label="Mobile number for payment"
                            placeholder="Mobile (optional)"
                            value={buyer.phone}
                            maxLength={16}
                            onChange={(e) => setBuyer({ ...buyer, phone: e.target.value })}
                          />
                        </div>
                      )}
                      {enrolled ? (
                        <Btn to={'/app/learn/' + id}>
                          Continue learning <ArrowRight size={18} />
                        </Btn>
                      ) : (
                        <Btn onClick={() => enroll(c)} disabled={busy}>
                          {busy ? 'Processing…' : c.price ? 'Enroll now' : 'Enroll for free'}
                          <ArrowRight size={18} />
                        </Btn>
                      )}
                      <p className="muted small">
                        <ShieldCheck size={16} />{' '}
                        {demo
                          ? 'Demo checkout; no real payment.'
                          : 'Secure checkout and account access.'}
                      </p>
                    </div>
                  </aside>
                </div>
                <LeadCapture courseId={id} />
              </>
            ) : (
              <div className="empty">Course unavailable.</div>
            )
          }
        </Loading>
      </main>
      <Footer />
    </div>
  );
}
function authErrorMessage(err) {
  const code = err?.code || '';
  const raw = msg(err);
  if (
    code === 'otp_expired' ||
    /otp.*expired|token.*expired|token.*invalid|expired or is invalid/i.test(raw)
  )
    return 'That code is invalid or has expired. Double-check the 6 digits or request a new code.';
  if (
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    err?.status === 429
  ) {
    const wait = raw.match(/after\s+(\d+)\s+second/i);
    return wait
      ? `Please wait ${wait[1]} seconds before requesting another email.`
      : 'Too many requests. Please wait a minute and try again.';
  }
  if (code === 'email_address_not_authorized')
    return 'Email delivery to this address is restricted by the current email sender configuration.';
  if (code === 'email_address_invalid') return 'Please enter a valid email address.';
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(raw))
    return 'Your email address has not been verified yet.';
  if (code === 'invalid_credentials') return 'Incorrect email or password.';
  if (code === 'signup_disabled') return 'New signups are currently disabled.';
  return raw;
}
function Auth() {
  const {
      user,
      loginDemo,
      notify,
      deviceStatus,
      activeDevices,
      deviceBusyId,
      deviceError,
      replaceActiveDevice,
      retryDeviceCheck,
      signout,
    } = useApp(),
    nav = useNavigate();
  const initialParams = new URLSearchParams(location.search);
  const raw = initialParams.get('next');
  const next = raw?.startsWith('/') && !raw.startsWith('//') && !raw.includes('\\') ? raw : '/app';
  const [mode, setMode] = useState(initialParams.get('mode') === 'signup' ? 'signup' : 'login');
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [name, setName] = useState('');
  const [pendingEmail, setPendingEmail] = useState(''),
    [otp, setOtp] = useState(emptyOtp),
    [otpFocus, setOtpFocus] = useState(0);
  const [busy, setBusy] = useState(false),
    [resending, setResending] = useState(false),
    [cooldown, setCooldown] = useState(0);
  const [authError, setAuthError] = useState(''),
    [authInfo, setAuthInfo] = useState(''),
    [needsVerify, setNeedsVerify] = useState(false);
  const verifyingRef = React.useRef(false),
    mountedRef = React.useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);
  const clearFeedback = () => {
    setAuthError('');
    setAuthInfo('');
    setNeedsVerify(false);
  };
  const switchMode = (target) => {
    clearFeedback();
    setOtp(emptyOtp());
    if (target !== 'verify') setPendingEmail('');
    setMode(target);
  };
  const openVerify = (targetEmail, { initialCooldown = 0, infoText = '' } = {}) => {
    clearFeedback();
    setPendingEmail(targetEmail);
    setPassword('');
    setOtp(emptyOtp());
    setCooldown(initialCooldown);
    setAuthInfo(infoText);
    setMode('verify');
    setOtpFocus((n) => n + 1);
  };
  const otpCode = otp.join('');
  const otpComplete = otp.length === 6 && otp.every((d) => /^\d$/.test(d));
  async function verifyCode(codeInput) {
    const code = (codeInput ?? otpCode).replace(/\D/g, '');
    if (!db || verifyingRef.current) return;
    if (!/^\d{6}$/.test(code)) {
      setAuthError('Enter all 6 digits from your verification email.');
      return;
    }
    verifyingRef.current = true;
    setBusy(true);
    clearFeedback();
    try {
      const { data, error } = await db.auth.verifyOtp({
        email: pendingEmail,
        token: code,
        type: 'signup',
      });
      if (error) throw error;
      if (data?.session) {
        await db.functions.invoke('claim-purchases', { body: {} }).catch(() => {});
        notify('Email verified. Welcome to 3dmillionaire!');
        if (mountedRef.current) nav(next, { replace: true });
      } else {
        notify('Email verified. Please sign in to continue.');
        if (mountedRef.current) {
          setEmail(pendingEmail);
          switchMode('login');
        }
      }
    } catch (e) {
      if (mountedRef.current) setAuthError(authErrorMessage(e));
    } finally {
      verifyingRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  }
  async function resendCode() {
    if (!db || !pendingEmail || cooldown > 0 || resending || busy) return;
    setResending(true);
    clearFeedback();
    try {
      const { error } = await db.auth.resend({
        type: 'signup',
        email: pendingEmail,
        options: { emailRedirectTo: location.origin + '/app' },
      });
      if (error) throw error;
      if (mountedRef.current) {
        setOtp(emptyOtp());
        setCooldown(60);
        setAuthInfo('A new 6-digit verification code has been sent.');
        setOtpFocus((n) => n + 1);
      }
    } catch (e) {
      if (mountedRef.current) {
        const rawMsg = msg(e);
        const waitMatch = rawMsg.match(/after\s+(\d+)\s+second/i);
        if (waitMatch) setCooldown(Math.min(120, Math.max(1, Number(waitMatch[1]))));
        else if (e?.code === 'over_email_send_rate_limit') setCooldown(60);
        setAuthError(authErrorMessage(e));
      }
    } finally {
      if (mountedRef.current) setResending(false);
    }
  }
  async function submit(e) {
    e.preventDefault();
    if (!db || busy) return;
    if (mode === 'verify') {
      await verifyCode();
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    if (!cleanEmail) {
      setAuthError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    clearFeedback();
    try {
      let result;
      if (mode === 'forgot')
        result = await db.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: location.origin + '/reset',
        });
      else if (mode === 'signup')
        result = await db.auth.signUp({
          email: cleanEmail,
          password,
          options: { data: { name: cleanName }, emailRedirectTo: location.origin + '/app' },
        });
      else result = await db.auth.signInWithPassword({ email: cleanEmail, password });
      if (result.error) throw result.error;
      if (mode === 'forgot') {
        if (mountedRef.current)
          setAuthInfo('If an account exists for that email, a password reset link has been sent.');
      } else if (mode === 'signup' && !result.data?.session) {
        if (mountedRef.current) {
          setEmail(cleanEmail);
          openVerify(cleanEmail, { initialCooldown: 60 });
        }
      } else {
        if (result.data?.session)
          await db.functions.invoke('claim-purchases', { body: {} }).catch(() => {});
        nav(next, { replace: true });
      }
    } catch (err) {
      if (mountedRef.current) {
        if (
          mode === 'login' &&
          (err?.code === 'email_not_confirmed' || /email not confirmed/i.test(msg(err)))
        ) {
          setEmail(cleanEmail);
          setNeedsVerify(true);
        }
        setAuthError(authErrorMessage(err));
      }
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }
  if (user) {
    if (deviceStatus === 'checking' || deviceStatus === 'idle')
      return <div className="empty">Checking device session…</div>;
    if (deviceStatus === 'limit')
      return (
        <DeviceLimitGate
          devices={activeDevices}
          busyId={deviceBusyId}
          error={deviceError}
          onReplace={replaceActiveDevice}
          onCancel={signout}
        />
      );
    if (deviceStatus === 'error')
      return (
        <main className="device-gate-shell">
          <section className="device-gate-card">
            <h1>Could not verify device limit</h1>
            <p>{deviceError || 'Please check your connection and try again.'}</p>
            <div className="device-gate-actions">
              <Btn onClick={retryDeviceCheck}>Try again</Btn>
              <Btn variant="secondary" onClick={signout}>
                Sign out
              </Btn>
            </div>
          </section>
        </main>
      );
    return <Navigate to={next} replace />;
  }
  const kicker = mode === 'verify' ? 'VERIFY YOUR EMAIL' : 'WELCOME TO THE ACADEMY';
  const heading =
    mode === 'verify'
      ? 'Check your inbox'
      : mode === 'signup'
        ? 'Create your account'
        : mode === 'forgot'
          ? 'Reset your password'
          : 'Welcome back';
  return (
    <div className="authlayout">
      <div className="authside">
        <Brand />
        <div>
          <div className="kicker">YOUR LEARNING SPACE</div>
          <h1>
            Small steps.
            <br />
            Big possibilities.
          </h1>
          <p>Learn with purpose and build momentum, one lesson at a time.</p>
        </div>
        <span>3dmillionaire / LEARNING EXPERIENCE</span>
      </div>
      <main className="authmain">
        <Brand />
        <div className="authform">
          <div className="kicker">{kicker}</div>
          <h2>{heading}</h2>
          {mode === 'verify' ? (
            <p className="muted">
              Enter the 6-digit verification code sent to{' '}
              <strong className="auth-email">{pendingEmail}</strong>.
            </p>
          ) : (
            <p className="muted">
              {mode === 'signup'
                ? 'Start your learning journey today.'
                : mode === 'forgot'
                  ? 'Enter your email and we will send a reset link.'
                  : 'Sign in to your learning space.'}
            </p>
          )}
          {demo ? (
            <div className="demoactions">
              <div className="info">
                Preview mode · Supabase is not configured. Changes are stored in this browser only.
              </div>
              <Btn onClick={() => loginDemo('demo-user')}>
                Preview as student <ArrowRight size={17} />
              </Btn>
              <Btn
                variant="secondary"
                onClick={() => {
                  loginDemo('demo-admin');
                  nav('/admin');
                }}
              >
                Preview as admin <ArrowRight size={17} />
              </Btn>
            </div>
          ) : !db ? (
            <div className="info">Configure Supabase to enable authentication.</div>
          ) : mode === 'verify' ? (
            <form onSubmit={submit} noValidate>
              <div className="otp-field">
                <span id="otp-code-label" className="otp-label">
                  Verification code
                </span>
                <OtpInput
                  labelId="otp-code-label"
                  value={otp}
                  onChange={(nextSlots) => {
                    setOtp(nextSlots);
                    if (authError) setAuthError('');
                  }}
                  onComplete={(code) => verifyCode(code)}
                  disabled={busy || resending}
                  hasError={Boolean(authError)}
                  focusTrigger={otpFocus}
                />
              </div>
              {authError && (
                <div className="auth-alert" role="alert">
                  {authError}
                </div>
              )}
              {authInfo && (
                <div className="auth-status" role="status">
                  {authInfo}
                </div>
              )}
              <Btn type="submit" disabled={!otpComplete || busy || resending}>
                {busy ? 'Verifying…' : 'Verify & continue'} <ArrowRight size={17} />
              </Btn>
              <div className="otp-resend">
                <span>Didn't receive a code?</span>
                <button
                  type="button"
                  onClick={resendCode}
                  disabled={cooldown > 0 || resending || busy}
                >
                  {resending
                    ? 'Sending…'
                    : cooldown > 0
                      ? `Resend code in ${cooldown}s`
                      : 'Resend code'}
                </button>
              </div>
              <p className="otp-hint">
                Check your spam folder, or sign in if you already have an account.
              </p>
              <div className="authswitch">
                <button type="button" onClick={() => switchMode('signup')}>
                  Use a different email
                </button>
                <button type="button" onClick={() => switchMode('login')}>
                  Back to sign in
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={submit}>
              {mode === 'signup' && (
                <Field
                  label="Full name"
                  value={name}
                  onChange={setName}
                  autoComplete="name"
                  required
                  maxLength={120}
                />
              )}
              <Field
                label="Email address"
                type="email"
                value={email}
                onChange={setEmail}
                autoComplete="email"
                required
                maxLength={200}
              />
              {mode !== 'forgot' && (
                <Field
                  label="Password"
                  type="password"
                  value={password}
                  onChange={setPassword}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  required
                  minLength={6}
                />
              )}
              {authError && (
                <div className="auth-alert" role="alert">
                  {authError}
                </div>
              )}
              {needsVerify && (
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() =>
                    openVerify(email.trim().toLowerCase(), {
                      initialCooldown: 0,
                      infoText: 'Enter the 6-digit code from your email, or click Resend code.',
                    })
                  }
                >
                  Verify email with 6-digit code <ArrowRight size={16} />
                </button>
              )}
              {authInfo && (
                <div className="auth-status" role="status">
                  {authInfo}
                </div>
              )}
              <Btn disabled={busy}>
                {busy
                  ? 'Please wait…'
                  : mode === 'forgot'
                    ? 'Send reset email'
                    : mode === 'signup'
                      ? 'Create account'
                      : 'Sign in'}{' '}
                <ArrowRight size={17} />
              </Btn>
              <div className="authswitch">
                <button
                  type="button"
                  onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
                >
                  {mode === 'login' ? 'Create an account' : 'Back to sign in'}
                </button>
                {mode === 'login' && (
                  <button type="button" onClick={() => switchMode('forgot')}>
                    Forgot password?
                  </button>
                )}
              </div>
            </form>
          )}
          <Link className="back" to="/">
            <ChevronLeft size={16} /> Back to website
          </Link>
        </div>
      </main>
    </div>
  );
}
function Reset() {
  const [password, setPassword] = useState(''),
    { notify } = useApp(),
    nav = useNavigate();
  return (
    <main className="wrap section">
      <div className="card formcard">
        <h2>Set a new password</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              if (!db) throw Error('Connect Supabase');
              const { error } = await db.auth.updateUser({ password });
              if (error) throw error;
              notify('Password updated');
              nav('/app');
            } catch (e) {
              notify(msg(e));
            }
          }}
        >
          <Field
            label="New password"
            type="password"
            required
            minLength={6}
            value={password}
            onChange={setPassword}
          />
          <Btn>Update password</Btn>
        </form>
      </div>
    </main>
  );
}
function Field({ label, value, onChange, type = 'text', ...props }) {
  return (
    <label className="field">
      <span>{label}</span>
      {type === 'textarea' ? (
        <textarea value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...props} />
      ) : (
        <input
          type={type}
          value={value ?? ''}
          onChange={(e) => onChange(type === 'number' ? Number(e.target.value) : e.target.value)}
          {...props}
        />
      )}
    </label>
  );
}
function Protected({ children, loginPath = '/login' }) {
  const {
    user,
    ready,
    roleReady,
    deviceStatus,
    activeDevices,
    deviceBusyId,
    deviceError,
    replaceActiveDevice,
    retryDeviceCheck,
    signout,
  } = useApp();
  if (
    !ready ||
    (user && (roleReady !== user.id || deviceStatus === 'checking' || deviceStatus === 'idle'))
  )
    return <WorkspaceLoader />;
  if (!user)
    return (
      <Navigate
        to={
          loginPath === '/admin/login'
            ? '/admin/login'
            : loginPath + '?next=' + encodeURIComponent(location.pathname)
        }
        replace
      />
    );
  if (deviceStatus === 'limit')
    return (
      <DeviceLimitGate
        devices={activeDevices}
        busyId={deviceBusyId}
        error={deviceError}
        onReplace={replaceActiveDevice}
        onCancel={signout}
      />
    );
  if (deviceStatus === 'error')
    return (
      <main className="device-gate-shell">
        <section className="device-gate-card">
          <h1>Could not verify device limit</h1>
          <p>{deviceError || 'Please check your connection and try again.'}</p>
          <div className="device-gate-actions">
            <Btn onClick={retryDeviceCheck}>Try again</Btn>
            <Btn variant="secondary" onClick={signout}>
              Sign out
            </Btn>
          </div>
        </section>
      </main>
    );
  return children;
}
import { NotificationBell } from './LessonNotifications';
function Shell() {
  const { user } = useApp();
  return <StudentWorkspace key={user.id} />;
}
function StudentWorkspace() {
  const { user, profile, admin, signout, notify } = useApp(),
    [open, setOpen] = useState(false),
    nav = useNavigate(),
    loc = useLocation();
  const [toolsOpen, setToolsOpen] = useState(false),
    [launchOpen, setLaunchOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  useEffect(() => {
    if (loc.pathname.replace(/\/$/, '') === '/app/support') setSupportOpen(true);
  }, [loc.pathname]);
  const inLesson = loc.pathname.startsWith('/app/learn/');
  const isBentoRoute = /^\/app\/tools\/bento-builder\/?$/.test(loc.pathname);
  const links = [
    [LayoutDashboard, 'Overview', '/app'],
    [BookOpen, 'My learning', '/app/learning'],
    [Users, 'Community', '/app/community'],
    [Megaphone, 'Announcements', '/app/announcements'],
  ];
  const menuButton = React.useRef(null);
  const dismissButton = React.useRef(null);
  useEffect(() => {
    if (!open) return;
    dismissButton.current?.focus();
    const escape = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [open]);
  const path = loc.pathname.replace(/\/$/, '');
  const section = path.split('/')[2];
  const close = () => setOpen(false);
  return (
    <div className="shell cf-upgraded-shell">
      <SupportPopup
        open={supportOpen}
        dismiss={() => setSupportOpen(false)}
        user={user}
        profile={profile}
      />
      <aside
        id="student-sidebar"
        className={'sidebar cf-learning-sidebar ' + (open ? 'visible' : '')}
      >
        <Brand />
        <button
          ref={dismissButton}
          className="iconbtn drawer-close"
          aria-label="Close navigation"
          onClick={() => {
            close();
            menuButton.current?.focus();
          }}
        >
          <X size={18} />
        </button>
        <nav aria-label="Student navigation">
          {links.map(([I, t, to]) => (
            <NavLink
              key={to}
              end={to === '/app'}
              to={to}
              onClick={close}
              className={({ isActive }) =>
                isActive || (inLesson && to === '/app/learning') ? 'active' : undefined
              }
            >
              <I size={19} />
              {t}
            </NavLink>
          ))}
          <button
            type="button"
            className="cf-side-group"
            aria-haspopup="dialog"
            onClick={() => {
              close();
              setSupportOpen(true);
            }}
          >
            <Headphones size={19} />
            <span>Support</span>
          </button>
          <div className="sidecaption">Create</div>
          <button
            type="button"
            className="cf-side-group"
            data-current={section === 'tools' && !toolsOpen}
            aria-expanded={toolsOpen}
            onClick={() => setToolsOpen((x) => !x)}
          >
            <Box size={19} /> 3D Tools{' '}
            <ChevronRight className={toolsOpen ? 'expanded' : ''} size={16} />
          </button>
          {toolsOpen && (
            <div className="cf-side-subnav">
              <NavLink end to="/app/tools" onClick={close}>
                <LayoutDashboard size={16} /> Tools overview
              </NavLink>
              <NavLink to="/app/tools/bento-builder" onClick={close}>
                <Box size={16} /> Bento Builder
                <ToolStatus id="bento-builder" />
              </NavLink>
              {TOOL_NAV.map(({ id, name, icon: I }) => (
                <NavLink key={id} to={'/app/tools/' + id} onClick={close}>
                  <I size={16} />
                  {name}
                  <ToolStatus id={id} />
                </NavLink>
              ))}
            </div>
          )}
          <button
            type="button"
            className="cf-side-group"
            data-current={section === 'launchpad' && !launchOpen}
            aria-expanded={launchOpen}
            onClick={() => setLaunchOpen((x) => !x)}
          >
            <Rocket size={19} /> Business Launchpad{' '}
            <ChevronRight className={launchOpen ? 'expanded' : ''} size={16} />
          </button>
          {launchOpen && (
            <div className="cf-side-subnav">
              <NavLink end to="/app/launchpad" onClick={close}>
                <LayoutDashboard size={16} /> Launchpad overview
              </NavLink>
              {LAUNCH_NAV.map(({ id, name, icon: I }) => (
                <NavLink key={id} to={'/app/launchpad/' + id} onClick={close}>
                  <I size={16} />
                  {name}
                </NavLink>
              ))}
            </div>
          )}
          <div className="sidecaption">Personal</div>
          <NavLink to="/app/account" onClick={close}>
            <Settings size={19} /> Account & settings
          </NavLink>
          {admin && (
            <NavLink to="/admin" onClick={close}>
              <ShieldCheck size={19} /> Admin studio
            </NavLink>
          )}
        </nav>
        <div className="sidebottom">
          {demo && <span className="demo-tag">DEMO WORKSPACE</span>}
          <div className="profile">
            <span className="avatar">{initial(profile?.name)}</span>
            <div>
              <b>{profile?.name || 'Learner'}</b>
              <small>{admin ? 'Administrator' : 'Student'}</small>
            </div>
            <button
              className="iconbtn"
              aria-label="Sign out"
              onClick={async () => {
                await signout();
                nav('/');
              }}
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>
      {open && <button className="overlay" aria-label="Close menu" onClick={close} />}
      <div className="workspace">
        <header className="topbar">
          <button
            ref={menuButton}
            aria-controls="student-sidebar"
            className="iconbtn mobilemenu"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-label="Toggle navigation"
          >
            <Menu size={20} />
          </button>
          <UniversalSearch user={user} admin={admin} onOpenSupport={() => setSupportOpen(true)} />
          <NotificationBell userId={user.id} />
        </header>
        <main className={'appmain' + (isBentoRoute ? ' appmain-bento' : '')}>
          <Routes>
            <Route index element={admin ? <Navigate to="/admin" replace /> : <Dashboard />} />
            <Route path="learning" element={<Dashboard learning />} />
            <Route
              path="notifications"
              element={<Navigate to="/app/learning" replace state={{ openNotifications: true }} />}
            />
            <Route path="learn/:id" element={<Learn key={loc.pathname + loc.search} />} />
            <Route path="support" element={<Navigate to="/app/learning" replace />} />
            <Route
              path="community"
              element={
                <CommunityV2
                  user={user}
                  scope="dashboard"
                  admin={admin}
                  profile={profile}
                  notify={notify}
                  embedded
                  key="dashboard-community"
                />
              }
            />
            <Route
              path="announcements"
              element={
                <CommunityV2
                  user={user}
                  scope="public"
                  admin={admin}
                  profile={profile}
                  notify={notify}
                  embedded
                  view="announcements"
                  key="announcements"
                />
              }
            />
            <Route path="tools" element={<Lab userId={user.id} section="tools" />} />
            <Route
              path="tools/bento-builder"
              element={
                <ToolGate id="bento-builder">
                  <React.Suspense fallback={<div className="empty">Loading 3D designer…</div>}>
                    <BentoPage fullHeight />
                  </React.Suspense>
                </ToolGate>
              }
            />
            <Route path="tools/:tool" element={<Lab userId={user.id} section="tools" />} />
            <Route path="launchpad" element={<Lab userId={user.id} section="launchpad" />} />
            <Route path="launchpad/:tool" element={<Lab userId={user.id} section="launchpad" />} />
            <Route path="account" element={<Account />} />
            <Route path="admin/*" element={<Navigate to="/admin" replace />} />
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
function AdminShell() {
  const { admin, user, profile, signout, loginDemo, notify, refreshRole } = useApp(),
    nav = useNavigate();
  const courseDirty = React.useRef(false);
  const [section, setSection] = useState('Overview'),
    [open, setOpen] = useState(false),
    [rechecking, setRechecking] = useState(false);
  if (!admin)
    return (
      <AdminAccessDenied
        email={user?.email}
        checking={rechecking}
        onRecheck={async () => {
          setRechecking(true);
          try {
            const granted = await syncAdminAccess();
            refreshRole();
            if (granted) notify('Administrator access confirmed.');
            else if (granted === false) notify('This email is not on the admin allowlist yet.');
            else notify('Run the admin allowlist migration in Supabase first.');
          } catch (e) {
            notify(msg(e));
          } finally {
            setRechecking(false);
          }
        }}
        onSignOut={async () => {
          await signout();
          nav('/admin/login');
        }}
      />
    );
  return (
    <div className="shell adminshell">
      <aside className={'sidebar ' + (open ? 'visible' : '')}>
        <Brand />
        <div className="admin-side-scroll">
          {[
            [
              'WORKSPACE',
              [
                ['Overview', LayoutDashboard],
                ['Courses', BookOpen],
                ['Assessments', FileQuestion],
              ],
            ],
            [
              'MANAGEMENT',
              [
                ['Students', Users],
                ['Questions', MessageCircle],
                ['Support', Headphones],
                ['Community', MessageCircle],
                ['Payments', Wallet],
                ['Lead CRM', Users],
                ['Email Marketing', Mail],
              ],
            ],
            ['LIVE CLASSES', [['Recording Studio', Video]]],
            [
              'CONFIGURATION',
              [
                ['3D tool access', Lock],
                ['Brand settings', Settings],
                ['Content protection', ShieldCheck],
              ],
            ],
          ].map(([group, links]) => (
            <React.Fragment key={group}>
              <div className="sidecaption">{group}</div>
              <nav>
                {links.map(([t, I]) => (
                  <button
                    key={t}
                    className={'adminnav ' + (section === t ? 'active' : '')}
                    onClick={async () => {
                      if (
                        section !== t &&
                        courseDirty.current &&
                        !(await askConfirm({
                          title: 'Discard unsaved changes?',
                          message:
                            'Your unsaved course changes will be lost if you switch sections.',
                          confirmLabel: 'Discard',
                          tone: 'warning',
                        }))
                      )
                        return;
                      setSection(t);
                      setOpen(false);
                    }}
                  >
                    <I size={17} />
                    {t}
                  </button>
                ))}
              </nav>
            </React.Fragment>
          ))}
        </div>
        <div className="sidebottom">
          {demo && <span className="demo-tag">LOCAL DEMO · NO DRM</span>}
          <Link className="studentlink" to="/app/learning">
            View learner workspace <ArrowUpRight size={15} />
          </Link>
          {demo && (
            <button
              className="studentlink"
              onClick={() => {
                loginDemo('demo-user');
                nav('/app');
              }}
            >
              Switch to demo student <ArrowUpRight size={15} />
            </button>
          )}
          <div className="profile">
            <span className="avatar">{initial(profile?.name)}</span>
            <div>
              <b>{profile?.name || 'Administrator'}</b>
              <small>Administrator</small>
            </div>
            <button
              className="iconbtn"
              aria-label="Sign out"
              onClick={async () => {
                await signout();
                nav('/');
              }}
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>
      {open && (
        <button className="overlay" aria-label="Close menu" onClick={() => setOpen(false)} />
      )}
      <div className="workspace">
        <header className="topbar admin-mobile-topbar">
          <button
            className="iconbtn mobilemenu"
            onClick={() => setOpen(!open)}
            aria-label="Open menu"
          >
            <Menu />
          </button>
          <span className="admin-topbar-title">Academy studio</span>
          <Link className="toplink" to="/">
            Website <ArrowUpRight size={15} />
          </Link>
        </header>
        <main className="appmain">
          {section === '3D tool access' ? (
            <ToolAdmin
              tools={[{ id: 'bento-builder', name: 'Bento Builder', icon: Layers }, ...TOOL_NAV]}
            />
          ) : section === 'Questions' ? (
            <LessonQuestions admin />
          ) : section === 'Support' ? (
            <Support admin key={user.id} user={user} profile={profile} />
          ) : section === 'Lead CRM' ? (
            <CRMPanel />
          ) : section === 'Email Marketing' ? (
            <EmailMarketingPanel notify={notify} adminEmail={user?.email} />
          ) : section === 'Recording Studio' ? (
            <RecordingStudioWeb />
          ) : section === 'Content protection' ? (
            <>
              <Head
                eyebrow="SECURITY"
                title="Content protection"
                description="Configure Frame.io share permissions and understand video privacy limitations."
              />
              <div className="card adminpanel admin-security-card">
                <div className="admin-callout">
                  <ShieldCheck size={20} />
                  <div>
                    <strong>Playback is gated, not DRM-protected</strong>
                    <p>
                      {demo
                        ? 'Demo videos use local browser storage and are NOT protected.'
                        : '3dmillionaire checks enrollment and lesson prerequisites before opening the embedded viewer or requesting a temporary media URL.'}
                    </p>
                  </div>
                </div>
                <div className="admin-security-points">
                  <div>
                    <b>Access controls</b>
                    <p className="muted">
                      Configure Download OFF plus password or invite-only privacy directly inside
                      Frame.io for each shared video.
                    </p>
                  </div>
                  <div>
                    <b>Known limitations</b>
                    <p className="muted">
                      Screen recording and browser network tools cannot be universally blocked, even
                      though the player hides the default download button. Do not treat it as DRM
                      playback.
                    </p>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <Admin courseDirty={courseDirty} section={section} onSection={setSection} />
          )}
        </main>
      </div>
    </div>
  );
}
function Head({ eyebrow, title, description, children }) {
  return (
    <div className="apphead">
      <div className="apphead-title">
        {eyebrow && <div className="kicker">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children && <div className="apphead-actions">{children}</div>}
    </div>
  );
}
function Stat({ icon: I, label, value, note }) {
  return (
    <div className="card stat">
      <span className="smallblue">
        <I size={20} />
      </span>
      <div className="statlabel">{label}</div>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}
function ClaimPurchaseButton() {
  const { notify } = useApp();
  const [busy, setBusy] = useState(false);
  return !db ? null : (
    <button
      type="button"
      className="btn secondary"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const { data, error } = await db.functions.invoke('claim-purchases', { body: {} });
          if (error || data?.error)
            throw Error(data?.error || error?.message || 'Purchase recovery failed');
          const count = Number(data?.claimed || 0);
          notify(
            count
              ? `${count} paid purchase(s) restored to your learning library.`
              : 'No new verified purchases. Check email verification or payment status.',
          );
          if (count) window.location.reload();
        } catch (e) {
          notify(msg(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? 'Checking purchases…' : 'Recover paid purchase'}
    </button>
  );
}
import { HostedAdmin, Confirmation, PaymentStart, hosted, pay } from './Hosted';
import './course-detail.css';
import './learning.css';

function LearningLibrary({ state }) {
  const enrolled = state.data?.courses.length > 0;
  return (
    <section className="learning-library">
      <Head title="My learning">
        {enrolled && (
          <>
            <ClaimPurchaseButton />
            <Btn to="/courses">
              Explore courses <ArrowUpRight size={16} />
            </Btn>
          </>
        )}
      </Head>
      <Loading state={state}>
        {({ courses, lessons, progress }) =>
          courses.length ? (
            <div className="study-grid">
              {courses.map((course) => (
                <LearningCard
                  key={course.id}
                  course={course}
                  lessons={lessons}
                  progress={progress}
                />
              ))}
            </div>
          ) : (
            <div className="card library-empty">
              <div className="library-welcome">
                <svg className="library-art" viewBox="0 0 160 112" aria-hidden="true">
                  <ellipse cx="80" cy="98" rx="60" ry="6" fill="#fff2d2" />
                  <path
                    fill="#805611"
                    d="M20 29Q50 24 80 42Q110 24 140 29V94Q110 88 80 100Q50 88 20 94Z"
                  />
                  <path
                    fill="#f4d27e"
                    d="M25 22Q55 19 80 37Q105 19 135 22V88Q105 84 80 97Q55 84 25 88Z"
                  />
                  <path fill="#fff2d2" d="M31 15Q58 14 80 33V94Q59 78 31 81Z" />
                  <path fill="#f0dbab" d="M129 15Q102 14 80 33V94Q101 78 129 81Z" />
                  <path fill="#805611" d="M105 19Q112 16 119 16V49L112 45L105 52Z" />
                  <path
                    d="M42 35Q56 36 68 44M42 46Q56 47 68 55M42 57Q51 58 59 62"
                    stroke="#d5a441"
                    strokeWidth="3"
                    strokeLinecap="round"
                    fill="none"
                  />
                </svg>
                <h2>No courses yet</h2>
                <p>When you enroll, your courses and lesson progress will appear here.</p>
                <Btn to="/courses">
                  Explore courses <ArrowRight size={17} />
                </Btn>
                {db && (
                  <div className="library-recovery">
                    <span>Already enrolled?</span>
                    <ClaimPurchaseButton />
                  </div>
                )}
              </div>
            </div>
          )
        }
      </Loading>
    </section>
  );
}

function Dashboard({ learning = false }) {
  const { user, profile } = useApp();
  const state = useLoad(async () => {
    const [enroll, courses, progress, lessons, attempts] = await Promise.all([
      list('enrollments', { user_id: user.id }),
      list('courses'),
      list('progress', { user_id: user.id }),
      list('lessons'),
      list('attempts', { user_id: user.id }),
    ]);
    return {
      courses: courses.filter((c) => enroll.some((e) => e.course_id === c.id)),
      progress,
      lessons,
      attempts,
    };
  }, [user.id]);
  if (learning) return <LearningLibrary state={state} />;
  const firstName =
    (profile?.name || user?.user_metadata?.name || '').trim().split(/\s+/)[0] || 'Learner';
  return (
    <>
      <Head title={`Welcome back, ${firstName}`}>
        <ClaimPurchaseButton />
        <Btn to="/courses">
          Explore courses <ArrowUpRight size={16} />
        </Btn>
      </Head>
      <Loading state={state}>
        {(d) => (
          <>
            {
              <div className="statsgrid student-summary">
                <Stat
                  icon={BookOpen}
                  label="Enrolled courses"
                  value={d.courses.length}
                  note="Your learning library"
                />
                <Stat
                  icon={CheckCircle2}
                  label="Lessons completed"
                  value={
                    d.lessons.filter(
                      (l) =>
                        d.courses.some((c) => c.id === l.course_id) &&
                        d.progress.some((pr) => pr.lesson_id === l.id),
                    ).length
                  }
                  note={`${d.lessons.filter((l) => d.courses.some((c) => c.id === l.course_id)).length} total course lessons`}
                />
                <Stat
                  icon={FileQuestion}
                  label="Assessments passed"
                  value={
                    new Set(d.attempts.filter((a) => a.passed).map((a) => a.assessment_id)).size
                  }
                  note="Knowledge in action"
                />
              </div>
            }
            {
              <section className="cf-overview-actions" aria-labelledby="cf-next-steps-heading">
                <div className="cf-overview-head">
                  <h2 id="cf-next-steps-heading">Shortcuts</h2>
                </div>
                <div className="cf-overview-links">
                  {[
                    [BookOpen, 'My courses', 'Resume lessons', '/app/learning'],
                    [Users, 'Community', 'Join discussions', '/app/community'],
                    [Box, 'Free 3D Studio', 'Preview STL & OBJ', '/tools/studio'],
                    [Layers, 'Bento Builder', 'Custom tray CAD', '/app/tools/bento-builder'],
                    [Wallet, 'Cost calculator', 'Estimate print cost', '/app/tools/print-cost'],
                  ].map(([Icon, title, note, to]) => (
                    <Link key={to} to={to}>
                      <span className="cf-overview-link-icon">
                        <Icon size={17} />
                      </span>
                      <span className="cf-overview-link-copy">
                        <strong>
                          {title}{' '}
                          {to.includes('/tools/') && <ToolStatus id={to.split('/').pop()} />}
                        </strong>
                        <small>{note}</small>
                      </span>
                      <ArrowUpRight className="cf-overview-link-arrow" size={15} />
                    </Link>
                  ))}
                </div>
              </section>
            }
            <LabOverview userId={user.id} />
            <div className="sectionhead compact">
              <h2>Continue learning</h2>
            </div>
            <div className="study-grid">
              {d.courses.map((course) => (
                <LearningCard
                  key={course.id}
                  course={course}
                  lessons={d.lessons}
                  progress={d.progress}
                />
              ))}
              {!d.courses.length && (
                <div className="empty card">
                  <BookOpen />
                  <h3>Your learning journey starts here.</h3>
                  <Btn to="/courses">Browse courses</Btn>
                </div>
              )}
            </div>
          </>
        )}
      </Loading>
    </>
  );
}
import { shareUrl, megaEmbed } from '../supabase/functions/_shared/frame-share.js';
import LessonQuestions from './LessonQuestions';
import {
  LessonDetails,
  lessonPresentation,
  CourseHeader,
  Outline,
  PrintIllustration,
  ViewerMark,
} from './LessonStudio';
import { Maximize2, Minimize2, RefreshCw, PanelRightClose } from 'lucide-react';

function InlineFramePlayer({ lessonId, title, duration, index, onStarted, playRequest }) {
  const [previewSpeed, setPreviewSpeed] = useState(1);
  const [asset, setAsset] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [tampered, setTampered] = useState(false);
  const [full, setFull] = useState(false);
  const [wide, setWide] = useState(false);
  const stage = React.useRef(null);
  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === stage.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  useEffect(() => {
    if (!wide) return;
    const exit = (e) => {
      if (e.key === 'Escape') setWide(false);
    };
    window.addEventListener('keydown', exit);
    return () => window.removeEventListener('keydown', exit);
  }, [wide]);
  async function toggleSize() {
    if (wide) return setWide(false);
    if (full) return document.exitFullscreen();
    try {
      await stage.current.requestFullscreen();
    } catch {
      setWide(true);
    }
  }
  const handled = React.useRef(null);
  const prefetchRef = React.useRef(null);
  useEffect(() => {
    let active = true;
    const p = inlineFrameLesson(lessonId)
      .then((result) => {
        if (active) {
          const v = shareUrl(result?.share);
          if (megaEmbed(v)) preloadLessonVideo(v);
        }
        return result;
      })
      .catch((err) => {
        if (prefetchRef.current === p) prefetchRef.current = null;
        throw err;
      });
    prefetchRef.current = p;
    return () => {
      active = false;
    };
  }, [lessonId]);
  useEffect(() => {
    if (playRequest?.id !== lessonId || handled.current === playRequest) return;
    handled.current = playRequest;
    if (!asset && !loading) load();
  }, [playRequest, lessonId]);
  async function load(force = false) {
    setLoading(true);
    setError(false);
    setTampered(false);
    setAsset(null);
    try {
      const result = await (!force && prefetchRef.current
        ? prefetchRef.current
        : inlineFrameLesson(lessonId));
      if ((!shareUrl(result?.share) && !result?.url) || !result.watermark) throw Error();
      setAsset(result);
    } catch {
      prefetchRef.current = null;
      setError(true);
    } finally {
      setLoading(false);
    }
  }
  const viewer = shareUrl(asset?.share);
  const playing = asset && !error;
  return (
    <div className={'lesson-stage' + (wide ? ' expanded-stage' : '')} ref={stage}>
      {playing ? (
        <div
          className="study-media"
          onContextMenu={(e) => e.preventDefault()}
          onDragStart={(e) => e.preventDefault()}
        >
          {megaEmbed(viewer) ? (
            <LessonVideo
              src={viewer}
              title={title}
              onStarted={onStarted}
              onToggleFullscreen={toggleSize}
              isFullscreen={full || wide}
              tampered={tampered}
            />
          ) : viewer ? (
            <iframe
              src={viewer}
              title={title}
              allow="autoplay; fullscreen 'none'; picture-in-picture 'none'"
              sandbox="allow-scripts allow-same-origin allow-forms"
              referrerPolicy="no-referrer"
              onLoad={onStarted}
            />
          ) : (
            <video
              key={asset.url}
              controls
              playsInline
              autoPlay
              preload="metadata"
              disablePictureInPicture
              disableRemotePlayback
              controlsList="nofullscreen nodownload noremoteplayback"
              onContextMenu={(e) => e.preventDefault()}
              onPlay={onStarted}
              onError={() => setError(true)}
              aria-label={title}
              src={asset.url}
            />
          )}
          <ViewerMark
            label={asset.watermark}
            onTamper={() => {
              setTampered(true);
              clearLessonVideoCache();
            }}
          />
        </div>
      ) : (
        <>
          <div className="study-cover" style={{ '--turn': 12 / previewSpeed + 's' }}>
            <PrintIllustration />
            <div className="cover-copy">
              <small>
                Lesson {String(index).padStart(2, '0')} <i /> {duration} min
              </small>
              <h2>
                {title === 'Introduction to 3D printing' ? (
                  <>
                    Introduction to
                    <br />
                    3D printing
                  </>
                ) : (
                  title
                )}
              </h2>
              {error && <p role="alert">Video unavailable. Please try again.</p>}
              <button type="button" disabled={loading} onClick={load}>
                <Play fill="currentColor" size={17} />
                {loading ? 'Opening lesson…' : error ? 'Try again' : 'Play lesson'}
              </button>
            </div>
            <span className="preview-label">Interactive preview</span>
          </div>
          <div className="preview-strip">
            <button onClick={load} disabled={loading} aria-label="Start video">
              <Play size={13} fill="currentColor" />
            </button>
            <span>
              0:00 <em>/ {duration}:00</em>
            </span>
            <button
              title="Preview rotation speed"
              aria-label="Preview rotation speed"
              onClick={() => setPreviewSpeed((x) => (x === 2 ? 0.5 : x + 0.5))}
            >
              {previewSpeed}×
            </button>
            <button
              aria-label={full || wide ? 'Exit fullscreen' : 'Fullscreen'}
              onClick={toggleSize}
            >
              {full || wide ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
          </div>
        </>
      )}
      {playing && (
        <div className="lesson-tools">
          {viewer && !megaEmbed(viewer) && (
            <small>
              <PanelRightClose size={16} /> Hide file details in the viewer to enlarge the video.
            </small>
          )}
          <button onClick={() => load(true)}>
            <RefreshCw size={15} /> Reload
          </button>
          <button onClick={toggleSize}>
            {full || wide ? (
              <>
                <Minimize2 size={15} /> Exit fullscreen
              </>
            ) : (
              <>
                <Maximize2 size={15} /> Fullscreen
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
function Learn() {
  const [playRequest, requestPlay] = useState(null);
  const params = new URLSearchParams(useLocation().search);
  const [focus, setFocus] = useState(false);
  const [details, setDetails] = useState({
    id: params.get('lesson'),
    tab: params.has('question') ? 2 : 0,
  });
  const { id } = useParams(),
    { user, admin, notify } = useApp();
  const [selected, setSelected] = useState(params.get('lesson')),
    [quiz, setQuiz] = useState(null),
    [answers, setAnswers] = useState({}),
    [result, setResult] = useState(null),
    [busy, setBusy] = useState(false),
    [ended, setEnded] = useState(false),
    [frameOpened, setFrameOpened] = useState(false);
  const state = useLoad(async () => {
    const [courses, lessons, progress, assessments, attempts, enroll, chapters, topics] =
      await Promise.all([
        list('courses', { id }),
        list('lessons', { course_id: id }),
        list('progress', { user_id: user.id }),
        rpc('assessment_outline', { cid: id }, user.id),
        list('attempts', { user_id: user.id }),
        list('enrollments', { course_id: id, user_id: user.id }),
        list('chapters', { course_id: id }),
        list('subtopics'),
      ]);
    return {
      course: courses[0],
      chapters,
      topics,
      lessons: lessonState(
        orderedLessons(lessons, chapters, topics).map(lessonPresentation),
        progress.map((p) => p.lesson_id),
        assessments,
        attempts.filter((a) => a.passed).map((a) => a.assessment_id),
        admin,
      ),
      allowed: admin || enroll.length > 0,
    };
  }, [id, user.id, admin]);
  const lessons = state.data?.lessons || [],
    current =
      lessons.find((l) => l.id === selected && !l.locked) ||
      lessons.find((l) => !l.locked && (!l.done || !l.passed)) ||
      lessons.find((l) => !l.locked);
  const video = useLoad(
    async () => ({ id: current?.id, media: await playbackFor(current) }),
    [current?.frameio_ready, current?.id],
  );
  const playback = video.data?.id === current?.id ? video.data?.media : null;
  useEffect(
    () => () => {
      if (playback?.local) URL.revokeObjectURL(playback.url);
    },
    [playback?.url],
  );
  useEffect(() => {
    setQuiz(null);
    setAnswers({});
    setResult(null);
    setEnded(false);
    setFrameOpened(false);
  }, [current?.id]);
  async function complete() {
    setSelected(current.id);
    setBusy(true);
    try {
      await rpc('complete_lesson', { lid: current.id }, user.id);
      state.reload();
      notify('Lesson completed.');
      if (current.quiz) await openQuiz(current.quiz);
    } catch (e) {
      notify(msg(e));
    } finally {
      setBusy(false);
    }
  }
  async function openQuiz(a) {
    setSelected(a.lesson_id);
    try {
      setQuiz(await rpc('get_assessment', { aid: a.id }, user.id));
      setAnswers({});
      setResult(null);
    } catch (e) {
      notify(msg(e));
    }
  }
  async function submitQuiz(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await rpc(
        'submit_assessment',
        { aid: quiz.id, answers: quiz.questions.map((_, i) => answers[i]) },
        user.id,
      );
      setResult(r);
      state.reload();
    } catch (e) {
      notify(msg(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Loading state={state}>
      {(d) =>
        !d.allowed || !d.course ? (
          <div className="empty card">
            <Lock />
            <h2>Enroll to access this course.</h2>
            <Btn to={'/course/' + id}>View course</Btn>
          </div>
        ) : (
          <div className={focus ? 'study-room study-focused' : 'study-room'}>
            <CourseHeader
              title={d.course.title}
              focus={focus}
              onFocus={() => setFocus((v) => !v)}
            />
            <div className="playerlayout">
              <Outline
                onQuestions={() => {
                  setDetails({ id: current.id, tab: 2 });
                  requestAnimationFrame(() => {
                    const tab = document.getElementById('lesson-tab-2');
                    tab?.focus();
                    tab?.scrollIntoView({ block: 'center' });
                  });
                }}
                lessons={lessons}
                chapters={d.chapters}
                topics={d.topics}
                current={current}
                select={(id) => {
                  setSelected(id);
                  requestPlay({ id });
                }}
                assessment={async (l) => {
                  setSelected(l.id);
                  if (current?.id === l.id) await openQuiz(l.quiz);
                  else notify('Selected lesson. Click Take assessment.');
                }}
              />
              <section className="playerleft">
                {current ? (
                  <>
                    <div className="card playercard">
                      {playback?.frameio ? (
                        <InlineFramePlayer
                          playRequest={playRequest}
                          key={current.id}
                          lessonId={current.id}
                          title={current.title}
                          duration={current.duration}
                          index={lessons.indexOf(current) + 1}
                          onStarted={() => setFrameOpened(true)}
                        />
                      ) : (
                        <div className="videoplace">
                          <span className="playcircle">
                            <Play fill="currentColor" />
                          </span>
                          <h3>
                            {video.loading
                              ? 'Loading video…'
                              : video.error
                                ? 'Video unavailable'
                                : demo
                                  ? 'Preview lesson'
                                  : 'Video coming soon'}
                          </h3>
                          <span>
                            {demo
                              ? 'Demo lesson — mark complete to test the assessment flow.'
                              : video.error || 'Your instructor hasn’t added a video yet.'}
                          </span>
                        </div>
                      )}
                      <div className="playerbody">
                        <div className="study-summary">
                          <div>
                            <div className="study-meta">
                              <span>
                                Lesson {String(lessons.indexOf(current) + 1).padStart(2, '0')}
                              </span>
                              <Clock size={14} />
                              {current.duration} min
                            </div>
                            <h2>{current.title}</h2>
                          </div>
                          <div className="actions">
                            {current.done ? (
                              <span className="success">
                                <CheckCircle2 size={18} /> Completed
                              </span>
                            ) : (
                              <Btn
                                onClick={complete}
                                disabled={busy || (!demo && !admin && (!playback || !frameOpened))}
                              >
                                <Check size={16} /> Mark complete
                              </Btn>
                            )}
                            {current.done && current.quiz && (
                              <Btn variant="secondary" onClick={() => openQuiz(current.quiz)}>
                                {current.passed ? 'Retake assessment' : 'Take assessment'}{' '}
                                <FileQuestion size={17} />
                              </Btn>
                            )}
                            {current.done &&
                              current.passed &&
                              lessons.some((l) => l.position > current.position && !l.locked) && (
                                <Btn
                                  onClick={() =>
                                    setSelected(
                                      lessons.find(
                                        (l) => l.position > current.position && !l.locked,
                                      ).id,
                                    )
                                  }
                                >
                                  Next lesson <ArrowRight size={17} />
                                </Btn>
                              )}
                          </div>
                        </div>
                        <LessonDetails
                          key={current.id}
                          lesson={current}
                          userId={user.id}
                          tab={details.id === current.id ? details.tab : 0}
                          changeTab={(tab) => setDetails({ id: current.id, tab })}
                        >
                          <LessonQuestions
                            key={current.id}
                            lessonId={current.id}
                            admin={admin}
                            target={
                              current.id === params.get('lesson') ? params.get('question') : null
                            }
                          />
                        </LessonDetails>
                      </div>
                    </div>
                    {quiz && (
                      <div className="card quiz">
                        <div className="kicker">KNOWLEDGE CHECK</div>
                        <h2>{quiz.title}</h2>
                        <p className="muted">Pass score: {quiz.pass_percent}%</p>
                        {result ? (
                          <div className={'result ' + (result.passed ? 'pass' : 'fail')}>
                            <h3>{result.passed ? 'Checkpoint passed!' : 'Keep practicing'}</h3>
                            <strong>{result.score}%</strong>
                            <p>
                              {result.passed
                                ? 'Your next lesson is now available.'
                                : 'Review the material and try again.'}
                            </p>
                            <Btn
                              onClick={() => {
                                if (result.passed) {
                                  setQuiz(null);
                                  const next = lessons.find((l) => l.position > current.position);
                                  if (next) setSelected(next.id);
                                } else {
                                  setResult(null);
                                  setAnswers({});
                                }
                              }}
                            >
                              {result.passed ? 'Continue' : 'Try again'} <ArrowRight size={17} />
                            </Btn>
                          </div>
                        ) : (
                          <form onSubmit={submitQuiz}>
                            {quiz.questions.map((q, i) => (
                              <fieldset key={i}>
                                <legend>
                                  {i + 1}. {q.prompt}
                                </legend>
                                {q.options.map((opt, j) => (
                                  <label
                                    className={'option ' + (answers[i] === j ? 'chosen' : '')}
                                    key={j}
                                  >
                                    <input
                                      type="radio"
                                      name={'q' + i}
                                      checked={answers[i] === j}
                                      onChange={() => setAnswers({ ...answers, [i]: j })}
                                    />
                                    {opt}
                                  </label>
                                ))}
                              </fieldset>
                            ))}
                            <Btn
                              disabled={
                                busy ||
                                Object.keys(answers).length !== quiz.questions.length ||
                                !quiz.questions.length
                              }
                            >
                              Submit assessment <ArrowRight size={17} />
                            </Btn>
                          </form>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="empty card">No lessons have been added yet.</div>
                )}
              </section>
            </div>
            <footer className="studio-footer">
              <span>{d.course.title}</span>
              <span>Learning studio</span>
            </footer>
          </div>
        )
      }
    </Loading>
  );
}
function Comments({ postId, lessonId }) {
  const { user, admin, notify } = useApp();
  const [body, setBody] = useState(''),
    [busy, setBusy] = useState(false);
  const filters = postId ? { post_id: postId } : { lesson_id: lessonId };
  const state = useLoad(
    async () => ({ comments: await list('comments', filters), people: await list('profiles') }),
    [postId, lessonId],
  );
  async function add(e) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    try {
      await save('comments', { user_id: user.id, body: body.trim(), ...filters });
      setBody('');
      state.reload();
    } catch (e) {
      notify(msg(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="comments">
      <Loading state={state}>
        {(d) => (
          <>
            {sort(d.comments)
              .reverse()
              .map((c) => (
                <div className="comment" key={c.id}>
                  <span className="avatar smallavatar">
                    {initial(d.people.find((p) => p.id === c.user_id)?.name)}
                  </span>
                  <div>
                    <b>{d.people.find((p) => p.id === c.user_id)?.name || 'Learner'}</b>
                    <p>{c.body}</p>
                  </div>
                  {(admin || c.user_id === user.id) && (
                    <button
                      className="iconbtn"
                      aria-label="Delete comment"
                      onClick={async () => {
                        try {
                          await remove('comments', { id: c.id });
                          state.reload();
                        } catch (e) {
                          notify(msg(e));
                        }
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              ))}
          </>
        )}
      </Loading>
      <form className="commentform" onSubmit={add}>
        <input
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={3000}
          placeholder="Write a thoughtful reply…"
          required
        />
        <Btn disabled={busy || !body.trim()}>Post</Btn>
      </form>
    </div>
  );
}
function Community() {
  const { user, admin, notify } = useApp(),
    [title, setTitle] = useState(''),
    [body, setBody] = useState(''),
    [category, setCategory] = useState('Discussion'),
    [cat, setCat] = useState('All'),
    [expanded, setExpanded] = useState(null),
    [busy, setBusy] = useState(false);
  const state = useLoad(
    async () => ({
      posts: await list('posts'),
      profiles: await list('profiles'),
      likes: await list('likes'),
      comments: await list('comments'),
    }),
    [],
  );
  async function add(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await save('posts', { user_id: user.id, title: title.trim(), body: body.trim(), category });
      setTitle('');
      setBody('');
      state.reload();
      notify('Post published.');
    } catch (e) {
      notify(msg(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Head
        eyebrow="COMMUNITY"
        title="Better, together."
        description="Share what you're learning, ask questions and connect with your peers."
      />
      <div className="communitylayout">
        <div>
          <form className="card composer" onSubmit={add}>
            <div className="rowtitle">
              <span className="smallblue">
                <Edit3 size={19} />
              </span>
              <h3>Start a conversation</h3>
            </div>
            <Field
              label="Title"
              value={title}
              onChange={setTitle}
              required
              maxLength={200}
              placeholder="What’s on your mind?"
            />
            <Field
              label="Your post"
              type="textarea"
              value={body}
              onChange={setBody}
              required
              maxLength={5000}
              placeholder="Share a question, insight or win…"
            />
            <div className="actions between">
              <select
                aria-label="Post category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {['Discussion', 'Questions', 'Wins', ...(admin ? ['Announcements'] : [])].map(
                  (c) => (
                    <option key={c}>{c}</option>
                  ),
                )}
              </select>
              <Btn disabled={busy || !title.trim() || !body.trim()}>
                Publish post <ArrowRight size={16} />
              </Btn>
            </div>
          </form>
          <div className="tabs feedtabs">
            {['All', 'Discussion', 'Questions', 'Wins', 'Announcements'].map((c) => (
              <button className={cat === c ? 'active' : ''} key={c} onClick={() => setCat(c)}>
                {c}
              </button>
            ))}
          </div>
          <Loading state={state}>
            {(d) =>
              sort(d.posts)
                .filter((p) => cat === 'All' || p.category === cat)
                .map((p) => {
                  const name = d.profiles.find((x) => x.id === p.user_id)?.name || 'Learner',
                    liked = d.likes.some((l) => l.post_id === p.id && l.user_id === user.id);
                  return (
                    <article className="card post" key={p.id}>
                      <div className="posttop">
                        <span className="avatar">{initial(name)}</span>
                        <div>
                          <b>{name}</b>
                          <small>
                            {new Date(p.created_at).toLocaleDateString()} · {p.category}
                          </small>
                        </div>
                        {(admin || p.user_id === user.id) && (
                          <button
                            className="iconbtn"
                            aria-label="Delete post"
                            onClick={async () => {
                              if (
                                await askConfirm({
                                  title: 'Delete post?',
                                  message: 'Delete this post and its replies?',
                                  confirmLabel: 'Delete post',
                                  tone: 'danger',
                                })
                              )
                                try {
                                  await remove('posts', { id: p.id });
                                  state.reload();
                                } catch (e) {
                                  notify(msg(e));
                                }
                            }}
                          >
                            <Trash2 size={17} />
                          </button>
                        )}
                      </div>
                      <h3>{p.title}</h3>
                      <p className="postbody">{p.body}</p>
                      <div className="postactions">
                        <button
                          className={liked ? 'liked' : ''}
                          onClick={async () => {
                            try {
                              if (liked) await remove('likes', { user_id: user.id, post_id: p.id });
                              else
                                await save('likes', { user_id: user.id, post_id: p.id }, [
                                  'user_id',
                                  'post_id',
                                ]);
                              state.reload();
                            } catch (e) {
                              notify(msg(e));
                            }
                          }}
                        >
                          <Heart size={18} fill={liked ? 'currentColor' : 'none'} />
                          {d.likes.filter((l) => l.post_id === p.id).length} Likes
                        </button>
                        <button onClick={() => setExpanded(expanded === p.id ? null : p.id)}>
                          <MessageCircle size={18} />
                          {d.comments.filter((c) => c.post_id === p.id).length} Replies
                        </button>
                      </div>
                      {expanded === p.id && <Comments postId={p.id} />}
                    </article>
                  );
                })
            }
          </Loading>
        </div>
        <aside>
          <div className="card communityaside">
            <span className="smallblue">
              <Users />
            </span>
            <h3>Community space</h3>
            <p>Learning is more meaningful when we share it.</p>
            <hr />
            <b>Community guidelines</b>
            <p>Be respectful, keep discussions relevant, and share useful feedback.</p>
            <div className="info">Never share private or payment information in public posts.</div>
          </div>
        </aside>
      </div>
    </>
  );
}
function Account() {
  const { user, profile, setProfile, notify } = useApp();
  return (
    <AccountSettings
      key={user.id}
      user={user}
      profile={profile}
      initials={initial(profile?.name)}
      onSaved={(name) => setProfile((current) => ({ ...current, name }))}
    >
      <ActiveDevicesCard db={db} notify={notify} />
    </AccountSettings>
  );
}
const newCourse = {
  title: '',
  description: '',
  category: 'Business',
  instructor: 'Academy Team',
  price: 0,
  cover: '',
  published: false,
};
function Admin({ section = 'Overview', onSection, courseDirty }) {
  const { admin, user, notify, settings, reloadSettings } = useApp();
  const [tab, setTabLocal] = useState(section),
    [editing, setEditing] = useState(null),
    [activeCourse, setActiveCourse] = useState(null),
    [grantUser, setGrantUser] = useState(''),
    [grantCourse, setGrantCourse] = useState(''),
    [brand, setBrand] = useState(settings);
  useEffect(() => setBrand(settings), [settings]);
  const setTab = (t) => {
    setTabLocal(t);
    onSection?.(t);
  };
  useEffect(() => {
    setTabLocal(section);
    setEditing(null);
    setActiveCourse(null);
  }, [section]);
  const state = useLoad(
    async () =>
      admin
        ? Object.fromEntries(
            await Promise.all(
              [
                'courses',
                'chapters',
                'subtopics',
                'lessons',
                'assessments',
                'profiles',
                'enrollments',
                'progress',
                'attempts',
                'orders',
                'posts',
                'comments',
              ].map(async (t) => [t, await list(t)]),
            ),
          )
        : null,
    [admin],
  );
  async function mutate(fn, message = 'Saved successfully.') {
    try {
      await fn();
      state.reload();
      notify(message);
      return true;
    } catch (e) {
      notify(msg(e));
      return false;
    }
  }
  if (!admin)
    return (
      <div className="empty card">
        <ShieldCheck />
        <h2>Administrator access required.</h2>
        <p>Only authorized admins can manage this workspace.</p>
      </div>
    );
  const headMeta = {
    Overview: [
      'ADMIN STUDIO',
      'Manage your academy.',
      'Control courses, learners, assessments and your brand from one workspace.',
    ],
    Courses: [
      'WORKSPACE',
      'Courses',
      'Create, edit, publish courses and organize chapters, lessons and assessments.',
    ],
    Assessments: [
      'WORKSPACE',
      'Assessments',
      'Review learner scores and completion results across checkpoints.',
    ],
    Students: [
      'MANAGEMENT',
      'Students',
      'Grant or revoke course access and monitor learner progress.',
    ],
    Community: [
      'MANAGEMENT',
      'Community moderation',
      'Review learner posts and comments across communities.',
    ],
    Payments: [
      'MANAGEMENT',
      'Payments',
      'Reconcile hosted Razorpay sales, review orders and manage refunds.',
    ],
    'Brand settings': [
      'CONFIGURATION',
      'Brand settings',
      'Update your academy name, headline, tagline and accent color.',
    ],
  }[tab] || [
    'ADMIN STUDIO',
    'Manage your academy.',
    'Control courses, learners, assessments and your brand from one workspace.',
  ];
  return (
    <>
      {!(tab === 'Courses' && (activeCourse || editing)) && (
        <Head eyebrow={headMeta[0]} title={headMeta[1]} description={headMeta[2]}>
          {tab === 'Courses' ? (
            <Btn
              onClick={() => {
                setEditing({ ...newCourse });
                setActiveCourse(null);
              }}
            >
              <Plus size={17} /> New course
            </Btn>
          ) : (
            <Btn to="/">
              View website <ExternalLink size={16} />
            </Btn>
          )}
        </Head>
      )}
      <Loading state={state}>
        {(d) =>
          !d ? null : (
            <>
              {tab === 'Overview' && (
                <>
                  <div className="statsgrid">
                    <Stat
                      icon={BookOpen}
                      label="Total courses"
                      value={d.courses.length}
                      note={`${d.courses.filter((c) => c.published).length} published`}
                    />
                    <Stat
                      icon={Users}
                      label="Registered profiles"
                      value={d.profiles.length}
                      note={`${d.enrollments.length} enrollments`}
                    />
                    <Stat
                      icon={Wallet}
                      label="Verified revenue"
                      value={(() => {
                        const rev = d.orders
                          .filter((o) => o.status === 'paid')
                          .reduce((s, o) => s + o.amount, 0);
                        return rev > 0 ? money(rev) : '₹0';
                      })()}
                      note="Paid orders only"
                    />
                  </div>
                  <div className="card adminpanel">
                    <h2>Quick actions</h2>
                    <div className="quickgrid">
                      {[
                        ['Courses', BookOpen, 'Create and publish courses'],
                        ['Students', Users, 'Manage access and enrollments'],
                        ['Assessments', FileQuestion, 'Review learning outcomes'],
                        ['Brand settings', Settings, 'Customize your academy'],
                      ].map(([t, I, desc]) => (
                        <button key={t} onClick={() => setTab(t)}>
                          <span className="admin-qa-icon">
                            <I size={18} />
                          </span>
                          <span className="admin-qa-copy">
                            <b>{t}</b>
                            <small>{desc}</small>
                          </span>
                          <ArrowUpRight className="admin-qa-arrow" size={17} />
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
              {tab === 'Courses' && (
                <>
                  {!activeCourse && (
                    <>
                      {editing ? (
                        <CourseForm
                          courseDirty={courseDirty}
                          Cover={Cover}
                          courses={d.courses}
                          key={editing.id || 'new'}
                          course={editing}
                          onCancel={() => setEditing(null)}
                          onSave={async (c) => {
                            const record = { ...c, id: c.id || uid() };
                            if (
                              await mutate(
                                () => save('courses', record),
                                c.id ? 'Course updated.' : 'Course created.',
                              )
                            ) {
                              setEditing(null);
                              setActiveCourse(record.id);
                              return true;
                            }
                            return false;
                          }}
                        />
                      ) : (
                        <div className="card tablewrap course-list">
                          {d.courses.length ? (
                            <table>
                              <thead>
                                <tr>
                                  <th>Course</th>
                                  <th>Price</th>
                                  <th>Lessons</th>
                                  <th>Status</th>
                                  <th className="align-right">Actions</th>
                                </tr>
                              </thead>
                              <tbody>
                                {d.courses.map((c) => (
                                  <tr key={c.id}>
                                    <td>
                                      <b className="admin-cell-title">{c.title}</b>
                                      <small className="admin-cell-sub">{c.category}</small>
                                    </td>
                                    <td className="num">{c.price > 0 ? money(c.price) : 'Free'}</td>
                                    <td className="num">
                                      {d.lessons.filter((l) => l.course_id === c.id).length}
                                    </td>
                                    <td>
                                      <span className={'pill ' + (c.published ? 'green' : '')}>
                                        {c.published ? 'Published' : 'Draft'}
                                      </span>
                                    </td>
                                    <td>
                                      <div className="tableactions align-right">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditing(c);
                                            setActiveCourse(null);
                                          }}
                                        >
                                          Edit
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setActiveCourse(c.id);
                                            setEditing(null);
                                          }}
                                        >
                                          Curriculum
                                        </button>
                                        <button
                                          type="button"
                                          className="danger"
                                          onClick={async () => {
                                            if (
                                              await askConfirm({
                                                title: 'Delete course?',
                                                message:
                                                  'Delete this course and its content? Courses with payment records cannot be deleted.',
                                                confirmLabel: 'Delete course',
                                                tone: 'danger',
                                              })
                                            )
                                              mutate(
                                                () => remove('courses', { id: c.id }),
                                                'Course deleted.',
                                              );
                                          }}
                                        >
                                          Delete
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          ) : (
                            <div className="admin-inline-empty">
                              No courses yet. Click <strong>New course</strong> to create your first
                              course.
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                  {activeCourse && d.courses.some((c) => c.id === activeCourse) && (
                    <Builder
                      chapters={d.chapters}
                      topics={d.subtopics}
                      LessonForm={LessonForm}
                      QuizForm={QuizForm}
                      onClose={() => setActiveCourse(null)}
                      key={activeCourse}
                      course={d.courses.find((c) => c.id === activeCourse)}
                      lessons={d.lessons.filter((l) => l.course_id === activeCourse)}
                      assessments={d.assessments}
                      mutate={mutate}
                    />
                  )}
                </>
              )}
              {tab === 'Students' && (
                <>
                  <div className="card adminpanel">
                    <div className="admin-card-head">
                      <div>
                        <h2>Grant course access</h2>
                        <p className="muted">
                          Manually enroll any registered learner into a course.
                        </p>
                      </div>
                    </div>
                    <form
                      className="inlineform"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (
                          await mutate(
                            () =>
                              save('enrollments', { user_id: grantUser, course_id: grantCourse }, [
                                'user_id',
                                'course_id',
                              ]),
                            'Access granted.',
                          )
                        ) {
                          setGrantUser('');
                          setGrantCourse('');
                        }
                      }}
                    >
                      <select
                        required
                        aria-label="Select student"
                        value={grantUser}
                        onChange={(e) => setGrantUser(e.target.value)}
                      >
                        <option value="">Select learner</option>
                        {d.profiles.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.id.slice(0, 8)})
                          </option>
                        ))}
                      </select>
                      <select
                        required
                        aria-label="Select course"
                        value={grantCourse}
                        onChange={(e) => setGrantCourse(e.target.value)}
                      >
                        <option value="">Select course</option>
                        {d.courses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                      <Btn>
                        Grant access <Plus size={16} />
                      </Btn>
                    </form>
                  </div>
                  <div className="card tablewrap">
                    {d.profiles.length ? (
                      <table>
                        <thead>
                          <tr>
                            <th>Student</th>
                            <th>Enrolled courses</th>
                            <th className="num">Completed lessons</th>
                          </tr>
                        </thead>
                        <tbody>
                          {d.profiles.map((p) => {
                            const rows = d.enrollments.filter((e) => e.user_id === p.id);
                            return (
                              <tr key={p.id}>
                                <td>
                                  <b className="admin-cell-title">{p.name}</b>
                                  <small className="admin-cell-sub admin-mono">
                                    {p.id.slice(0, 13)}…
                                  </small>
                                </td>
                                <td>
                                  {rows.length ? (
                                    <div className="admin-chip-list">
                                      {rows.map((e) => (
                                        <span className="admin-enroll-chip" key={e.course_id}>
                                          <span>
                                            {d.courses.find((c) => c.id === e.course_id)?.title ||
                                              'Course'}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={async () => {
                                              if (
                                                await askConfirm({
                                                  title: 'Revoke access?',
                                                  message:
                                                    'Remove this learner’s access to the course?',
                                                  confirmLabel: 'Revoke access',
                                                  tone: 'danger',
                                                })
                                              )
                                                mutate(
                                                  () =>
                                                    remove('enrollments', {
                                                      user_id: p.id,
                                                      course_id: e.course_id,
                                                    }),
                                                  'Access revoked.',
                                                );
                                            }}
                                          >
                                            Revoke
                                          </button>
                                        </span>
                                      ))}
                                    </div>
                                  ) : (
                                    <span className="muted">None</span>
                                  )}
                                </td>
                                <td className="num">
                                  {d.progress.filter((x) => x.user_id === p.id).length}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : (
                      <div className="admin-inline-empty">No registered learners yet.</div>
                    )}
                  </div>
                </>
              )}
              {tab === 'Assessments' && (
                <>
                  <div className="card adminpanel admin-tip-card">
                    <FileQuestion size={18} />
                    <div>
                      <strong>Checkpoint tip</strong>
                      <p className="muted">
                        Create and edit assessments in <b>Courses → Curriculum</b>. Add a checkpoint
                        after any lesson to unlock the next section.
                      </p>
                    </div>
                  </div>
                  <div className="card tablewrap">
                    {d.attempts.length ? (
                      <table>
                        <thead>
                          <tr>
                            <th>Learner</th>
                            <th>Assessment</th>
                            <th className="num">Score</th>
                            <th>Result</th>
                            <th>Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sort(d.attempts).map((a) => (
                            <tr key={a.id}>
                              <td>
                                <b className="admin-cell-title">
                                  {d.profiles.find((p) => p.id === a.user_id)?.name || 'Learner'}
                                </b>
                              </td>
                              <td>
                                {d.assessments.find((q) => q.id === a.assessment_id)?.title ||
                                  'Assessment'}
                              </td>
                              <td className="num">{a.score}%</td>
                              <td>
                                <span className={'pill ' + (a.passed ? 'green' : 'red')}>
                                  {a.passed ? 'Passed' : 'Failed'}
                                </span>
                              </td>
                              <td>{new Date(a.created_at).toLocaleDateString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <div className="admin-inline-empty">No assessment attempts yet.</div>
                    )}
                  </div>
                </>
              )}
              {tab === 'Community' && (
                <>
                  <div className="card adminpanel">
                    <div className="admin-card-head">
                      <div>
                        <h2>Moderation queue</h2>
                        <p className="muted">
                          Review posts and replies, or publish official announcements.
                        </p>
                      </div>
                      <Btn to="/community" variant="secondary">
                        Open community <ArrowUpRight size={16} />
                      </Btn>
                    </div>
                  </div>
                  <div className="card tablewrap">
                    {d.posts.length || d.comments.length ? (
                      <table>
                        <thead>
                          <tr>
                            <th>Type</th>
                            <th>Content</th>
                            <th>Author</th>
                            <th className="align-right">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[
                            ...d.posts.map((p) => ({ ...p, kind: 'posts' })),
                            ...d.comments.map((c) => ({ ...c, kind: 'comments' })),
                          ].map((p) => (
                            <tr key={p.kind + '-' + p.id}>
                              <td>
                                <span className={'pill ' + (p.kind === 'posts' ? 'blue' : '')}>
                                  {p.kind === 'posts' ? 'Post' : 'Comment'}
                                </span>
                              </td>
                              <td className="admin-cell-excerpt">
                                {p.title || p.body.slice(0, 120)}
                              </td>
                              <td>
                                {d.profiles.find((x) => x.id === p.user_id)?.name || 'Learner'}
                              </td>
                              <td className="align-right">
                                <button
                                  type="button"
                                  className="danger admin-action-danger"
                                  onClick={async () => {
                                    if (
                                      await askConfirm({
                                        title: 'Remove content?',
                                        message: 'Remove this community post or comment?',
                                        confirmLabel: 'Remove',
                                        tone: 'danger',
                                      })
                                    )
                                      mutate(() => remove(p.kind, { id: p.id }), 'Removed.');
                                  }}
                                >
                                  Remove
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <div className="admin-inline-empty">No community posts or comments yet.</div>
                    )}
                  </div>
                </>
              )}
              {tab === 'Payments' && <HostedAdmin />}
              {tab === 'Payments' && (
                <div className="card tablewrap">
                  <div className="admin-table-head">
                    <h3>Orders ledger</h3>
                    <span className="pill">{d.orders.length} total</span>
                  </div>
                  {d.orders.length ? (
                    <table>
                      <thead>
                        <tr>
                          <th>Order</th>
                          <th>Course</th>
                          <th className="num">Amount</th>
                          <th>Status</th>
                          <th>Buyer</th>
                          <th className="align-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sort(d.orders).map((o) => (
                          <tr key={o.id}>
                            <td>
                              <span className="hosted-sale-id">{o.gateway_order_id}</span>
                            </td>
                            <td>{d.courses.find((c) => c.id === o.course_id)?.title || '—'}</td>
                            <td className="num">{o.amount > 0 ? money(o.amount) : '₹0'}</td>
                            <td>
                              <span
                                className={
                                  'pill ' +
                                  (o.status === 'paid'
                                    ? 'green'
                                    : o.status === 'refunded' || o.status === 'disputed'
                                      ? 'red'
                                      : 'amber')
                                }
                              >
                                {o.status}
                              </span>
                            </td>
                            <td>
                              {d.profiles.find((p) => p.id === o.user_id)?.name ||
                                o.buyer_name ||
                                o.buyer_email ||
                                'Guest buyer'}
                            </td>
                            <td className="align-right">
                              <RefundAction order={o} onDone={state.reload} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <div className="admin-inline-empty">
                      No orders yet. Completed checkout and hosted orders appear here.
                    </div>
                  )}
                </div>
              )}
              {tab === 'Brand settings' && (
                <form
                  className="card formcard admin-brand-card"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (await mutate(() => save('settings', brand))) reloadSettings();
                  }}
                >
                  <div className="formgrid">
                    <Field
                      label="Academy name"
                      value={brand.brand}
                      onChange={(v) => setBrand({ ...brand, brand: v })}
                      required
                    />
                    <Field
                      label="Tagline"
                      value={brand.tagline}
                      onChange={(v) => setBrand({ ...brand, tagline: v })}
                      required
                    />
                  </div>
                  <Field
                    label="Homepage headline"
                    value={brand.hero_title}
                    onChange={(v) => setBrand({ ...brand, hero_title: v })}
                    required
                  />
                  <Field
                    label="Homepage description"
                    type="textarea"
                    value={brand.hero_text}
                    onChange={(v) => setBrand({ ...brand, hero_text: v })}
                    required
                  />
                  <div className="admin-color-row">
                    <Field
                      label="Accent color"
                      type="color"
                      value={brand.accent}
                      onChange={(v) => setBrand({ ...brand, accent: v })}
                    />
                    <span className="admin-color-hex">{brand.accent}</span>
                  </div>
                  <div className="admin-form-foot">
                    <Btn>
                      Save branding <Check size={17} />
                    </Btn>
                  </div>
                </form>
              )}
            </>
          )
        }
      </Loading>
    </>
  );
}
function RefundAction({ order, onDone }) {
  const [busy, setBusy] = useState(false);
  const { notify } = useApp();
  if (demo || order.status !== 'paid' || !order.gateway_payment_id) return null;
  return (
    <button
      className="danger"
      disabled={busy}
      type="button"
      onClick={async () => {
        if (
          !(await askConfirm({
            title: 'Request refund?',
            message: `Request a refund for order ${order.gateway_order_id}? Bank settlement may take time.`,
            confirmLabel: 'Request refund',
            tone: 'danger',
          }))
        )
          return;
        setBusy(true);
        try {
          const { data, error } = await db.functions.invoke('refund-payment', {
            body: { order_id: order.id, confirm: true },
          });
          if (error || data?.error)
            throw Error(data?.error || error?.message || 'Refund request failed');
          notify(
            'Refund requested with Razorpay. Await settlement webhook; access remains unchanged until confirmed.',
          );
          onDone();
        } catch (e) {
          notify(msg(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? 'Requesting…' : 'Request refund'}
    </button>
  );
}
import CourseForm from './CourseForm';
function LessonForm({ lesson, topics = [], onCancel, onSave }) {
  const [l, setL] = useState(lesson),
    [busy, setBusy] = useState(false),
    [uploading, setUploading] = useState(false);
  const { notify } = useApp();
  const set = (k, v) => setL((x) => ({ ...x, [k]: v }));
  return (
    <form
      className="subform"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await onSave(l);
        } catch (e) {
          notify(msg(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="kicker">VIDEO LESSON</div>
      <h2>Lesson details</h2>
      <Field label="Lesson title" value={l.title} onChange={(v) => set('title', v)} required />
      <label className="field">
        <span>Subtopic</span>
        <select
          value={l.subtopic_id || ''}
          required
          onChange={(e) => set('subtopic_id', e.target.value)}
        >
          {topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
      </label>
      <Field
        label="Duration in minutes"
        type="number"
        min={1}
        step={1}
        value={l.duration}
        onChange={(v) => set('duration', Number(v))}
        required
      />
      <Field
        label="Lesson description"
        type="textarea"
        value={l.description}
        onChange={(v) => set('description', v)}
      />
      {lesson.persisted || lesson.frameio_ready ? (
        <MediaField
          onBusy={setUploading}
          lesson={l}
          onChange={(p) => setL((x) => ({ ...x, ...p }))}
          onError={notify}
        />
      ) : (
        <div className="upload-locked">
          <Upload size={20} />
          <div>
            <b>Save lesson to link a video</b>
            <p className="muted">
              Enter the lesson details and click Save lesson. The editor stays open for pasting your
              MEGA embed or Frame.io link.
            </p>
          </div>
        </div>
      )}
      <div className="actions">
        <Btn disabled={busy || uploading}>{busy ? 'Saving…' : 'Save lesson'}</Btn>
        <Btn type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Btn>
      </div>
    </form>
  );
}
function QuizForm({ assessment, onSave, onCancel, onDelete }) {
  const [a, setA] = useState(assessment),
    [busy, setBusy] = useState(false);
  const update = (i, patch) =>
    setA((x) => ({
      ...x,
      questions: x.questions.map((q, j) => (i === j ? { ...q, ...patch } : q)),
    }));
  return (
    <form
      className="subform"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onSave(a);
        setBusy(false);
      }}
    >
      <h3>Assessment builder</h3>
      <div className="formgrid">
        <Field
          label="Assessment title"
          value={a.title}
          onChange={(v) => setA({ ...a, title: v })}
          required
        />
        <Field
          label="Passing score (%)"
          type="number"
          min={1}
          max={100}
          value={a.pass_percent}
          onChange={(v) => setA({ ...a, pass_percent: v })}
          required
        />
      </div>
      {a.questions.map((q, i) => (
        <div className="questionbuilder" key={i}>
          <div className="sectionhead compact">
            <b>Question {i + 1}</b>
            <button
              type="button"
              className="danger"
              disabled={a.questions.length === 1}
              onClick={() => setA({ ...a, questions: a.questions.filter((_, j) => i !== j) })}
            >
              Remove
            </button>
          </div>
          <Field
            label="Question"
            value={q.prompt}
            onChange={(v) => update(i, { prompt: v })}
            required
          />
          {q.options.map((o, j) => (
            <div className="answeredit" key={j}>
              <input
                type="radio"
                aria-label={'Correct answer ' + (j + 1)}
                name={'answer' + i}
                checked={q.answer === j}
                onChange={() => update(i, { answer: j })}
              />
              <Field
                label={'Option ' + (j + 1)}
                value={o}
                onChange={(v) => update(i, { options: q.options.map((x, k) => (k === j ? v : x)) })}
                required
              />
            </div>
          ))}
          <small className="muted">Select the radio button beside the correct answer.</small>
        </div>
      ))}
      <div className="actions">
        <Btn
          type="button"
          variant="secondary"
          onClick={() =>
            setA({
              ...a,
              questions: [...a.questions, { prompt: '', options: ['', '', '', ''], answer: 0 }],
            })
          }
        >
          <Plus size={16} /> Add question
        </Btn>
        <Btn disabled={busy}>Save assessment</Btn>
        <Btn variant="secondary" type="button" onClick={onCancel}>
          Cancel
        </Btn>
        <button type="button" className="danger" onClick={onDelete}>
          Delete assessment
        </button>
      </div>
    </form>
  );
}
createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <ToolAccessProvider>
      <App />
      <DialogHost />
    </ToolAccessProvider>
  </BrowserRouter>,
);

function RecordingStudioWeb() {
  const { user } = useApp();
  const state = useLoad(async () => {
    if (!db) return [];
    return list('recording_backups', { user_id: user.id });
  }, [user.id]);
  return (
    <>
      <Head
        eyebrow="LIVE CLASSES"
        title="Recording Studio"
        description="Capture in OBS on your computer and securely back up original recordings."
      />
      <div className="admin-studio-grid">
        <div className="card adminpanel admin-studio-card">
          <div className="admin-card-head">
            <div>
              <h2>Desktop recording companion</h2>
              <p className="muted">Open your project folder in a terminal and run:</p>
            </div>
            <span className="pill blue">Desktop</span>
          </div>
          <code className="admin-code-pill">npm run desktop:dev</code>
          <div className="admin-spec-pills">
            <span>720p–4K / 60 FPS</span>
            <span>Local MKV + MP4 remux</span>
            <span>Encoder checks</span>
            <span>Private Drive backup</span>
          </div>
          <p className="muted admin-studio-note">
            Actual capture depends on OBS and your hardware. The web app cannot control OBS
            directly, and upscaling does not increase Google Meet source detail.
          </p>
        </div>
        <div className="card adminpanel admin-studio-card">
          <div className="admin-card-head">
            <div>
              <h2>Verified Drive backups</h2>
              <p className="muted">Administrator-only synchronized recordings.</p>
            </div>
          </div>
          <Loading state={state}>
            {(rows) =>
              rows.length ? (
                <div className="admin-backup-list">
                  {rows.map((r) => (
                    <div className="admin-backup-row" key={r.id}>
                      <div>
                        <b>{r.title}</b>
                        <small>
                          {(Number(r.size_bytes) / 1e9).toFixed(2)} GB ·{' '}
                          {r.metadata?.height || 'Unknown'}p
                        </small>
                      </div>
                      <a
                        className="btn secondary admin-compact-btn"
                        href={
                          'https://drive.google.com/file/d/' +
                          encodeURIComponent(r.drive_file_id) +
                          '/view'
                        }
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open <ExternalLink size={14} />
                      </a>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="admin-inline-empty">No synchronized backups yet.</div>
              )
            }
          </Loading>
        </div>
      </div>
    </>
  );
}
