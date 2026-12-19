import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronLeft, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { db, demo } from '../../lib';
import OtpInput, { emptyOtp } from './OtpInput';
import { DeviceLimitGate } from './DeviceLimitGate';

function isMissingRpc(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const text = `${error.message || ''} ${error.details || ''}`;
  return code === 'PGRST202' || code === '42883' || /could not find the function|function .* does not exist/i.test(text);
}

function adminAuthErrorMessage(err) {
  const code = err?.code || '';
  const raw = err?.message || String(err);
  if (code === 'otp_expired' || /otp.*expired|token.*expired|token.*invalid|expired or is invalid/i.test(raw)) {
    return 'That code is invalid or has expired. Double-check the 6 digits or request a new code.';
  }
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || err?.status === 429) {
    const wait = raw.match(/after\s+(\d+)\s+second/i);
    return wait
      ? `Please wait ${wait[1]} seconds before requesting another email.`
      : 'Too many requests. Please wait a minute and try again.';
  }
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(raw)) {
    return 'Your email address has not been verified yet.';
  }
  if (code === 'invalid_credentials') return 'Incorrect email or password.';
  if (code === 'otp_disabled' || code === 'signups_not_allowed' || /signups not allowed for otp/i.test(raw)) {
    return 'No account found for this email yet. Switch to Create account first.';
  }
  if (code === 'user_already_exists' || /already registered/i.test(raw)) {
    return 'An account with this email already exists. Switch to Sign in to use password or OTP.';
  }
  return raw;
}

async function syncAdminAccess() {
  if (!db) return false;
  const { data, error } = await db.rpc('claim_admin_access');
  if (error) {
    if (isMissingRpc(error)) {
      console.warn('[3dmillionaire] claim_admin_access RPC missing; apply supabase/migrations/202612190007_admin_allowlist.sql');
      return null;
    }
    throw error;
  }
  return Boolean(data);
}

