import React, { useState } from 'react';
import { Check, KeyRound, Lock, Mail } from 'lucide-react';
import { db, save } from '../../lib';
import './account.css';

export default function AccountSettings({ user, profile, initials, onSaved, children }) {
  const saved = profile?.name || '';
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [reset, setReset] = useState('idle');
  const name = draft ?? saved;
  const changed = name.trim() !== saved;

  async function submit(event) {
    event.preventDefault();
    if (saving || !changed || !name.trim()) return;
    setSaving(true);
    setFeedback('');
    try {
      const next = name.trim();
      if (db) {
        const { error } = await db
          .from('profiles')
          .update({ name: next })
          .eq('id', user.id)
          .select('name')
          .single();
        if (error) throw error;
      } else await save('profiles', { id: user.id, name: next });
      onSaved(next);
      setDraft(null);
      setFeedback('saved');
    } catch {
      setFeedback('error');
    } finally {
      setSaving(false);
    }
  }

  async function requestReset() {
    if (reset === 'sending' || reset === 'sent') return;
    setReset('sending');
    try {
      const { error } = await db.auth.resetPasswordForEmail(user.email, {
        redirectTo: location.origin + '/reset',
      });
      setReset(error ? 'error' : 'sent');
    } catch {
      setReset('error');
    }
  }

  return (
    <section className="account-settings">
      <h1>Account &amp; settings</h1>
      <div className="account-columns">
        <form className="card account-profile" onSubmit={submit}>
          <h2>Profile</h2>
          <div className="account-identity">
            <span aria-hidden="true">{initials}</span>
            <strong>{saved || 'Learner'}</strong>
          </div>
          <label className="field">
            <span>Display name</span>
            <input
              autoComplete="name"
              required
              value={name}
              disabled={saving}
              onChange={(event) => {
                setDraft(event.target.value);
                setFeedback('');
              }}
            />
            <small>
              {!name.trim()
                ? 'Enter a display name.'
                : 'This is the name others see in the community.'}
            </small>
          </label>
          <div className="account-email">
            <strong>Email address</strong>
            <div>
              <Mail size={17} />
              <span>{user.email}</span>
              <Lock size={14} aria-label="Read only" />
            </div>
          </div>
          <footer>
            <span role="status">
              {feedback === 'saved' && (
                <>
                  {' '}
                  <Check size={16} /> Saved
                </>
              )}
              {feedback === 'error' && 'Couldn’t save. Please try again.'}
            </span>
            {draft !== null && (
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setDraft(null);
                  setFeedback('');
                }}
              >
                Cancel
              </button>
            )}
            <button className="btn" disabled={!changed || saving || !name.trim()}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </footer>
        </form>
        {db && (
          <div className="account-security">
            <section className="card account-password">
              <div className="account-heading">
                <KeyRound size={19} />
                <h2>Password</h2>
              </div>
              <p role="status">
                {reset === 'sent'
                  ? 'Check your inbox for a password reset link.'
                  : reset === 'error'
                    ? 'Couldn’t send the link. Please try again later.'
                    : 'We’ll email you a link to change your password.'}
              </p>
              <button
                type="button"
                className="btn secondary"
                disabled={!user.email || reset === 'sending' || reset === 'sent'}
                onClick={requestReset}
              >
                <Mail size={16} />
                {reset === 'sending'
                  ? 'Sending…'
                  : reset === 'sent'
                    ? 'Reset link sent'
                    : 'Send reset link'}
              </button>
            </section>
            {children}
          </div>
        )}
      </div>
    </section>
  );
}
