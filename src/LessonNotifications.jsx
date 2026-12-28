import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Bell, CheckCheck, ChevronRight, MessageCircle, RefreshCw, X } from 'lucide-react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { db } from './lib';
import './notifications.css';

function useLessonAlerts(userId, inbox) {
  const [items, setItems] = useState(null);
  const [count, setCount] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    try {
      const { data, error } = db
        ? await db.rpc(inbox ? 'my_lesson_notifications' : 'lesson_unread_count')
        : { data: inbox ? [] : 0 };
      if (request !== sequence.current) return;
      if (error) throw error;
      if (inbox) setItems(data);
      setCount(inbox ? data.filter((n) => n.unread).length : Number(data));
      setError('');
    } catch {
      if (request === sequence.current)
        setError('Could not refresh notifications. Please try again.');
    }
  }, [userId, inbox]);

  useEffect(() => {
    setItems(null);
    setCount(0);
  }, [userId]);
  useEffect(() => {
    refresh();
    const tick = () => {
      if (!document.hidden) refresh();
    };
    const timer = setInterval(tick, 30000);
    window.addEventListener('focus', tick);
    return () => {
      sequence.current++;
      clearInterval(timer);
      window.removeEventListener('focus', tick);
    };
  }, [refresh]);
  async function markRead(item) {
    if (!items?.length || busy) return;
    setBusy(true);
    try {
      const { error } = await db.rpc('read_lesson_notifications', {
        qid: item?.question_id ?? null,
        through_time: (item || items[0]).answered_at,
      });
      if (error) throw error;
      await refresh();
      return true;
    } catch {
      setError('Could not mark the reply as read. Please try again.');
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { items, count, error, busy, markRead, refresh };
}

export function NotificationBell({ userId }) {
  const location = useLocation();
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef(null);
  const panel = useRef(null);
  const alerts = useLessonAlerts(userId, expanded);
  const { count } = alerts;
  const dismiss = useCallback(() => {
    setExpanded(false);
    trigger.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    setExpanded(Boolean(location.state?.openNotifications));
  }, [location.key, location.state]);
  useEffect(() => {
    if (!expanded) return;
    const outside = (e) => {
      if (!trigger.current?.contains(e.target) && !panel.current?.contains(e.target))
        setExpanded(false);
    };
    const escape = (e) => {
      if (e.key === 'Escape') dismiss();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [expanded, dismiss]);
  return (
    <>
      <button
        type="button"
        ref={trigger}
        className="reply-bell"
        aria-expanded={expanded}
        aria-controls={expanded ? 'reply-panel' : undefined}
        aria-label={'Notifications, ' + count + ' unread'}
        onClick={() => setExpanded((v) => !v)}
      >
        <Bell size={20} />
        {count > 0 && <span>{count > 99 ? '99+' : count}</span>}
      </button>
      {expanded && (
        <section id="reply-panel" ref={panel} className="reply-inbox" aria-label="Notifications">
          <LessonNotifications alerts={alerts} dismiss={dismiss} />
        </section>
      )}
    </>
  );
}

function LessonNotifications({ alerts, dismiss }) {
  const { items, count, error, busy, markRead, refresh } = alerts;
  const [unread, setUnread] = useState(false);
  const navigate = useNavigate();
  const shown = items?.filter((item) => !unread || item.unread);
  async function open(item) {
    if (item.unread && !(await markRead(item))) return;
    const params = new URLSearchParams({ lesson: item.lesson_id, question: item.question_id });
    dismiss();
    navigate('/app/learn/' + item.course_id + '?' + params);
  }
  return (
    <>
      <header>
        <h2>Notifications</h2>
        <button
          className="reply-read"
          disabled={busy || !count || !items?.length}
          onClick={() => markRead()}
        >
          <CheckCheck size={18} /> Mark all as read
        </button>
        <button className="reply-close" onClick={dismiss} aria-label="Close notifications">
          <X size={18} />
        </button>
      </header>

      <div className="reply-filters">
        <button aria-pressed={!unread} onClick={() => setUnread(false)}>
          All
        </button>
        <button aria-pressed={unread} onClick={() => setUnread(true)}>
          Unread <span>{count}</span>
        </button>
        <button aria-label="Refresh notifications" onClick={refresh}>
          <RefreshCw size={17} />
        </button>
      </div>
      <div className="reply-list">
        {error && <p role="alert">{error}</p>}
        {!items && !error && <p role="status">Loading notifications…</p>}
        {!error && shown?.length === 0 && (
          <div className="reply-empty">
            <Bell size={26} />
            <h2>{unread ? 'You’re all caught up' : 'No replies yet'}</h2>
            <p>
              {unread
                ? 'You have no unread replies.'
                : 'When an instructor answers a lesson question, you’ll see it here.'}
            </p>
            {unread ? (
              <button onClick={() => setUnread(false)}>Show all replies</button>
            ) : (
              <Link to="/app/learning">
                My learning <ChevronRight size={16} />
              </Link>
            )}
          </div>
        )}
        {shown?.map((item) => (
          <button
            key={item.question_id}
            disabled={busy}
            className="reply-entry"
            data-unread={item.unread}
            onClick={() => open(item)}
          >
            <span className="reply-symbol">
              <MessageCircle size={20} />
            </span>
            <span className="reply-copy">
              <span className="reply-title">
                <strong>
                  {item.unread && <i aria-label="Unread" />}Your question was answered
                </strong>
                <time dateTime={item.answered_at}>
                  {new Date(item.answered_at).toLocaleString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </time>
              </span>
              <small>
                {item.course} · {item.lesson}
              </small>
              <b>{item.question}</b>
              <span className="reply-preview">{item.preview}</span>
              <span className="reply-action">
                View answer <ChevronRight size={15} />
              </span>
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