export default function AdminAuth({
  Brand,
  user,
  admin,
  roleReady,
  notify,
  loginDemo,
  refreshRole,
  deviceStatus,
  activeDevices,
  deviceBusyId,
  deviceError,
  replaceActiveDevice,
  retryDeviceCheck,
  signout,
}) {
  const nav = useNavigate();
  // mode: 'login' | 'signup' | 'forgot' | 'verify-signup' | 'verify-otp'
  const [mode, setMode] = useState('login');
  // loginMethod: 'password' | 'otp'
  const [loginMethod, setLoginMethod] = useState('password');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [otp, setOtp] = useState(emptyOtp);
  const [otpFocus, setOtpFocus] = useState(0);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [authError, setAuthError] = useState('');
  const [authInfo, setAuthInfo] = useState('');
  const [needsVerify, setNeedsVerify] = useState(false);

  const verifyingRef = useRef(false);
  const mountedRef = useRef(true);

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
    if (target !== 'verify-signup' && target !== 'verify-otp') setPendingEmail('');
    setMode(target);
  };

  const openVerify = (targetEmail, verifyMode, { initialCooldown = 60, infoText = '' } = {}) => {
    clearFeedback();
    setPendingEmail(targetEmail);
    setPassword('');
    setOtp(emptyOtp());
    setCooldown(initialCooldown);
    setAuthInfo(infoText);
    setMode(verifyMode);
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
      const otpType = mode === 'verify-otp' ? 'email' : 'signup';
      const { data, error } = await db.auth.verifyOtp({ email: pendingEmail, token: code, type: otpType });
      if (error) throw error;
      if (data?.session) {
        await syncAdminAccess().catch(() => {});
        refreshRole?.();
        notify(otpType === 'email' ? 'Signed in to Admin Studio.' : 'Admin account email verified.');
        if (mountedRef.current) nav('/admin', { replace: true });
      } else {
        notify('Email verified. Please sign in to continue.');
        if (mountedRef.current) {
          setEmail(pendingEmail);
          switchMode('login');
        }
      }
    } catch (e) {
      if (mountedRef.current) setAuthError(adminAuthErrorMessage(e));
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
      const result =
        mode === 'verify-otp'
          ? await db.auth.signInWithOtp({
              email: pendingEmail,
              options: { shouldCreateUser: false, emailRedirectTo: location.origin + '/admin' },
            })
          : await db.auth.resend({
              type: 'signup',
              email: pendingEmail,
              options: { emailRedirectTo: location.origin + '/admin' },
            });
      if (result.error) throw result.error;
      if (mountedRef.current) {
        setOtp(emptyOtp());
        setCooldown(60);
        setAuthInfo('A new 6-digit code has been sent to your email.');
        setOtpFocus((n) => n + 1);
      }
    } catch (e) {
      if (mountedRef.current) {
        const waitMatch = (e?.message || '').match(/after\s+(\d+)\s+second/i);
        if (waitMatch) setCooldown(Math.min(120, Math.max(1, Number(waitMatch[1]))));
        else if (e?.code === 'over_email_send_rate_limit') setCooldown(60);
        setAuthError(adminAuthErrorMessage(e));
      }
    } finally {
      if (mountedRef.current) setResending(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (!db || busy) return;
    if (mode === 'verify-signup' || mode === 'verify-otp') {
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
      if (mode === 'forgot') {
        const { error } = await db.auth.resetPasswordForEmail(cleanEmail, { redirectTo: location.origin + '/reset' });
        if (error) throw error;
        if (mountedRef.current) {
          setAuthInfo('If an account exists for that email, a password reset link has been sent.');
        }
      } else if (mode === 'signup') {
        const { data, error } = await db.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: { name: cleanName || 'Administrator' },
            emailRedirectTo: location.origin + '/admin',
          },
        });
        if (error) throw error;
        if (!data?.session) {
          if (mountedRef.current) {
            setEmail(cleanEmail);
            openVerify(cleanEmail, 'verify-signup', { initialCooldown: 60 });
          }
        } else {
          await syncAdminAccess().catch(() => {});
          refreshRole?.();
          nav('/admin', { replace: true });
        }
      } else if (loginMethod === 'otp') {
        const { error } = await db.auth.signInWithOtp({
          email: cleanEmail,
          options: {
            shouldCreateUser: false,
            emailRedirectTo: location.origin + '/admin',
          },
        });
        if (error) throw error;
        if (mountedRef.current) {
          setEmail(cleanEmail);
          openVerify(cleanEmail, 'verify-otp', {
            initialCooldown: 60,
            infoText: 'Enter the 6-digit sign-in code sent to your inbox.',
          });
        }
      } else {
        const { data, error } = await db.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) throw error;
        if (data?.session) {
          await syncAdminAccess().catch(() => {});
          refreshRole?.();
        }
        nav('/admin', { replace: true });
      }
    } catch (err) {
      if (mountedRef.current) {
        if (mode === 'login' && loginMethod === 'password' && (err?.code === 'email_not_confirmed' || /email not confirmed/i.test(err?.message || ''))) {
          setEmail(cleanEmail);
          setNeedsVerify(true);
        }
        setAuthError(adminAuthErrorMessage(err));
      }
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }

  if (user) {
    if (deviceStatus === 'checking' || deviceStatus === 'idle' || roleReady !== user.id) {
      return <div className="empty">Checking administrator session…</div>;
    }
    if (deviceStatus === 'limit') {
      return (
        <DeviceLimitGate
          devices={activeDevices}
          busyId={deviceBusyId}
          error={deviceError}
          onReplace={replaceActiveDevice}
          onCancel={signout}
        />
      );
    }
    if (deviceStatus === 'error') {
      return (
        <main className="device-gate-shell">
          <section className="device-gate-card">
            <h1>Could not verify device limit</h1>
            <p>{deviceError || 'Please check your connection and try again.'}</p>
            <div className="device-gate-actions">
              <button type="button" className="btn" onClick={retryDeviceCheck}>
                Try again
              </button>
              <button type="button" className="btn secondary" onClick={signout}>
                Sign out
              </button>
            </div>
          </section>
        </main>
      );
    }
    return <Navigate to="/admin" replace />;
  }

  const isVerify = mode === 'verify-signup' || mode === 'verify-otp';
  const kicker = isVerify ? 'VERIFY YOUR EMAIL' : 'ADMINISTRATION STUDIO';
  const heading = isVerify
    ? 'Check your inbox'
    : mode === 'signup'
      ? 'Create admin account'
      : mode === 'forgot'
        ? 'Reset admin password'
        : 'Admin sign in';

  return (
    <div className="authlayout">
      <div className="authside">
        <Brand />
        <div>
          <div className="kicker">PROTECTED WORKSPACE</div>
          <h1>
            Manage your
            <br />
            academy safely.
          </h1>
          <p>Sign in with your password or a 6-digit email code. Admin access is granted only to authorized emails.</p>
        </div>
        <span>3dmillionaire / ADMIN STUDIO</span>
      </div>

      <main className="authmain">
        <Brand />
        <div className="authform">
          <div className="admin-auth-badge">
            <ShieldCheck size={14} aria-hidden="true" />
            <span>{kicker}</span>
          </div>
          <h2>{heading}</h2>

          {isVerify ? (
            <p className="muted">
              Enter the 6-digit code sent to <strong className="auth-email">{pendingEmail}</strong>.
            </p>
          ) : (
            <p className="muted">
              {mode === 'signup'
                ? 'Only allowlisted emails receive Admin Studio access after verification.'
                : mode === 'forgot'
                  ? 'Enter your admin email to receive a password reset link.'
                  : 'Sign in with your password or a one-time 6-digit email code.'}
            </p>
          )}

          {demo ? (
            <div className="demoactions">
              <div className="info">Preview mode · Supabase is not configured.</div>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  loginDemo('demo-admin');
                  nav('/admin');
                }}
              >
                Preview as admin <ArrowRight size={17} />
              </button>
            </div>
          ) : !db ? (
            <div className="info">Configure Supabase to enable administrator authentication.</div>
          ) : isVerify ? (
            <form onSubmit={submit} noValidate>
              <div className="otp-field">
                <span id="admin-otp-label" className="otp-label">
                  {mode === 'verify-otp' ? 'One-time sign-in code' : 'Verification code'}
                </span>
                <OtpInput
                  labelId="admin-otp-label"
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
              <button type="submit" className="btn" disabled={!otpComplete || busy || resending}>
                {busy ? 'Verifying…' : 'Verify & open studio'} <ArrowRight size={17} />
              </button>
              <div className="otp-resend">
                <span>Didn&apos;t receive a code?</span>
                <button type="button" onClick={resendCode} disabled={cooldown > 0 || resending || busy}>
                  {resending ? 'Sending…' : cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
                </button>
              </div>
              <div className="authswitch">
                <button type="button" onClick={() => switchMode(mode === 'verify-otp' ? 'login' : 'signup')}>
                  Use a different email
                </button>
                <button type="button" onClick={() => switchMode('login')}>
                  Back to sign in
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={submit}>
              {mode === 'login' && (
                <div className="admin-auth-methods" role="tablist" aria-label="Sign-in method">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={loginMethod === 'password'}
                    className={loginMethod === 'password' ? 'active' : ''}
                    onClick={() => {
                      clearFeedback();
                      setLoginMethod('password');
                    }}
                  >
                    <KeyRound size={14} aria-hidden="true" />
                    <span>Password</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={loginMethod === 'otp'}
                    className={loginMethod === 'otp' ? 'active' : ''}
                    onClick={() => {
                      clearFeedback();
                      setLoginMethod('otp');
                    }}
                  >
                    <Mail size={14} aria-hidden="true" />
                    <span>Email OTP</span>
                  </button>
                </div>
              )}

              {mode === 'signup' && (
                <label className="field">
                  <span>Full name</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    required
                    maxLength={120}
                  />
                </label>
              )}

              <label className="field">
                <span>Admin email</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="admin@example.com"
                  required
                  maxLength={200}
                />
              </label>

              {(mode === 'signup' || (mode === 'login' && loginMethod === 'password')) && (
                <label className="field">
                  <span>Password</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    required
                    minLength={8}
                  />
                </label>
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
                    openVerify(email.trim().toLowerCase(), 'verify-signup', {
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

              <button type="submit" className="btn" disabled={busy}>
                {busy
                  ? 'Please wait…'
                  : mode === 'forgot'
                    ? 'Send reset email'
                    : mode === 'signup'
                      ? 'Create admin account'
                      : loginMethod === 'otp'
                        ? 'Send 6-digit login code'
                        : 'Sign in to Admin Studio'}
                <ArrowRight size={17} />
              </button>

              <div className="authswitch">
                <button type="button" onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}>
                  {mode === 'login' ? 'Create admin account' : 'Back to sign in'}
                </button>
                {mode === 'login' && loginMethod === 'password' && (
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

export function AdminAccessDenied({ email, checking, onRecheck, onSignOut }) {
  return (
    <main className="device-gate-shell">
      <section className="device-gate-card" aria-labelledby="admin-denied-title">
        <div className="device-gate-icon" aria-hidden="true">
          <ShieldCheck size={22} />
        </div>
        <div className="device-gate-copy">
          <span className="kicker">ADMIN ACCESS REQUIRED</span>
          <h1 id="admin-denied-title">This account is not an administrator</h1>
          <p>
            You are signed in as <strong className="auth-email">{email || 'your account'}</strong>, which is not yet on
            the administrator allowlist. Once authorized in Supabase, click &ldquo;Check access again&rdquo;.
          </p>
        </div>
        <div className="device-gate-actions">
          <button type="button" className="btn" disabled={checking} onClick={onRecheck}>
            {checking ? 'Checking…' : 'Check access again'}
          </button>
          <Link className="btn secondary" to="/app">
            Student workspace
          </Link>
          <button type="button" className="btn secondary" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </section>
    </main>
  );
}

export { syncAdminAccess };
